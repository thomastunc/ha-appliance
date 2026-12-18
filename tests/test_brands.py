"""Discovery and control per brand, with entities shaped like each integration creates them."""

from __future__ import annotations

import pytest

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr, entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

from custom_components.appliance.const import DOMAIN, ApplianceEntityFeature as F, Role
from custom_components.appliance.discovery import discover
from custom_components.appliance.entity import normalise_state

from .test_appliance import _create


class Device:
    """A fake device of some integration."""

    def __init__(self, hass: HomeAssistant, platform: str, name: str, model: str | None = None) -> None:
        self.hass = hass
        self.platform = platform
        entry = MockConfigEntry(domain=platform)
        entry.add_to_hass(hass)
        self.id = dr.async_get(hass).async_get_or_create(
            config_entry_id=entry.entry_id,
            identifiers={(platform, f"{name}-id")},
            name=name,
            model=model,
        ).id
        self.reg = er.async_get(hass)

    def add(self, domain, object_id, state, attrs=None, *, key=None, uid=None, dc=None, options=None):
        attrs = dict(attrs or {})
        if options is not None:
            attrs["options"] = options
        if dc:
            attrs["device_class"] = dc
        entry = self.reg.async_get_or_create(
            domain,
            self.platform,
            uid or f"{self.platform}-{object_id}",
            device_id=self.id,
            suggested_object_id=object_id,
            translation_key=key,
            original_device_class=dc,
            capabilities={"options": options} if options is not None else None,
        )
        self.hass.states.async_set(entry.entity_id, state, attrs)
        return entry.entity_id


def roles(found) -> dict[str, str]:
    return {str(k): v for k, v in found.roles.items()}


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        # Home Connect
        ("run", "running"), ("delayedstart", "delayed_start"), ("actionrequired", "action_required"),
        # Miele
        ("in_use", "running"), ("program_ended", "finished"), ("waiting_to_start", "delayed_start"), ("rinse_hold", "action_required"),
        # SmartThings
        ("stop", "idle"), ("run", "running"),
        # LG ThinQ
        ("initial", "ready"), ("spinning", "running"), ("preheat_complete", "running"), ("reservation", "delayed_start"), ("end", "finished"),
        # Whirlpool
        ("running_maincycle", "running"), ("cycle_spinning", "running"), ("delay_paused", "paused"), ("hard_stop_or_error", "error"),
        # Matter
        ("stopped", "idle"),
        # Free text from unknown integrations
        ("Washing", "running"), ("Program Complete", "finished"), ("something_new", "something_new"),
        # Hand-made status sensors in Dutch and German
        ("Spoelen", "running"), ("Klaar", "finished"), ("Uitgesteld", "delayed_start"), ("Fertig", "finished"),
    ],
)
def test_normalise_state(raw: str, expected: str) -> None:
    assert normalise_state(raw) == expected


async def test_miele_dishwasher(hass: HomeAssistant) -> None:
    d = Device(hass, "miele", "G 7310", model="Dishwasher")
    d.add("sensor", "g7310_status", "in_use", key="status", dc="enum", options=["in_use", "off", "on", "program_ended"])
    d.add("switch", "g7310_power", "on", key="power")
    start = d.add("button", "g7310_start", "unknown", key="start")
    d.add("button", "g7310_stop", "unknown", key="stop")
    d.add("button", "g7310_pause", "unknown", key="pause")
    d.add("sensor", "g7310_program", "eco", key="program_id", dc="enum")
    d.add("sensor", "g7310_remaining", "47", {"unit_of_measurement": "min"}, key="remaining_time", dc="duration")
    d.add("sensor", "g7310_elapsed", "73", {"unit_of_measurement": "min"}, key="elapsed_time", dc="duration")
    d.add("binary_sensor", "g7310_door", "off", uid="X-state_signal_door", dc="door")
    d.add("binary_sensor", "g7310_failure", "off", uid="X-state_signal_failure", dc="problem")
    d.add("binary_sensor", "g7310_info", "on", key="notification_active", dc="problem")
    d.add("binary_sensor", "g7310_mobile_start", "on", key="mobile_start")

    found = discover(hass, d.id)
    assert found.device_class == "dishwasher"
    r = roles(found)
    assert r["start"] == r["resume"] == start
    assert {"operation_state", "power", "pause", "stop", "active_program", "remaining_time",
            "elapsed_time", "door", "remote_start"} <= set(r)
    assert len(found.alerts) == 2

    await _create(hass, d.id)
    s = hass.states.get("appliance.g_7310")
    assert s.state == "running"
    assert s.attributes["program"] == "eco"
    assert 46 * 60 <= s.attributes["remaining_time"] <= 47 * 60
    assert s.attributes["door"] == "closed"
    assert s.attributes["active_alerts"] == ["binary_sensor.g7310_info"]
    assert F.SELECT_PROGRAM not in F(s.attributes["supported_features"])

    calls = async_mock_service(hass, "button", "press")
    await hass.services.async_call(DOMAIN, "resume", {"entity_id": "appliance.g_7310"}, blocking=True)
    assert calls[-1].data["entity_id"] == start


async def test_smartthings_washer_uses_operating_state_select(hass: HomeAssistant) -> None:
    d = Device(hass, "smartthings", "Wasmachine", model="WW90T")
    d.add("sensor", "wm_machine_state", "run", key="washer_machine_state", dc="enum", options=["pause", "run", "stop"])
    sel = d.add("select", "wm_operating_state", "run", key="operating_state", options=["pause", "run", "stop"])
    d.add("sensor", "wm_completion", "2026-12-18T15:00:00+00:00", key="completion_time", dc="timestamp")
    d.add("binary_sensor", "wm_remote", "on", key="remote_control")
    d.add("sensor", "wm_mode", "cotton", key="washer_mode")

    found = discover(hass, d.id)
    assert found.device_class == "washer"
    r = roles(found)
    assert r["start"] == r["pause"] == r["resume"] == r["stop"] == sel

    await _create(hass, d.id)
    calls = async_mock_service(hass, "select", "select_option")
    await hass.services.async_call(DOMAIN, "pause", {"entity_id": "appliance.wasmachine"}, blocking=True)
    assert calls[-1].data == {"entity_id": sel, "option": "pause"}
    await hass.services.async_call(DOMAIN, "stop", {"entity_id": "appliance.wasmachine"}, blocking=True)
    assert calls[-1].data["option"] == "stop"
    await hass.services.async_call(DOMAIN, "resume", {"entity_id": "appliance.wasmachine"}, blocking=True)
    assert calls[-1].data["option"] == "run"


async def test_lg_thinq_oven(hass: HomeAssistant) -> None:
    d = Device(hass, "lg_thinq", "Oven", model="LDE4413ST (DEVICE_OVEN)")
    d.add("sensor", "lg_oven_current_state", "preheating", key="current_state", dc="enum")
    op = d.add("select", "lg_oven_operation", "power_on", key="operation_mode",
               options=["cancel", "power_off", "power_on", "preheating", "start", "stop", "wake_up"])
    d.add("number", "lg_oven_target", "200", {"min": 50, "max": 260, "step": 5, "unit_of_measurement": "°C"}, key="target_temperature")
    d.add("sensor", "lg_oven_current_temp", "120", {"unit_of_measurement": "°C"}, key="current_temperature", dc="temperature")
    d.add("sensor", "lg_oven_remain", "35", {"unit_of_measurement": "min"}, key="remain", dc="duration")
    d.add("binary_sensor", "lg_oven_door", "off", dc="door")
    d.add("binary_sensor", "lg_oven_remote", "on", key="remote_control_enabled")

    found = discover(hass, d.id)
    assert found.device_class == "oven"
    r = roles(found)
    assert r["start"] == r["stop"] == r["power"] == op
    assert "pause" not in r  # no pause option on the select

    await _create(hass, d.id)
    s = hass.states.get("appliance.oven")
    assert s.state == "running"
    assert s.attributes["target_temperature"] == 200 and s.attributes["current_temperature"] == 120
    feats = F(s.attributes["supported_features"])
    assert F.TARGET_TEMPERATURE in feats and F.TURN_ON_OFF in feats and F.PAUSE not in feats

    calls = async_mock_service(hass, "select", "select_option")
    await hass.services.async_call(DOMAIN, "turn_off", {"entity_id": "appliance.oven"}, blocking=True)
    assert calls[-1].data["option"] == "power_off"
    hass.states.async_set("sensor.lg_oven_current_state", "initial")
    await hass.async_block_till_done()
    await hass.services.async_call(DOMAIN, "start", {"entity_id": "appliance.oven"}, blocking=True)
    assert calls[-1].data["option"] == "start"

    # Power off through the select reads as off.
    hass.states.async_set("sensor.lg_oven_current_state", "initial")
    hass.states.async_set(op, "power_off", {"options": ["power_off", "power_on", "start", "stop"]})
    await hass.async_block_till_done()
    assert hass.states.get("appliance.oven").state == "off"


async def test_lg_thinq_washer_delayed_start_in_hours(hass: HomeAssistant) -> None:
    d = Device(hass, "lg_thinq", "Was", model="F4WV (DEVICE_WASHER)")
    d.add("sensor", "was_state", "initial", key="current_state")
    d.add("select", "was_op", "stop", key="operation_mode", options=["start", "stop", "power_off", "wake_up"])
    delay = d.add("number", "was_delay", "0", {"min": 0, "max": 19, "step": 1, "unit_of_measurement": "h"}, key="relative_hour_to_start_wm")
    d.add("binary_sensor", "was_rinse", "on", key="rinse_refill")
    found = discover(hass, d.id)
    assert found.device_class == "washer"
    assert found.alerts == ["binary_sensor.was_rinse"]

    await _create(hass, d.id)
    s = hass.states.get("appliance.was")
    assert s.attributes["delayed_start_step"] == 3600
    assert s.attributes["delayed_start_max"] == 19 * 3600
    calls = async_mock_service(hass, "number", "set_value")
    await hass.services.async_call(DOMAIN, "set_delayed_start", {"entity_id": "appliance.was", "delay": {"hours": 3}}, blocking=True)
    assert calls[-1].data == {"entity_id": delay, "value": 3.0}


async def test_whirlpool_dryer_read_only(hass: HomeAssistant) -> None:
    d = Device(hass, "whirlpool", "Dryer", model="WED")
    d.add("sensor", "dryer_state", "cycle_sensing", key="dryer_state", dc="enum")
    d.add("sensor", "dryer_end", "2026-12-18T15:00:00+00:00", key="end_time", dc="timestamp")
    found = discover(hass, d.id)
    assert found.device_class == "dryer"
    await _create(hass, d.id)
    s = hass.states.get("appliance.dryer")
    assert s.state == "running"
    assert s.attributes["supported_features"] & F.PROGRESS
    assert not s.attributes["supported_features"] & (F.START | F.STOP)


async def test_whirlpool_oven_target_is_read_only(hass: HomeAssistant) -> None:
    d = Device(hass, "whirlpool", "Range", model="Oven")
    d.add("sensor", "oven_state", "cooking", key="oven_state", dc="enum")
    d.add("sensor", "oven_target", "180", {"unit_of_measurement": "°C"}, key="oven_target_temperature", dc="temperature")
    d.add("sensor", "oven_current", "175", {"unit_of_measurement": "°C"}, key="oven_current_temperature", dc="temperature")
    found = discover(hass, d.id)
    assert roles(found)["target_temperature"] == "sensor.oven_target"
    assert roles(found)["current_temperature"] == "sensor.oven_current"
    await _create(hass, d.id)
    s = hass.states.get("appliance.range")
    assert s.attributes["target_temperature"] == 180
    assert F.TARGET_TEMPERATURE not in F(s.attributes["supported_features"])
    assert F.CURRENT_TEMPERATURE in F(s.attributes["supported_features"])


async def test_matter_dishwasher(hass: HomeAssistant) -> None:
    d = Device(hass, "matter", "Dishwasher", model="DW-1")
    d.add("sensor", "dw_op", "stopped", key="operational_state", dc="enum", options=["stopped", "running", "paused", "error"])
    for k in ("start", "pause", "resume", "stop"):
        d.add("button", f"dw_{k}", "unknown", key=k)
    mode = d.add("select", "dw_mode", "Normal", key="mode", uid="node1-1-MatterDishwasherMode-89-1", options=["Normal", "Heavy", "Light"])
    d.add("sensor", "dw_end", "unknown", key="estimated_end_time", dc="timestamp")
    found = discover(hass, d.id)
    assert found.device_class == "dishwasher"
    r = roles(found)
    assert r["selected_program"] == mode
    assert {"start", "pause", "resume", "stop", "finish_time"} <= set(r)
    await _create(hass, d.id)
    s = hass.states.get("appliance.dishwasher")
    assert s.state == "idle"
    assert s.attributes["program_list"] == ["Normal", "Heavy", "Light"]

    sel = async_mock_service(hass, "select", "select_option")
    press = async_mock_service(hass, "button", "press")
    await hass.services.async_call(DOMAIN, "start", {"entity_id": "appliance.dishwasher", "program": "Heavy"}, blocking=True)
    assert sel[-1].data == {"entity_id": mode, "option": "Heavy"}
    assert press[-1].data == {"entity_id": "button.dw_start"}


async def test_unknown_brand_by_device_class_and_keywords(hass: HomeAssistant) -> None:
    """An integration we have never heard of, with English names and proper device classes."""
    d = Device(hass, "acme_cloud", "Kitchen Dishwasher")
    d.add("sensor", "kitchen_dishwasher_machine_state", "Washing")
    d.add("binary_sensor", "kitchen_dishwasher_lid", "on", dc="door")
    d.add("sensor", "kitchen_dishwasher_ready_at", "2026-12-18T15:00:00+00:00", dc="timestamp")
    d.add("sensor", "kitchen_dishwasher_time_left", "20", {"unit_of_measurement": "min"}, dc="duration")
    d.add("button", "kitchen_dishwasher_start", "unknown")
    d.add("button", "kitchen_dishwasher_cancel", "unknown")
    d.add("binary_sensor", "kitchen_dishwasher_filter", "off", dc="problem")
    found = discover(hass, d.id)
    assert found.device_class == "dishwasher"
    assert roles(found) == {
        "operation_state": "sensor.kitchen_dishwasher_machine_state",
        "door": "binary_sensor.kitchen_dishwasher_lid",
        "finish_time": "sensor.kitchen_dishwasher_ready_at",
        "remaining_time": "sensor.kitchen_dishwasher_time_left",
        "start": "button.kitchen_dishwasher_start",
        "stop": "button.kitchen_dishwasher_cancel",
    }
    assert found.alerts == ["binary_sensor.kitchen_dishwasher_filter"]
    await _create(hass, d.id)
    s = hass.states.get("appliance.kitchen_dishwasher")
    assert s.state == "running"
    assert s.attributes["door"] == "open"


async def test_manual_without_source_device(hass: HomeAssistant) -> None:
    """A smart plug and an input_select, picked by hand: no device at all."""
    hass.states.async_set("input_select.wasmachine_status", "Spoelen")
    hass.states.async_set("switch.wasmachine_stekker", "on")
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {"name": "Oude wasmachine", "device_class": "washer", "auto_discover": True,
         "status": {"operation_state": "input_select.wasmachine_status", "power": "switch.wasmachine_stekker"},
         "program": {}, "progress": {}, "temperature": {}, "extras": {}},
    )
    await hass.async_block_till_done()
    s = hass.states.get("appliance.oude_wasmachine")
    assert s is not None and s.attributes["device_class"] == "washer"
    assert s.state == "running"  # Dutch words are understood too
    ent = er.async_get(hass).async_get("appliance.oude_wasmachine")
    device = dr.async_get(hass).async_get(ent.device_id)
    assert device.name == "Oude wasmachine"
    assert Role.POWER in (Role(k) for k in s.attributes["entities"])


@pytest.mark.parametrize(
    ("texts", "expected"),
    [
        (["Wasmachine", "laundry_care_washer_program_cotton"], "washer"),
        (["Droger", "laundry_care_dryer_program_cotton"], "dryer"),
        (["Was-droog", "laundry_care_washer_dryer_program_mix"], "washer_dryer"),
        (["Vaatwasser", "dishcare_dishwasher_program_eco_50"], "dishwasher"),
        (["Oven", "cooking_oven_program_heating_mode_hot_air"], "oven"),
        (["Koffie", "consumer_products_coffee_maker_program_beverage_espresso"], "coffee_maker"),
        (["F4WV (DEVICE_WASHER)"], "washer"),
        (["Tumble dryer"], "dryer"),
        (["Magnetron", "cooking_oven_program_microwave_600_watt"], "oven"),  # name has no type word; keys say oven
        (["Microwave"], "microwave"),
        (["MC 32 (DEVICE_MICROWAVE_OVEN)"], "oven"),
        (["Unknown thing"], None),
    ],
)
def test_guess_device_class(texts, expected) -> None:
    from custom_components.appliance.discovery import guess_device_class

    assert guess_device_class(texts) == expected


async def test_combi_oven_stays_oven_but_microwave_is_microwave(hass: HomeAssistant) -> None:
    """The device's own model/name decides before entity keys do."""
    oven = Device(hass, "miele", "Keukenoven", model="Oven microwave")
    oven.add("sensor", "ko_status", "off", key="status")
    assert discover(hass, oven.id).device_class == "oven"
    mw = Device(hass, "miele", "M 7240", model="Microwave")
    mw.add("sensor", "mw_status", "off", key="status")
    assert discover(hass, mw.id).device_class == "microwave"
