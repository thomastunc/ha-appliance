"""Config flow: pick a device, check the suggested entities, done."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlow,
)
from homeassistant.core import callback
from homeassistant.data_entry_flow import section
from homeassistant.helpers import device_registry as dr, selector

from .const import (
    CONF_ALERTS,
    CONF_AUTO_DISCOVER,
    CONF_DEVICE_CLASS,
    CONF_NAME,
    CONF_PROGRAM_OPTIONS,
    CONF_SOURCE_DEVICE,
    DOMAIN,
    ROLE_DOMAINS,
    ApplianceDeviceClass,
    Role,
)
from .discovery import discover

SECTIONS: dict[str, tuple[Role, ...]] = {
    "status": (
        Role.OPERATION_STATE,
        Role.POWER,
        Role.DOOR,
        Role.REMOTE_START,
    ),
    "program": (
        Role.SELECTED_PROGRAM,
        Role.ACTIVE_PROGRAM,
        Role.START,
        Role.PAUSE,
        Role.RESUME,
        Role.STOP,
        Role.DELAYED_START,
    ),
    "progress": (
        Role.FINISH_TIME,
        Role.REMAINING_TIME,
        Role.ELAPSED_TIME,
        Role.PROGRESS,
    ),
    "temperature": (Role.TARGET_TEMPERATURE, Role.CURRENT_TEMPERATURE),
    "extras": (),
}

DEVICE_CLASS_SELECTOR = selector.SelectSelector(
    selector.SelectSelectorConfig(
        options=[c.value for c in ApplianceDeviceClass],
        translation_key="device_class",
        mode=selector.SelectSelectorMode.DROPDOWN,
    )
)


def _entity(role: Role) -> selector.EntitySelector:
    return selector.EntitySelector(selector.EntitySelectorConfig(domain=ROLE_DOMAINS[role]))


def _entities_schema(include_meta: bool) -> vol.Schema:
    fields: dict[Any, Any] = {}
    if include_meta:
        fields[vol.Required(CONF_NAME)] = selector.TextSelector()
    fields[vol.Required(CONF_DEVICE_CLASS)] = DEVICE_CLASS_SELECTOR
    fields[vol.Required(CONF_AUTO_DISCOVER, default=True)] = selector.BooleanSelector()
    for name, roles in SECTIONS.items():
        inner: dict[Any, Any] = {vol.Optional(str(role)): _entity(role) for role in roles}
        if name == "extras":
            inner[vol.Optional(CONF_PROGRAM_OPTIONS)] = selector.EntitySelector(
                selector.EntitySelectorConfig(
                    domain=["switch", "number", "select"], multiple=True
                )
            )
            inner[vol.Optional(CONF_ALERTS)] = selector.EntitySelector(
                selector.EntitySelectorConfig(domain=["sensor", "binary_sensor"], multiple=True)
            )
        fields[vol.Required(name)] = section(
            vol.Schema(inner), {"collapsed": name in ("progress", "temperature", "extras")}
        )
    return vol.Schema(fields)


def _flatten(user_input: dict[str, Any]) -> dict[str, Any]:
    flat: dict[str, Any] = {}
    for key, value in user_input.items():
        if key in SECTIONS and isinstance(value, dict):
            flat.update({k: v for k, v in value.items() if v})
        else:
            flat[key] = value
    return flat


def _nest(values: dict[str, Any]) -> dict[str, Any]:
    nested: dict[str, Any] = {
        k: values[k] for k in (CONF_NAME, CONF_DEVICE_CLASS, CONF_AUTO_DISCOVER) if k in values
    }
    for name, roles in SECTIONS.items():
        keys = [str(r) for r in roles]
        if name == "extras":
            keys += [CONF_PROGRAM_OPTIONS, CONF_ALERTS]
        nested[name] = {k: values[k] for k in keys if values.get(k)}
    return nested


class ApplianceConfigFlow(ConfigFlow, domain=DOMAIN):
    """Create an appliance from the entities of an existing device."""

    VERSION = 1

    def __init__(self) -> None:
        """Initialise."""
        self._device_id: str | None = None

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        """Return the options flow."""
        return ApplianceOptionsFlow()

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Choose the device the appliance is built from (optional)."""
        if user_input is not None:
            self._device_id = user_input.get(CONF_SOURCE_DEVICE) or None
            if self._device_id:
                await self.async_set_unique_id(self._device_id)
                self._abort_if_unique_id_configured()
            return await self.async_step_entities()

        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema(
                {vol.Optional(CONF_SOURCE_DEVICE): selector.DeviceSelector()}
            ),
        )

    async def async_step_entities(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Check or change the suggested entities."""
        if user_input is not None:
            flat = _flatten(user_input)
            name = flat.pop(CONF_NAME)
            return self.async_create_entry(
                title=name,
                data={CONF_SOURCE_DEVICE: self._device_id},
                options=flat,
            )

        found = discover(self.hass, self._device_id)
        suggested: dict[str, Any] = {str(role): eid for role, eid in found.roles.items()}
        suggested[CONF_PROGRAM_OPTIONS] = found.program_options
        suggested[CONF_ALERTS] = found.alerts
        suggested[CONF_DEVICE_CLASS] = found.device_class or ApplianceDeviceClass.OTHER
        name = ""
        if self._device_id and (device := dr.async_get(self.hass).async_get(self._device_id)):
            name = device.name_by_user or device.name or ""
        suggested[CONF_NAME] = name

        return self.async_show_form(
            step_id="entities",
            data_schema=self.add_suggested_values_to_schema(
                _entities_schema(include_meta=True), _nest(suggested)
            ),
            description_placeholders={"found": str(len(found.roles))},
        )


class ApplianceOptionsFlow(OptionsFlow):
    """Change which entities make up the appliance."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Show the same form as during setup."""
        if user_input is not None:
            return self.async_create_entry(data=_flatten(user_input))

        return self.async_show_form(
            step_id="init",
            data_schema=self.add_suggested_values_to_schema(
                _entities_schema(include_meta=False), _nest(dict(self.config_entry.options))
            ),
        )
