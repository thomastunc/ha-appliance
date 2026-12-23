"""Appliance: one entity per household appliance, with its own tile features and dialog."""

from __future__ import annotations

import hashlib
import logging
from pathlib import Path

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import (
    config_validation as cv,
    device_registry as dr,
    entity_registry as er,
)
from homeassistant.helpers.entity_component import EntityComponent
from homeassistant.helpers.typing import ConfigType
from homeassistant.util.hass_dict import HassKey

from .const import DOMAIN, FRONTEND_URL, VERSION, ApplianceEntityFeature as F
from .entity import ApplianceEntity

_LOGGER = logging.getLogger(__name__)

DATA_COMPONENT: HassKey[EntityComponent[ApplianceEntity]] = HassKey(DOMAIN)

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

PROGRAM = vol.Optional("program")
DELAY = vol.Optional("delay")


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Set up the appliance entity component, its services and frontend."""
    component = hass.data[DATA_COMPONENT] = EntityComponent[ApplianceEntity](
        _LOGGER, DOMAIN, hass
    )
    await component.async_setup(config)

    component.async_register_entity_service(
        "start",
        {PROGRAM: cv.string, DELAY: cv.time_period},
        "async_start",
        [F.START],
    )
    component.async_register_entity_service("pause", None, "async_pause", [F.PAUSE])
    component.async_register_entity_service("resume", None, "async_resume", [F.RESUME])
    component.async_register_entity_service("stop", None, "async_stop", [F.STOP])
    component.async_register_entity_service(
        "select_program",
        {vol.Required("program"): cv.string},
        "async_select_program",
        [F.SELECT_PROGRAM],
    )
    component.async_register_entity_service(
        "set_temperature",
        {vol.Required("temperature"): vol.Coerce(float)},
        "async_set_temperature",
        [F.TARGET_TEMPERATURE],
    )
    component.async_register_entity_service(
        "set_delayed_start",
        {vol.Required("delay"): cv.time_period},
        "async_set_delayed_start",
        [F.DELAYED_START],
    )
    component.async_register_entity_service("turn_on", None, "async_turn_on", [F.TURN_ON_OFF])
    component.async_register_entity_service("turn_off", None, "async_turn_off", [F.TURN_ON_OFF])

    await _async_register_frontend(hass)
    return True


async def _async_register_frontend(hass: HomeAssistant) -> None:
    """Serve the tile features and dialog, and load them on every dashboard."""
    if hass.http is None:  # e.g. in tests
        return
    from homeassistant.components.frontend import add_extra_js_url
    from homeassistant.components.http import StaticPathConfig

    path = Path(__file__).parent / "frontend" / "appliance.js"
    await hass.http.async_register_static_paths(
        [StaticPathConfig(FRONTEND_URL, str(path), cache_headers=False)]
    )
    # A hash of the file in the URL, so browsers load a new version right after an update.
    digest = await hass.async_add_executor_job(
        lambda: hashlib.sha256(path.read_bytes()).hexdigest()[:12]
    )
    add_extra_js_url(hass, f"{FRONTEND_URL}?v={VERSION}-{digest}")


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up one appliance."""
    entry.async_on_unload(entry.add_update_listener(_async_reload))
    if not await hass.data[DATA_COMPONENT].async_setup_entry(entry):
        return False
    _remove_empty_devices(hass, entry)
    return True


@callback
def _remove_empty_devices(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Remove the double that versions before 0.4.2 left next to the appliance's own device."""
    devices = dr.async_get(hass)
    entities = er.async_get(hass)
    for device in dr.async_entries_for_config_entry(devices, entry.entry_id):
        # Older Home Assistant versions share a device between config entries.
        if not hasattr(device, "config_entry_id") and device.config_entries != {entry.entry_id}:
            continue
        if not er.async_entries_for_device(entities, device.id, include_disabled_entities=True):
            devices.async_remove_device(device.id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload one appliance."""
    return await hass.data[DATA_COMPONENT].async_unload_entry(entry)


async def _async_reload(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)
