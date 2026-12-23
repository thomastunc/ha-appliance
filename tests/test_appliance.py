"""Tests against fake Home Connect entities shaped like a real Siemens dishwasher and oven."""

from __future__ import annotations

from datetime import timedelta

from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_mock_service,
)

from custom_components.appliance.const import DOMAIN, ApplianceEntityFeature as F
from custom_components.appliance.discovery import discover

HC = "home_connect"
EVENT = ["confirmed", "off", "present"]
DW_PROGRAMS = [
    "dishcare_dishwasher_program_eco_50",
    "dishcare_dishwasher_program_auto_2",
    "dishcare_dishwasher_program_quick_45",
]
OVEN_PROGRAMS = [
    "cooking_oven_program_heating_mode_hot_air",
    "cooking_oven_program_heating_mode_top_bottom_heating",
]


def _add(hass, reg, device_id, domain, object_id, key, state, attrs=None, *, uid=None, caps=None, disabled=False):
    entry = reg.async_get_or_create(
        domain,
        HC,
        uid or f"HAID-{key}",
        device_id=device_id,
        suggested_object_id=object_id,
        translation_key=key,
        capabilities=caps,
        disabled_by=er.RegistryEntryDisabler.INTEGRATION if disabled else None,
    )
    if not disabled:
        hass.states.async_set(entry.entity_id, state, attrs or {})
    return entry.entity_id


async def _dishwasher(hass: HomeAssistant) -> str:
    hc_entry = MockConfigEntry(domain=HC)
    hc_entry.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(
        config_entry_id=hc_entry.entry_id,
        identifiers={(HC, "SIEMENS-SN63EX03MN-1")},
        name="Vaatwasser",
        manufacturer="Siemens",
        model="SN63EX03MN",
    )
    reg = er.async_get(hass)
    a = lambda *args, **kw: _add(hass, reg, device.id, *args, **kw)  # noqa: E731
    a("sensor", "keuken_vaatwasser_status", "operation_state", "ready",
      {"options": ["inactive", "ready", "delayedstart", "run", "pause", "actionrequired", "finished", "error", "aborting"], "device_class": "enum"})
    a("switch", "keuken_vaatwasser_aan_uit", "power", "on")
    a("select", "keuken_vaatwasser_geselecteerd_programma", "selected_program", DW_PROGRAMS[0], {"options": DW_PROGRAMS}, caps={"options": DW_PROGRAMS})
    a("select", "keuken_vaatwasser_actief_programma", "active_program", "unknown", {"options": DW_PROGRAMS}, caps={"options": DW_PROGRAMS})
    a("button", "keuken_vaatwasser_programma_stoppen", "stop_program", "unknown")
    a("sensor", "keuken_vaatwasser_eindtijd_programma", "program_finish_time", "unavailable", {"device_class": "timestamp"})
    a("sensor", "keuken_vaatwasser_voortgang_programma", "program_progress", "unavailable", {"unit_of_measurement": "%"})
    a("sensor", "keuken_vaatwasser_deur", "door", "closed")
    a("binary_sensor", "keuken_vaatwasser_start_op_afstand", "remote_start", "on")
    a("number", "keuken_vaatwasser_relatieve_starttijd", "start_in_relative", "0",
      {"min": 0, "max": 86400, "unit_of_measurement": "s"}, uid="HAID-BSH.Common.Option.StartInRelative")
    a("switch", "keuken_vaatwasser_halve_lading", "half_load", "off", uid="HAID-Dishcare.Dishwasher.Option.HalfLoad")
    a("switch", "keuken_vaatwasser_vario_speed", "vario_speed_plus", "off", uid="HAID-Dishcare.Dishwasher.Option.VarioSpeedPlus")
    a("sensor", "vaatwasser_zout_bijna_op", "salt_nearly_empty", "present", {"options": EVENT}, caps={"options": EVENT})
    a("sensor", "vaatwasser_glansspoelmiddel_bijna_op", "rinse_aid_nearly_empty", "off", {"options": EVENT}, caps={"options": EVENT}, disabled=True)
    a("sensor", "vaatwasser_programma_voltooid", "program_finished", "off", {"options": EVENT}, caps={"options": EVENT})
    return device.id


async def _create(hass: HomeAssistant, device_id: str) -> str:
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"source_device": device_id})
    assert result["type"] is FlowResultType.FORM and result["step_id"] == "entities"

    # Submit exactly what the form suggests.
    suggested: dict = {}
    for key, value in result["data_schema"].schema.items():
        sv = (key.description or {}).get("suggested_value")
        if hasattr(value, "schema") and hasattr(value.schema, "schema"):
            inner = {}
            for ik in value.schema.schema:
                isv = (ik.description or {}).get("suggested_value")
                if isv:
                    inner[str(ik)] = isv
            suggested[str(key)] = inner
        elif sv is not None:
            suggested[str(key)] = sv
    suggested.setdefault("auto_discover", True)
    result = await hass.config_entries.flow.async_configure(result["flow_id"], suggested)
    assert result["type"] is FlowResultType.CREATE_ENTRY, result
    await hass.async_block_till_done()
    return result["result"].entry_id


async def test_discovery_matches_home_connect(hass: HomeAssistant) -> None:
    device_id = await _dishwasher(hass)
    found = discover(hass, device_id)
    assert found.device_class == "dishwasher"
    assert {str(r) for r in found.roles} == {
        "operation_state", "power", "selected_program", "active_program", "stop",
        "finish_time", "progress", "door", "remote_start", "delayed_start",
    }
    assert found.program_options == ["switch.keuken_vaatwasser_halve_lading", "switch.keuken_vaatwasser_vario_speed"]
    # Disabled alert skipped, "program finished" is left to the state.
    assert found.alerts == ["sensor.vaatwasser_zout_bijna_op"]
    assert found.notices == []


async def test_flow_creates_entity_on_existing_device(hass: HomeAssistant) -> None:
    device_id = await _dishwasher(hass)
    entry_id = await _create(hass, device_id)

    state = hass.states.get("appliance.vaatwasser")
    assert state is not None, hass.states.async_entity_ids(DOMAIN)
    assert state.state == "ready"
    assert state.attributes["device_class"] == "dishwasher"
    assert state.attributes["program"] == DW_PROGRAMS[0]
    assert state.attributes["program_list"] == DW_PROGRAMS
    assert state.attributes["door"] == "closed"
    assert state.attributes["remote_start_allowed"] is True
    assert state.attributes["active_alerts"] == ["sensor.vaatwasser_zout_bijna_op"]
    features = F(state.attributes["supported_features"])
    assert F.START in features and F.STOP in features and F.DELAYED_START in features
    assert F.PAUSE not in features and F.TARGET_TEMPERATURE not in features

    ent = er.async_get(hass).async_get("appliance.vaatwasser")
    assert ent.device_id == device_id
    assert ent.config_entry_id == entry_id

    # Second appliance for the same device is refused.
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"source_device": device_id})
    assert result["type"] is FlowResultType.ABORT


async def test_states_and_services(hass: HomeAssistant) -> None:
    device_id = await _dishwasher(hass)
    await _create(hass, device_id)

    select_calls = async_mock_service(hass, "select", "select_option")
    number_calls = async_mock_service(hass, "number", "set_value")
    button_calls = async_mock_service(hass, "button", "press")
    switch_off = async_mock_service(hass, "switch", "turn_off")

    await hass.services.async_call(
        DOMAIN, "start",
        {"entity_id": "appliance.vaatwasser", "program": DW_PROGRAMS[2], "delay": {"hours": 2}},
        blocking=True,
    )
    assert number_calls[-1].data == {"entity_id": "number.keuken_vaatwasser_relatieve_starttijd", "value": 7200.0}
    assert select_calls[-1].data == {"entity_id": "select.keuken_vaatwasser_actief_programma", "option": DW_PROGRAMS[2]}

    await hass.services.async_call(DOMAIN, "start", {"entity_id": "appliance.vaatwasser"}, blocking=True)
    assert select_calls[-1].data["option"] == DW_PROGRAMS[0]

    await hass.services.async_call(DOMAIN, "stop", {"entity_id": "appliance.vaatwasser"}, blocking=True)
    assert button_calls[-1].data == {"entity_id": "button.keuken_vaatwasser_programma_stoppen"}
    await hass.services.async_call(DOMAIN, "turn_off", {"entity_id": "appliance.vaatwasser"}, blocking=True)
    assert switch_off[-1].data == {"entity_id": "switch.keuken_vaatwasser_aan_uit"}

    # Running with a finish time.
    finish = dt_util.utcnow() + timedelta(minutes=95)
    hass.states.async_set("select.keuken_vaatwasser_actief_programma", DW_PROGRAMS[1], {"options": DW_PROGRAMS})
    hass.states.async_set("sensor.keuken_vaatwasser_eindtijd_programma", finish.isoformat(), {"device_class": "timestamp"})
    hass.states.async_set("sensor.keuken_vaatwasser_voortgang_programma", "37", {"unit_of_measurement": "%"})
    hass.states.async_set("sensor.keuken_vaatwasser_status", "run")
    await hass.async_block_till_done()
    state = hass.states.get("appliance.vaatwasser")
    assert state.state == "running"
    assert state.attributes["program"] == DW_PROGRAMS[1]
    assert state.attributes["progress"] == 37
    assert 94 * 60 <= state.attributes["remaining_time"] <= 95 * 60

    # Starting again while it runs is refused with a clear message.
    from homeassistant.exceptions import ServiceValidationError as _SVE
    import pytest as _pytest

    with _pytest.raises(_SVE, match="already_running|already running"):
        await hass.services.async_call(DOMAIN, "start", {"entity_id": "appliance.vaatwasser"}, blocking=True)

    # Power off while idle reads as off.
    hass.states.async_set("sensor.keuken_vaatwasser_status", "ready")
    hass.states.async_set("switch.keuken_vaatwasser_aan_uit", "off")
    await hass.async_block_till_done()
    assert hass.states.get("appliance.vaatwasser").state == "off"

    # Unknown program is refused; unsupported service is refused.
    import pytest
    from homeassistant.exceptions import HomeAssistantError, ServiceValidationError

    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(DOMAIN, "select_program", {"entity_id": "appliance.vaatwasser", "program": "nope"}, blocking=True)
    with pytest.raises(HomeAssistantError):
        await hass.services.async_call(DOMAIN, "pause", {"entity_id": "appliance.vaatwasser"}, blocking=True)


async def test_oven_picks_up_temperature_when_it_appears(hass: HomeAssistant) -> None:
    hc_entry = MockConfigEntry(domain=HC)
    hc_entry.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(
        config_entry_id=hc_entry.entry_id, identifiers={(HC, "OVEN-1")}, name="Oven", manufacturer="Siemens"
    )
    reg = er.async_get(hass)
    a = lambda *args, **kw: _add(hass, reg, device.id, *args, **kw)  # noqa: E731
    a("sensor", "keuken_oven_status", "operation_state", "inactive")
    a("switch", "keuken_oven_aan_uit", "power", "on")
    a("select", "keuken_oven_geselecteerd_programma", "selected_program", "unknown", {"options": OVEN_PROGRAMS}, caps={"options": OVEN_PROGRAMS})
    a("select", "keuken_oven_actief_programma", "active_program", "unknown", {"options": OVEN_PROGRAMS}, caps={"options": OVEN_PROGRAMS})
    a("button", "keuken_oven_programma_pauzeren", "pause_program", "unknown")
    a("button", "keuken_oven_programma_hervatten", "resume_program", "unavailable")
    a("sensor", "keuken_oven_huidige_temperatuur_in_de_oven", "oven_current_cavity_temperature", "21", {"unit_of_measurement": "°C"})
    a("sensor", "oven_voorverwarming_voltooid", "preheat_finished", "present", {"options": EVENT}, caps={"options": EVENT})
    a("sensor", "oven_programma_voltooid", "program_finished", "off", {"options": EVENT}, caps={"options": EVENT})

    assert discover(hass, device.id).device_class == "oven"
    await _create(hass, device.id)
    state = hass.states.get("appliance.oven")
    assert state.state == "idle"
    assert state.attributes["current_temperature"] == 21
    assert state.attributes["notices"] == ["sensor.oven_voorverwarming_voltooid"]
    assert state.attributes["active_notices"] == ["sensor.oven_voorverwarming_voltooid"]
    assert state.attributes["alerts"] == []
    assert F.TARGET_TEMPERATURE not in F(state.attributes["supported_features"])
    assert F.PAUSE | F.RESUME in F(state.attributes["supported_features"])

    # Selecting a program makes Home Connect create the setpoint entity.
    a("number", "keuken_oven_temperatuur", "setpoint_temperature", "180",
      {"min": 30, "max": 275, "step": 5, "unit_of_measurement": "°C"}, uid="HAID-Cooking.Oven.Option.SetpointTemperature")
    await hass.async_block_till_done()
    state = hass.states.get("appliance.oven")
    assert F.TARGET_TEMPERATURE in F(state.attributes["supported_features"])
    assert state.attributes["target_temperature"] == 180
    assert state.attributes["max_temp"] == 275

    calls = async_mock_service(hass, "number", "set_value")
    await hass.services.async_call(DOMAIN, "set_temperature", {"entity_id": "appliance.oven", "temperature": 200}, blocking=True)
    assert calls[-1].data == {"entity_id": "number.keuken_oven_temperatuur", "value": 200.0}

    # A temperature change on the new entity is followed.
    hass.states.async_set("number.keuken_oven_temperatuur", "200", {"min": 30, "max": 275, "unit_of_measurement": "°C"})
    await hass.async_block_till_done()
    assert hass.states.get("appliance.oven").attributes["target_temperature"] == 200


async def test_options_flow_and_unload(hass: HomeAssistant) -> None:
    device_id = await _dishwasher(hass)
    entry_id = await _create(hass, device_id)
    result = await hass.config_entries.options.async_init(entry_id)
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.options.async_configure(
        result["flow_id"],
        {"device_class": "dishwasher", "auto_discover": False,
         "status": {"operation_state": "sensor.keuken_vaatwasser_status"},
         "program": {}, "progress": {}, "temperature": {}, "extras": {}},
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    state = hass.states.get("appliance.vaatwasser")
    assert state.attributes["entities"] == {"operation_state": "sensor.keuken_vaatwasser_status"}
    assert state.attributes["supported_features"] == 0

    assert await hass.config_entries.async_unload(entry_id)
    await hass.async_block_till_done()
    assert hass.states.get("appliance.vaatwasser").state == "unavailable"


async def test_translations_and_icons_load(hass: HomeAssistant) -> None:
    from homeassistant.helpers.icon import async_get_icons
    from homeassistant.helpers.translation import async_get_translations
    from homeassistant.setup import async_setup_component

    assert await async_setup_component(hass, DOMAIN, {})
    nl = await async_get_translations(hass, "nl", "entity_component", [DOMAIN])
    assert nl["component.appliance.entity_component._.state.running"] == "Bezig"
    assert nl["component.appliance.entity_component.oven.state.running"] == "Aan het verwarmen"
    flow = await async_get_translations(hass, "nl", "config", [DOMAIN])
    assert flow["component.appliance.config.step.entities.sections.program.name"] == "Programma en bediening"
    icons = await async_get_icons(hass, "entity_component", [DOMAIN])
    assert icons[DOMAIN]["dishwasher"]["state"]["error"] == "mdi:dishwasher-alert"
    assert "off" not in icons[DOMAIN]["dishwasher"]["state"]


async def test_icon_follows_type_and_state(hass: HomeAssistant) -> None:
    device_id = await _dishwasher(hass)
    await _create(hass, device_id)
    assert hass.states.get("appliance.vaatwasser").attributes["icon"] == "mdi:dishwasher"
    hass.states.async_set("switch.keuken_vaatwasser_aan_uit", "off")
    await hass.async_block_till_done()
    assert hass.states.get("appliance.vaatwasser").attributes["icon"] == "mdi:dishwasher"  # off stays neutral

    from custom_components.appliance.entity import icon_for

    assert icon_for("oven", "running") == "mdi:stove"
    assert icon_for("washer", "error") == "mdi:washing-machine-alert"
    assert icon_for(None, "off") == "mdi:power-plug"
    assert icon_for("dishwasher", "error") == "mdi:dishwasher-alert"
    assert icon_for("unknown_type", "running") == "mdi:power-plug"


async def test_upgrade_moves_the_entity_off_the_double_device(hass: HomeAssistant) -> None:
    """Versions before 0.4.2 ended up on a device of their own."""
    device_id = await _dishwasher(hass)
    devices, entities = dr.async_get(hass), er.async_get(hass)
    entry = MockConfigEntry(domain=DOMAIN, title="Vaatwasser", data={"source_device": device_id}, unique_id=device_id)
    entry.add_to_hass(hass)
    double = devices.async_get_or_create(config_entry_id=entry.entry_id, identifiers={(DOMAIN, "double")}, name="Vaatwasser")
    old = entities.async_get_or_create(
        DOMAIN, DOMAIN, entry.entry_id, config_entry=entry, device_id=double.id, suggested_object_id="vaatwasser"
    )

    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entities.async_get(old.entity_id).device_id == device_id
    assert devices.async_get(double.id) is None
    assert devices.async_get(device_id) is not None


async def test_source_device_that_home_assistant_split(hass: HomeAssistant, monkeypatch) -> None:
    """The stored ID is then that of the former, shared device."""
    device_id = await _dishwasher(hass)
    lookup = er.async_entries_for_device
    monkeypatch.setattr(
        er, "async_entries_for_device",
        lambda reg, dev, include_disabled_entities=False: lookup(reg, device_id if dev == "former" else dev, include_disabled_entities),
    )  # fmt: skip
    entry = MockConfigEntry(domain=DOMAIN, title="Vaatwasser", data={"source_device": "former"}, unique_id="former")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert er.async_get(hass).async_get("appliance.vaatwasser").device_id == device_id
    assert hass.states.get("appliance.vaatwasser").state == "ready"


async def test_own_device_is_kept_without_a_source_device(hass: HomeAssistant) -> None:
    hass.states.async_set("sensor.x", "running")
    entry = MockConfigEntry(domain=DOMAIN, title="Los", data={"source_device": None}, options={"status": "sensor.x"})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    device_id = er.async_get(hass).async_get("appliance.los").device_id
    assert dr.async_get(hass).async_get(device_id).name == "Los"
