"""Find the entities of a source device that fill each appliance role.

Discovery runs in three layers, so new brands work without code changes but
known brands are matched precisely:

1. A profile per integration (Home Connect, Miele, SmartThings, LG ThinQ,
   Whirlpool, Matter). Profiles match on translation_key and unique_id, which
   do not depend on the user's language or on renamed entities. They were
   written against the integrations' own source code.
2. Device-class rules for any integration: a door binary sensor is the door,
   a problem binary sensor is an alert, a timestamp called "finish" or "end"
   is the finish time, and so on.
3. Keywords in the translation key, unique_id and entity_id.

Whatever the user picks explicitly in the config flow always wins.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass, field
import re

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr, entity_registry as er

from .const import CONTROL_OPTIONS, DOMAIN, ApplianceDeviceClass, Role

R = Role


@dataclass(frozen=True)
class Rule:
    """Match an entity to one or more roles."""

    roles: tuple[Role, ...]
    domains: tuple[str, ...]
    keys: tuple[str, ...] = ()  # translation_key equals one of these
    key_suffix: tuple[str, ...] = ()  # translation_key ends with one of these
    uid_suffix: tuple[str, ...] = ()  # unique_id ends with one of these
    uid_contains: tuple[str, ...] = ()  # unique_id contains one of these

    def matches(self, entry: er.RegistryEntry) -> bool:
        if entry.domain not in self.domains:
            return False
        key = entry.translation_key or ""
        uid = entry.unique_id or ""
        return (
            (bool(self.keys) and key in self.keys)
            or (bool(self.key_suffix) and key.endswith(self.key_suffix))
            or (bool(self.uid_suffix) and uid.endswith(self.uid_suffix))
            or (bool(self.uid_contains) and any(p in uid for p in self.uid_contains))
        )


SENSOR = ("sensor",)
BINARY = ("binary_sensor",)
BUTTON = ("button",)
SELECT = ("select",)
NUMBER = ("number",)
SWITCH = ("switch",)

PROFILES: dict[str, tuple[Rule, ...]] = {
    # Bosch, Siemens, Neff, Gaggenau, Constructa
    "home_connect": (
        Rule((R.OPERATION_STATE,), SENSOR, keys=("operation_state",)),
        Rule((R.POWER,), SWITCH, keys=("power",)),
        Rule((R.SELECTED_PROGRAM,), SELECT, keys=("selected_program",)),
        Rule((R.ACTIVE_PROGRAM,), SELECT, keys=("active_program",)),
        Rule((R.PAUSE,), BUTTON, keys=("pause_program",)),
        Rule((R.RESUME,), BUTTON, keys=("resume_program",)),
        Rule((R.STOP,), BUTTON, keys=("stop_program",)),
        Rule((R.FINISH_TIME,), SENSOR, keys=("program_finish_time",)),
        Rule((R.PROGRESS,), SENSOR, keys=("program_progress",)),
        Rule((R.ELAPSED_TIME,), SENSOR, uid_suffix=("BSH.Common.Option.ElapsedProgramTime",)),
        Rule((R.DOOR,), SENSOR, keys=("door",)),
        Rule((R.TARGET_TEMPERATURE,), NUMBER, keys=("setpoint_temperature",)),
        Rule((R.CURRENT_TEMPERATURE,), SENSOR, keys=("oven_current_cavity_temperature",)),
        Rule((R.REMOTE_START,), BINARY, keys=("remote_start",)),
        Rule((R.DELAYED_START,), NUMBER, keys=("start_in_relative",)),
    ),
    "miele": (
        Rule((R.OPERATION_STATE,), SENSOR, keys=("status",)),
        Rule((R.POWER,), SWITCH, keys=("power",)),
        # Miele resumes a paused program with the start action.
        Rule((R.START, R.RESUME), BUTTON, keys=("start",)),
        Rule((R.PAUSE,), BUTTON, keys=("pause",)),
        Rule((R.STOP,), BUTTON, keys=("stop",)),
        Rule((R.ACTIVE_PROGRAM,), SENSOR, keys=("program_id",)),
        Rule((R.FINISH_TIME,), SENSOR, keys=("finish",)),
        Rule((R.REMAINING_TIME,), SENSOR, keys=("remaining_time",)),
        Rule((R.ELAPSED_TIME,), SENSOR, keys=("elapsed_time",)),
        Rule((R.TARGET_TEMPERATURE,), SENSOR, keys=("target_temperature",)),
        Rule((R.CURRENT_TEMPERATURE,), SENSOR, uid_suffix=("-state_temperature_1",)),
        Rule((R.DOOR,), BINARY, uid_suffix=("-state_signal_door",)),
        Rule((R.REMOTE_START,), BINARY, keys=("mobile_start",)),
    ),
    # Samsung
    "smartthings": (
        Rule((R.OPERATION_STATE,), SENSOR, key_suffix=("_machine_state",)),
        Rule((R.START, R.PAUSE, R.RESUME, R.STOP), SELECT, keys=("operating_state",)),
        Rule((R.FINISH_TIME,), SENSOR, keys=("completion_time",)),
        Rule((R.TARGET_TEMPERATURE,), NUMBER + SENSOR, keys=("oven_setpoint",)),
        Rule((R.DOOR,), BINARY, keys=("door",)),
        Rule((R.REMOTE_START,), BINARY, keys=("remote_control",)),
        Rule((R.ACTIVE_PROGRAM,), SENSOR, keys=("washer_mode", "dryer_mode", "oven_mode")),
    ),
    "lg_thinq": (
        Rule((R.OPERATION_STATE,), SENSOR, keys=("current_state",)),
        Rule((R.START, R.RESUME, R.STOP, R.POWER), SELECT, keys=("operation_mode",)),
        Rule((R.REMAINING_TIME,), SENSOR, keys=("remain",)),
        Rule((R.DELAYED_START,), NUMBER, keys=("relative_hour_to_start_wm", "relative_hour_to_start")),
        Rule((R.TARGET_TEMPERATURE,), NUMBER, keys=("target_temperature",)),
        Rule((R.CURRENT_TEMPERATURE,), SENSOR, keys=("current_temperature",)),
        Rule((R.REMOTE_START,), BINARY, keys=("remote_control_enabled",)),
        Rule((R.ACTIVE_PROGRAM,), SENSOR, keys=("current_dish_washing_course", "current_course")),
    ),
    "whirlpool": (
        Rule((R.OPERATION_STATE,), SENSOR, keys=("washer_state", "dryer_state", "oven_state")),
        Rule((R.FINISH_TIME,), SENSOR, keys=("end_time",)),
        Rule((R.CURRENT_TEMPERATURE,), SENSOR, keys=("oven_current_temperature",)),
        Rule((R.TARGET_TEMPERATURE,), SENSOR, keys=("oven_target_temperature",)),
        Rule((R.ACTIVE_PROGRAM,), SENSOR, keys=("oven_cook_mode",)),
    ),
    # Matter 1.3+ dishwashers, laundry washers and dryers, ovens
    "matter": (
        Rule((R.OPERATION_STATE,), SENSOR, keys=("operational_state",)),
        Rule((R.START,), BUTTON, keys=("start",)),
        Rule((R.PAUSE,), BUTTON, keys=("pause",)),
        Rule((R.RESUME,), BUTTON, keys=("resume",)),
        Rule((R.STOP,), BUTTON, keys=("stop",)),
        Rule((R.FINISH_TIME,), SENSOR, keys=("estimated_end_time",)),
        Rule(
            (R.SELECTED_PROGRAM,),
            SELECT,
            uid_contains=("-MatterDishwasherMode-", "-MatterLaundryWasherMode-", "-MatterOvenMode-"),
        ),
        Rule((R.TARGET_TEMPERATURE,), NUMBER, keys=("temperature_setpoint",)),
        Rule((R.DOOR,), BINARY, keys=("alarm_door",)),
    ),
}

# Entities that report a problem the user has to deal with.
ALERT_KEYS: dict[str, tuple[str, ...]] = {
    "lg_thinq": ("rinse_refill", "machine_clean_reminder"),
}

# Home Connect event sensors. Most are alerts (salt low, clean the filter);
# these are notices, worth showing but not a problem.
HC_EVENT_OPTIONS = {"confirmed", "off", "present"}
HC_NOTICE_EVENTS = {
    "program_aborted",
    "preheat_finished",
    "regular_preheat_finished",
    "alarm_clock_elapsed",
    "drying_process_finished",
}
# Already told by the state itself.
HC_SKIPPED_EVENTS = {"program_finished"}
HC_OPTION_ROLE_KEYS = {"setpoint_temperature", "start_in_relative"}

# Layer 3: keywords, for integrations without a profile.
KEYWORDS: dict[Role, tuple[tuple[str, ...], tuple[str, ...]]] = {
    R.OPERATION_STATE: (SENSOR, ("operation_state", "operational_state", "machine_state", "appliance_state", "status")),
    R.POWER: (SWITCH, ("power",)),
    R.SELECTED_PROGRAM: (SELECT, ("selected_program", "program", "cycle", "course", "mode")),
    R.START: (BUTTON, ("start",)),
    R.PAUSE: (BUTTON, ("pause",)),
    R.RESUME: (BUTTON, ("resume",)),
    R.STOP: (BUTTON, ("stop", "cancel")),
    R.REMAINING_TIME: (SENSOR, ("remaining", "time_left", "remain")),
    R.ELAPSED_TIME: (SENSOR, ("elapsed", "running_time", "run_time")),
    R.PROGRESS: (SENSOR, ("progress",)),
    R.DOOR: (BINARY + SENSOR, ("door",)),
    R.TARGET_TEMPERATURE: (NUMBER, ("target_temp", "setpoint", "set_temp")),
    R.REMOTE_START: (BINARY, ("remote_start", "remote_control")),
    R.DELAYED_START: (NUMBER, ("start_in", "delay", "delayed_start")),
}

# Device type, from the device's model and name and from entity keys.
# Order matters: "dishwasher" contains "washer", "washer_dryer" contains both.
DEVICE_CLASS_WORDS: tuple[tuple[str, ApplianceDeviceClass], ...] = (
    (r"dish[ _-]?wash|vaatwas|geschirrsp|lave[ -]?vaisselle", ApplianceDeviceClass.DISHWASHER),
    (r"washer[ _-]?dryer|wash[ _-]?tower|was[ -]?droog|waschtrockner", ApplianceDeviceClass.WASHER_DRYER),
    (r"dryer|tumble|droger|trockner|s[eè]che[ -]?linge", ApplianceDeviceClass.DRYER),
    (r"washer|washing|wasmachine|waschmaschine|laundry", ApplianceDeviceClass.WASHER),
    (r"coffee|koffie|kaffee|espresso", ApplianceDeviceClass.COFFEE_MAKER),
    (r"hood|afzuig|dunstabzug", ApplianceDeviceClass.HOOD),
    (r"cooktop|\bhob\b|kookplaat|kochfeld|cooking_hob", ApplianceDeviceClass.COOKTOP),
    (r"oven|stove|\brange\b|backofen|four\b|steam[ _-]?cook", ApplianceDeviceClass.OVEN),
    (r"micro[ _-]?wave|magnetron|mikrowelle|micro[ -]?ondes", ApplianceDeviceClass.MICROWAVE),
)


@dataclass
class Discovered:
    """What was found on a source device."""

    roles: dict[Role, str] = field(default_factory=dict)
    program_options: list[str] = field(default_factory=list)
    alerts: list[str] = field(default_factory=list)
    notices: list[str] = field(default_factory=list)
    device_class: ApplianceDeviceClass | None = None


def guess_device_class(texts: Iterable[str]) -> ApplianceDeviceClass | None:
    """First device type whose words appear in the texts (most specific first)."""
    joined = " ".join(t for t in texts if t).lower()
    for pattern, device_class in DEVICE_CLASS_WORDS:
        if re.search(pattern, joined):
            return device_class
    return None


def _options(entry: er.RegistryEntry) -> list[str]:
    return [str(o) for o in (entry.capabilities or {}).get("options") or []]


def _control_ok(entry: er.RegistryEntry, role: Role) -> bool:
    """A select can only fill a control role if it has a matching option."""
    if entry.domain != "select" or role not in CONTROL_OPTIONS:
        return True
    options = _options(entry)
    return not options or any(o in options for o in CONTROL_OPTIONS[role])


def _assign(found: Discovered, entry: er.RegistryEntry, roles: Iterable[Role]) -> bool:
    assigned = False
    for role in roles:
        if role not in found.roles and _control_ok(entry, role):
            found.roles[role] = entry.entity_id
            assigned = True
    return assigned


def _by_device_class(found: Discovered, entry: er.RegistryEntry, hay: str) -> bool:
    """Layer 2: rules on device class that hold for any integration."""
    dc = entry.original_device_class
    if entry.domain == "binary_sensor" and dc == "door":
        return _assign(found, entry, (R.DOOR,))
    if entry.domain == "sensor" and dc == "timestamp" and re.search(r"finish|end|complet|ready|done", hay):
        return _assign(found, entry, (R.FINISH_TIME,))
    if entry.domain == "sensor" and dc == "duration" and "remain" in hay:
        return _assign(found, entry, (R.REMAINING_TIME,))
    if entry.domain == "sensor" and dc == "temperature" and not re.search(r"target|setpoint|core", hay):
        return _assign(found, entry, (R.CURRENT_TEMPERATURE,))
    return False


def current_device_id(hass: HomeAssistant, device_id: str | None) -> str | None:
    """The device that holds the appliance's entities now.

    Home Assistant split devices that were shared by integrations. The ID we stored
    then stands for all parts, and entities can't be linked to it.
    """
    if not device_id:
        return device_id
    entries = er.async_entries_for_device(
        er.async_get(hass), device_id, include_disabled_entities=True
    )
    holders = Counter(e.device_id for e in entries if e.platform != DOMAIN and e.device_id)
    return holders.most_common(1)[0][0] if holders else device_id


def discover(hass: HomeAssistant, device_id: str | None) -> Discovered:
    """Map the entities of a device to roles."""
    found = Discovered()
    if not device_id:
        return found

    registry = er.async_get(hass)
    entries = [
        e
        for e in sorted(
            er.async_entries_for_device(registry, device_id, include_disabled_entities=True),
            key=lambda e: e.entity_id,
        )
        if e.domain != "appliance"
    ]

    # What the device calls itself beats what its entities hint at: a combi
    # oven named "Oven" has microwave programs but is still an oven.
    device_texts: list[str] = []
    if device := dr.async_get(hass).async_get(device_id):
        device_texts = [device.model or "", device.name_by_user or "", device.name or "", device.model_id or ""]
    texts: list[str] = []

    leftover: list[er.RegistryEntry] = []
    for entry in entries:
        key = entry.translation_key or ""
        texts += [key, entry.unique_id or ""]
        if key in ("selected_program", "active_program"):
            texts += _options(entry)[:3]
        disabled = entry.disabled_by is not None

        # Alerts
        if entry.platform == "home_connect" and entry.domain == "sensor" and set(_options(entry)) == HC_EVENT_OPTIONS:
            if disabled or key in HC_SKIPPED_EVENTS:
                continue
            (found.notices if key in HC_NOTICE_EVENTS else found.alerts).append(entry.entity_id)
            continue
        if (
            entry.domain == "binary_sensor" and entry.original_device_class == "problem"
        ) or key in ALERT_KEYS.get(entry.platform, ()):
            if not disabled:
                found.alerts.append(entry.entity_id)
            continue
        if disabled:
            continue

        # Layer 1: brand profile
        rule = next((r for r in PROFILES.get(entry.platform, ()) if r.matches(entry)), None)
        if rule is not None:
            _assign(found, entry, rule.roles)
            continue

        # Home Connect program options (half load, Vario Speed, …)
        if (
            entry.platform == "home_connect"
            and entry.domain in ("switch", "number", "select")
            and ".Option." in (entry.unique_id or "")
            and key not in HC_OPTION_ROLE_KEYS
        ):
            found.program_options.append(entry.entity_id)
            continue

        leftover.append(entry)

    # Layers 2 and 3 only fill what the profile left open.
    for entry in leftover:
        hay = " ".join(
            filter(None, (entry.translation_key, entry.unique_id, entry.entity_id, entry.original_name))
        ).lower()
        if _by_device_class(found, entry, hay):
            continue
        for role, (domains, words) in KEYWORDS.items():
            if role in found.roles or entry.domain not in domains:
                continue
            if any(word in hay for word in words) and _assign(found, entry, (role,)):
                break

    found.device_class = guess_device_class(device_texts) or guess_device_class(texts)
    return found
