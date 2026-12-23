"""The appliance entity: one entity that combines the entities of an appliance."""

from __future__ import annotations

from datetime import datetime, timedelta
import json
import logging
from pathlib import Path
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import (
    ATTR_ENTITY_ID,
    ATTR_UNIT_OF_MEASUREMENT,
    STATE_OFF,
    STATE_ON,
    STATE_UNAVAILABLE,
    STATE_UNKNOWN,
)
from homeassistant.core import Event, HomeAssistant, State, callback
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity import Entity
from homeassistant.helpers.event import async_track_state_change_event
from homeassistant.util import dt as dt_util

from .const import (
    ACTIVE_STATES,
    ATTR_DELAYED_START_STEP,
    CONTROL_OPTIONS,
    POWER_OFF_OPTIONS,
    POWER_ON_OPTIONS,
    ATTR_ACTIVE_ALERTS,
    ATTR_ACTIVE_NOTICES,
    ATTR_NOTICES,
    ATTR_ACTIVE_PROGRAM,
    ATTR_ALERTS,
    ATTR_CURRENT_TEMPERATURE,
    ATTR_DELAYED_START,
    ATTR_DELAYED_START_MAX,
    ATTR_DOOR,
    ATTR_ELAPSED_TIME,
    ATTR_ENTITIES,
    ATTR_FINISH_TIME,
    ATTR_MAX_TEMP,
    ATTR_MIN_TEMP,
    ATTR_PROGRAM,
    ATTR_PROGRAM_LIST,
    ATTR_PROGRAM_OPTIONS,
    ATTR_PROGRESS,
    ATTR_RAW_STATE,
    ATTR_REMAINING_TIME,
    ATTR_REMOTE_START,
    ATTR_TARGET_TEMPERATURE,
    ATTR_TEMP_STEP,
    ATTR_TEMP_UNIT,
    CONF_ALERTS,
    CONF_AUTO_DISCOVER,
    CONF_DEVICE_CLASS,
    CONF_PROGRAM_OPTIONS,
    CONF_SOURCE_DEVICE,
    DOMAIN,
    ApplianceDeviceClass,
    ApplianceEntityFeature,
    ApplianceState,
    Role,
)
from .discovery import current_device_id, discover

_LOGGER = logging.getLogger(__name__)

_INVALID = (None, STATE_UNAVAILABLE, STATE_UNKNOWN, "")

# Raw states, lower-cased with spaces and dashes as underscores.
STATE_MAP: dict[str, ApplianceState] = {
    # Home Connect
    "inactive": ApplianceState.IDLE,
    "ready": ApplianceState.READY,
    "delayedstart": ApplianceState.DELAYED_START,
    "run": ApplianceState.RUNNING,
    "pause": ApplianceState.PAUSED,
    "actionrequired": ApplianceState.ACTION_REQUIRED,
    "finished": ApplianceState.FINISHED,
    "error": ApplianceState.ERROR,
    "aborting": ApplianceState.ABORTING,
    # Common synonyms used by other integrations
    "off": ApplianceState.OFF,
    "standby": ApplianceState.IDLE,
    "idle": ApplianceState.IDLE,
    "on": ApplianceState.READY,
    "programmed": ApplianceState.READY,
    "waiting_to_start": ApplianceState.DELAYED_START,
    "delayed_start": ApplianceState.DELAYED_START,
    "delayed": ApplianceState.DELAYED_START,
    "running": ApplianceState.RUNNING,
    "in_use": ApplianceState.RUNNING,
    "washing": ApplianceState.RUNNING,
    "rinsing": ApplianceState.RUNNING,
    "drying": ApplianceState.RUNNING,
    "heating": ApplianceState.RUNNING,
    "cooking": ApplianceState.RUNNING,
    "paused": ApplianceState.PAUSED,
    "action_required": ApplianceState.ACTION_REQUIRED,
    "end": ApplianceState.FINISHED,
    "done": ApplianceState.FINISHED,
    "complete": ApplianceState.FINISHED,
    "completed": ApplianceState.FINISHED,
    "end_programmed": ApplianceState.FINISHED,
    "failure": ApplianceState.ERROR,
    "fault": ApplianceState.ERROR,
    # Matter
    "stopped": ApplianceState.IDLE,
    # SmartThings machine state
    "stop": ApplianceState.IDLE,
    # Miele
    "program_ended": ApplianceState.FINISHED,
    "program_interrupted": ApplianceState.ACTION_REQUIRED,
    "rinse_hold": ApplianceState.ACTION_REQUIRED,
    "service": ApplianceState.ACTION_REQUIRED,
    "autocleaning": ApplianceState.RUNNING,
    "not_connected": ApplianceState.OFF,
    # LG ThinQ
    "initial": ApplianceState.READY,
    "power_on": ApplianceState.READY,
    "power_off": ApplianceState.OFF,
    "sleep": ApplianceState.IDLE,
    "cancel": ApplianceState.IDLE,
    "reservation": ApplianceState.DELAYED_START,
    "reserved": ApplianceState.DELAYED_START,
    "power_fail": ApplianceState.ERROR,
    "running_end": ApplianceState.FINISHED,
    "cook_complete": ApplianceState.FINISHED,
    # Whirlpool
    "setting": ApplianceState.READY,
    "system_initialize": ApplianceState.IDLE,
    "cancelled": ApplianceState.IDLE,
    "delay_countdown": ApplianceState.DELAYED_START,
    "smart_delay": ApplianceState.DELAYED_START,
    "delay_paused": ApplianceState.PAUSED,
    "smart_grid_pause": ApplianceState.PAUSED,
    "hard_stop_or_error": ApplianceState.ERROR,
    "exception": ApplianceState.ERROR,
    "power_failure": ApplianceState.ERROR,
}

# For raw states nobody has listed: look at the words in it.
# Order matters, e.g. "preheat_complete" is still running and "delay_paused" is paused.
STATE_WORDS: tuple[tuple[frozenset[str], ApplianceState], ...] = (
    (frozenset({"error", "fail", "failure", "fault", "alarm", "fout", "storing", "fehler", "störung"}), ApplianceState.ERROR),
    (frozenset({"pause", "paused", "hold", "gepauzeerd", "pauze", "pausiert"}), ApplianceState.PAUSED),
    (frozenset({"delay", "delayed", "reservation", "reserved", "scheduled", "countdown", "uitgesteld", "gepland", "verzögert"}), ApplianceState.DELAYED_START),
    (frozenset({"preheat", "preheating", "heating", "cooking", "cook", "running", "run", "working",
                "washing", "wash", "rinsing", "rinse", "spinning", "spin", "drying", "dry", "soaking",
                "steam", "cooling", "prewash", "cycle", "maincycle", "postcycle",
                "bezig", "wassen", "spoelen", "centrifugeren", "drogen", "verwarmen", "voorwas", "koken",
                "läuft", "waschen", "spülen", "schleudern", "trocknen", "heizen"}), ApplianceState.RUNNING),
    (frozenset({"end", "ended", "done", "complete", "completed", "finished", "finish", "klaar", "voltooid", "fertig", "beendet"}), ApplianceState.FINISHED),
    (frozenset({"uit", "aus"}), ApplianceState.OFF),
    (frozenset({"standby", "idle", "inactive", "inactief"}), ApplianceState.IDLE),
    (frozenset({"ready", "programmed", "initial", "gereed", "bereit"}), ApplianceState.READY),
)


def normalise_state(raw: str) -> str:
    """Map any integration's state onto the appliance states."""
    key = raw.strip().lower().replace(" ", "_").replace("-", "_")
    if key in STATE_MAP:
        return STATE_MAP[key]
    words = set(key.split("_"))
    for match, state in STATE_WORDS:
        if words & match:
            return state
    return key

ALERT_ACTIVE = {"present", STATE_ON, "problem"}

# The same icons as icons.json. The frontend does not pick up entity_component
# icons for a domain it doesn't know, so the entity also sets them itself.
_ICONS: dict[str, dict] = json.loads(
    (Path(__file__).parent / "icons.json").read_text(encoding="utf-8")
)["entity_component"]


def icon_for(device_class: str | None, state: str | None) -> str:
    """Icon for a device class and state, falling back to the generic one."""
    for key in (device_class, "_"):
        if key and (entry := _ICONS.get(key)):
            return entry.get("state", {}).get(state or "", entry["default"])
    return "mdi:power-plug"

_TIME_FACTORS = {"s": 1, "min": 60, "h": 3600, "d": 86400}


def _float(value: Any) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _seconds(state: State | None) -> float | None:
    if state is None or state.state in _INVALID:
        return None
    value = _float(state.state)
    if value is None:
        return None
    unit = state.attributes.get(ATTR_UNIT_OF_MEASUREMENT, "s")
    return value * _TIME_FACTORS.get(unit, 1)


def _datetime(state: State | None) -> datetime | None:
    if state is None or state.state in _INVALID:
        return None
    return dt_util.parse_datetime(state.state)


class ApplianceEntity(Entity):
    """One entity that represents a household appliance."""

    _attr_has_entity_name = True
    _attr_name = None
    _attr_should_poll = False

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        """Initialise from a config entry."""
        self.hass = hass
        self._entry = entry
        conf = {**entry.data, **entry.options}
        self._source_device = current_device_id(hass, conf.get(CONF_SOURCE_DEVICE))
        self._auto: bool = conf.get(CONF_AUTO_DISCOVER, True)
        self._explicit_roles = {
            Role(key): value
            for key, value in conf.items()
            if key in Role._value2member_map_ and value
        }
        self._explicit_options: list[str] = list(conf.get(CONF_PROGRAM_OPTIONS) or [])
        self._explicit_alerts: list[str] = list(conf.get(CONF_ALERTS) or [])
        self._attr_unique_id = entry.entry_id
        self._attr_device_class = conf.get(CONF_DEVICE_CLASS) or ApplianceDeviceClass.OTHER

        self.roles: dict[Role, str] = {}
        self.program_options: list[str] = []
        self.alerts: list[str] = []
        self.notices: list[str] = []
        self._unsub_states = None
        self._attach_to_device(entry)
        self._resolve()

    # ------------------------------------------------------------------ setup

    def _attach_to_device(self, entry: ConfigEntry) -> None:
        if self._source_device and (
            device := dr.async_get(self.hass).async_get(self._source_device)
        ):
            # Link to the appliance's own device, so the entity shows up on its page
            # and inherits its area. Device info with its identifiers would make a
            # second device since Home Assistant allows one config entry per device.
            self.device_entry = device
            return
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)},
            name=entry.title,
            manufacturer="Appliance",
            model=str(self._attr_device_class).replace("_", " ").capitalize(),
        )

    def _resolve(self) -> None:
        found = discover(self.hass, self._source_device) if self._auto else None
        roles: dict[Role, str] = dict(found.roles) if found else {}
        roles.update(self._explicit_roles)
        self.roles = roles
        self.program_options = self._explicit_options or (found.program_options if found else [])
        self.alerts = self._explicit_alerts or (found.alerts if found else [])
        self.notices = found.notices if found else []
        self._attr_supported_features = self._features()

    def _tracked(self) -> list[str]:
        return sorted({*self.roles.values(), *self.program_options, *self.alerts, *self.notices})

    async def async_added_to_hass(self) -> None:
        """Subscribe to the underlying entities."""
        self._subscribe()
        if self._source_device:
            self.async_on_remove(
                self.hass.bus.async_listen(
                    er.EVENT_ENTITY_REGISTRY_UPDATED, self._registry_updated
                )
            )

    async def async_will_remove_from_hass(self) -> None:
        """Unsubscribe."""
        if self._unsub_states:
            self._unsub_states()
            self._unsub_states = None

    def _subscribe(self) -> None:
        if self._unsub_states:
            self._unsub_states()
        self._unsub_states = async_track_state_change_event(
            self.hass, self._tracked(), self._state_changed
        )

    @callback
    def _state_changed(self, event: Event) -> None:
        self.async_write_ha_state()

    @callback
    def _registry_updated(self, event: Event) -> None:
        """Re-map when Home Connect adds or removes option entities."""
        entity_id = event.data.get(ATTR_ENTITY_ID)
        entry = er.async_get(self.hass).async_get(entity_id) if entity_id else None
        if (
            entry is not None
            and entry.device_id != self._source_device
            and entity_id not in self._tracked()
        ):
            return
        if entry is None and entity_id not in self._tracked():
            return
        before = (dict(self.roles), list(self.program_options), list(self.alerts), list(self.notices))
        self._resolve()
        if before != (self.roles, self.program_options, self.alerts, self.notices):
            self._subscribe()
            self.async_write_ha_state()

    # ---------------------------------------------------------------- helpers

    def _state(self, role: Role) -> State | None:
        entity_id = self.roles.get(role)
        return self.hass.states.get(entity_id) if entity_id else None

    def _valid(self, role: Role) -> State | None:
        state = self._state(role)
        return None if state is None or state.state in _INVALID else state

    def _power_state(self) -> State | None:
        """Power as on/off, also when it is a select (LG ThinQ)."""
        power = self._valid(Role.POWER)
        if power is None or power.domain != "select":
            return power
        if power.state in POWER_OFF_OPTIONS:
            return State(power.entity_id, STATE_OFF)
        if power.state in POWER_ON_OPTIONS:
            return State(power.entity_id, STATE_ON)
        return None

    def _domain(self, role: Role) -> str | None:
        entity_id = self.roles.get(role)
        return entity_id.split(".", 1)[0] if entity_id else None

    def _features(self) -> ApplianceEntityFeature:
        r = self.roles
        features = ApplianceEntityFeature(0)
        if Role.START in r or (
            self._domain(Role.ACTIVE_PROGRAM) == "select" and Role.SELECTED_PROGRAM in r
        ):
            features |= ApplianceEntityFeature.START
        if Role.PAUSE in r:
            features |= ApplianceEntityFeature.PAUSE
        if Role.RESUME in r:
            features |= ApplianceEntityFeature.RESUME
        if Role.STOP in r:
            features |= ApplianceEntityFeature.STOP
        if self._domain(Role.SELECTED_PROGRAM) in ("select", "input_select"):
            features |= ApplianceEntityFeature.SELECT_PROGRAM
        if r.keys() & {Role.PROGRESS, Role.FINISH_TIME, Role.REMAINING_TIME}:
            features |= ApplianceEntityFeature.PROGRESS
        if self._domain(Role.TARGET_TEMPERATURE) in ("number", "input_number"):
            features |= ApplianceEntityFeature.TARGET_TEMPERATURE
        if Role.CURRENT_TEMPERATURE in r:
            features |= ApplianceEntityFeature.CURRENT_TEMPERATURE
        if Role.DELAYED_START in r:
            features |= ApplianceEntityFeature.DELAYED_START
        if Role.POWER in r:
            features |= ApplianceEntityFeature.TURN_ON_OFF
        return features

    @staticmethod
    def _normalise(raw: str) -> str:
        return raw.strip().lower().replace(" ", "_").replace("-", "_")

    # ------------------------------------------------------------------ state

    @property
    def available(self) -> bool:
        """Available when the status or the power entity is."""
        return any(
            (s := self._state(role)) is not None and s.state != STATE_UNAVAILABLE
            for role in (Role.OPERATION_STATE, Role.POWER)
        )

    @property
    def state(self) -> str | None:
        """Return the normalised state."""
        op = self._valid(Role.OPERATION_STATE)
        power = self._power_state()
        result: str | None = None
        if op is not None:
            result = normalise_state(op.state)
        if power is not None and power.state == STATE_OFF:
            if result in (None, ApplianceState.IDLE, ApplianceState.READY):
                return ApplianceState.OFF
        if result is None and power is not None:
            return ApplianceState.READY if power.state == STATE_ON else ApplianceState.OFF
        return result

    @property
    def icon(self) -> str:
        """Icon for this type of appliance in its current state."""
        return icon_for(self._attr_device_class, self.state)

    @property
    def is_active(self) -> bool:
        """Whether a program is running (or about to)."""
        return self.state in ACTIVE_STATES

    def _finish_time(self) -> datetime | None:
        if (finish := _datetime(self._state(Role.FINISH_TIME))) is not None:
            return finish
        if (remaining := _seconds(self._state(Role.REMAINING_TIME))) is not None:
            return dt_util.utcnow() + timedelta(seconds=remaining)
        return None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return everything a card or dialog needs."""
        attrs: dict[str, Any] = {ATTR_ENTITIES: {str(k): v for k, v in self.roles.items()}}

        if (op := self._valid(Role.OPERATION_STATE)) is not None:
            attrs[ATTR_RAW_STATE] = op.state

        if (selected := self._state(Role.SELECTED_PROGRAM)) is not None and selected.domain != "sensor":
            attrs[ATTR_PROGRAM_LIST] = list(selected.attributes.get("options", []))
            if selected.state not in _INVALID:
                attrs[ATTR_PROGRAM] = selected.state
        if (active := self._valid(Role.ACTIVE_PROGRAM)) is not None:
            attrs[ATTR_ACTIVE_PROGRAM] = active.state
            if self.is_active:
                attrs[ATTR_PROGRAM] = active.state

        finish = self._finish_time() if self.is_active or self.state == ApplianceState.FINISHED else None
        if finish is not None:
            attrs[ATTR_FINISH_TIME] = finish.isoformat()
            attrs[ATTR_REMAINING_TIME] = max(0, int((finish - dt_util.utcnow()).total_seconds()))
        if (elapsed := _seconds(self._state(Role.ELAPSED_TIME))) is not None:
            attrs[ATTR_ELAPSED_TIME] = int(elapsed)
        if (progress := self._valid(Role.PROGRESS)) is not None and (
            value := _float(progress.state)
        ) is not None:
            attrs[ATTR_PROGRESS] = round(value)

        if (door := self._valid(Role.DOOR)) is not None:
            if door.domain == "binary_sensor":
                attrs[ATTR_DOOR] = "open" if door.state == STATE_ON else "closed"
            else:
                attrs[ATTR_DOOR] = self._normalise(door.state)

        if (target := self._state(Role.TARGET_TEMPERATURE)) is not None:
            attrs[ATTR_TARGET_TEMPERATURE] = _float(target.state)
            attrs[ATTR_TEMP_UNIT] = target.attributes.get(ATTR_UNIT_OF_MEASUREMENT)
            if target.domain != "sensor":
                attrs[ATTR_MIN_TEMP] = target.attributes.get("min")
                attrs[ATTR_MAX_TEMP] = target.attributes.get("max")
                attrs[ATTR_TEMP_STEP] = target.attributes.get("step")
        if (current := self._valid(Role.CURRENT_TEMPERATURE)) is not None:
            attrs[ATTR_CURRENT_TEMPERATURE] = _float(current.state)
            attrs.setdefault(ATTR_TEMP_UNIT, current.attributes.get(ATTR_UNIT_OF_MEASUREMENT))

        if (remote := self._valid(Role.REMOTE_START)) is not None:
            attrs[ATTR_REMOTE_START] = remote.state == STATE_ON
        if (delay := self._state(Role.DELAYED_START)) is not None:
            attrs[ATTR_DELAYED_START] = _seconds(delay)
            factor = _TIME_FACTORS.get(delay.attributes.get(ATTR_UNIT_OF_MEASUREMENT, "s"), 1)
            if (dmax := _float(delay.attributes.get("max"))) is not None:
                attrs[ATTR_DELAYED_START_MAX] = dmax * factor
            attrs[ATTR_DELAYED_START_STEP] = (_float(delay.attributes.get("step")) or 1) * factor

        attrs[ATTR_PROGRAM_OPTIONS] = list(self.program_options)
        attrs[ATTR_ALERTS] = list(self.alerts)
        attrs[ATTR_ACTIVE_ALERTS] = [
            entity_id
            for entity_id in self.alerts
            if (s := self.hass.states.get(entity_id)) is not None and s.state in ALERT_ACTIVE
        ]
        attrs[ATTR_NOTICES] = list(self.notices)
        attrs[ATTR_ACTIVE_NOTICES] = [
            entity_id
            for entity_id in self.notices
            if (s := self.hass.states.get(entity_id)) is not None and s.state in ALERT_ACTIVE
        ]
        return attrs

    # --------------------------------------------------------------- services

    async def _call(self, role: Role, value: Any = None) -> None:
        entity_id = self.roles.get(role)
        if not entity_id:
            raise ServiceValidationError(
                translation_domain=DOMAIN,
                translation_key="role_missing",
                translation_placeholders={"role": str(role)},
            )
        domain = entity_id.split(".", 1)[0]
        data: dict[str, Any] = {ATTR_ENTITY_ID: entity_id}
        if domain == "button":
            service = "press"
        elif domain == "script":
            service = "turn_on"
        elif domain in ("select", "input_select") and role in CONTROL_OPTIONS:
            service, data["option"] = "select_option", self._control_option(entity_id, role, value)
        elif domain in ("select", "input_select"):
            service, data["option"] = "select_option", value
        elif domain in ("number", "input_number"):
            service, data["value"] = "set_value", value
        elif domain in ("switch", "input_boolean"):
            service = "turn_on" if value else "turn_off"
        else:
            raise ServiceValidationError(
                translation_domain=DOMAIN,
                translation_key="role_not_actionable",
                translation_placeholders={"entity_id": entity_id},
            )
        await self.hass.services.async_call(
            domain, service, data, blocking=True, context=self._context
        )

    def _control_option(self, entity_id: str, role: Role, value: Any) -> str:
        state = self.hass.states.get(entity_id)
        options = list(state.attributes.get("options", [])) if state else []
        wanted = CONTROL_OPTIONS[role]
        if role is Role.POWER:
            wanted = POWER_ON_OPTIONS if value else POWER_OFF_OPTIONS
        for option in wanted:
            if option in options:
                return option
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="role_not_actionable",
            translation_placeholders={"entity_id": entity_id},
        )

    def _check_program(self, program: str) -> None:
        options = (self._state(Role.SELECTED_PROGRAM) or self._state(Role.ACTIVE_PROGRAM))
        allowed = options.attributes.get("options", []) if options else []
        if allowed and program not in allowed:
            raise ServiceValidationError(
                translation_domain=DOMAIN,
                translation_key="unknown_program",
                translation_placeholders={"program": program},
            )

    async def async_select_program(self, program: str) -> None:
        """Select a program without starting it."""
        self._check_program(program)
        await self._call(Role.SELECTED_PROGRAM, program)

    async def async_start(
        self, program: str | None = None, delay: timedelta | None = None
    ) -> None:
        """Start a program, optionally a different one and/or later."""
        if self.is_active:
            # Home Connect and others refuse this anyway, with a less clear error.
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="already_running"
            )
        if program:
            self._check_program(program)
        if delay is not None:
            await self.async_set_delayed_start(delay)
        if Role.START in self.roles:
            if program and Role.SELECTED_PROGRAM in self.roles:
                await self._call(Role.SELECTED_PROGRAM, program)
            await self._call(Role.START)
            return
        program = program or (
            s.state if (s := self._valid(Role.SELECTED_PROGRAM)) is not None else None
        )
        if not program:
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="no_program"
            )
        await self._call(Role.ACTIVE_PROGRAM, program)

    async def async_pause(self) -> None:
        """Pause the running program."""
        await self._call(Role.PAUSE)

    async def async_resume(self) -> None:
        """Resume the paused program."""
        await self._call(Role.RESUME)

    async def async_stop(self) -> None:
        """Stop the running program."""
        await self._call(Role.STOP)

    async def async_set_temperature(self, temperature: float) -> None:
        """Set the target temperature."""
        await self._call(Role.TARGET_TEMPERATURE, temperature)

    async def async_set_delayed_start(self, delay: timedelta) -> None:
        """Set how long to wait before the program starts."""
        state = self._state(Role.DELAYED_START)
        unit = state.attributes.get(ATTR_UNIT_OF_MEASUREMENT, "s") if state else "s"
        value = delay.total_seconds() / _TIME_FACTORS.get(unit, 1)
        await self._call(Role.DELAYED_START, value)

    async def async_turn_on(self) -> None:
        """Switch the appliance on."""
        await self._call(Role.POWER, True)

    async def async_turn_off(self) -> None:
        """Switch the appliance off."""
        await self._call(Role.POWER, False)
