"""Constants for the Appliance integration."""

from __future__ import annotations

from enum import IntFlag, StrEnum
from typing import Final

DOMAIN: Final = "appliance"
VERSION: Final = "0.1.0"

FRONTEND_URL: Final = "/appliance_static/appliance.js"

CONF_NAME: Final = "name"
CONF_DEVICE_CLASS: Final = "device_class"
CONF_SOURCE_DEVICE: Final = "source_device"
CONF_AUTO_DISCOVER: Final = "auto_discover"
CONF_PROGRAM_OPTIONS: Final = "program_options"
CONF_ALERTS: Final = "alerts"


class ApplianceDeviceClass(StrEnum):
    """Kinds of appliance."""

    OVEN = "oven"
    MICROWAVE = "microwave"
    DISHWASHER = "dishwasher"
    WASHER = "washer"
    DRYER = "dryer"
    WASHER_DRYER = "washer_dryer"
    COFFEE_MAKER = "coffee_maker"
    HOOD = "hood"
    COOKTOP = "cooktop"
    OTHER = "other"


class ApplianceState(StrEnum):
    """Normalised states of an appliance."""

    OFF = "off"
    IDLE = "idle"
    READY = "ready"
    DELAYED_START = "delayed_start"
    RUNNING = "running"
    PAUSED = "paused"
    ACTION_REQUIRED = "action_required"
    FINISHED = "finished"
    ABORTING = "aborting"
    ERROR = "error"


ACTIVE_STATES: Final = {
    ApplianceState.DELAYED_START,
    ApplianceState.RUNNING,
    ApplianceState.PAUSED,
    ApplianceState.ACTION_REQUIRED,
    ApplianceState.ABORTING,
}


class ApplianceEntityFeature(IntFlag):
    """Supported features, derived from which entities are mapped."""

    START = 1
    PAUSE = 2
    RESUME = 4
    STOP = 8
    SELECT_PROGRAM = 16
    PROGRESS = 32
    TARGET_TEMPERATURE = 64
    CURRENT_TEMPERATURE = 128
    DELAYED_START = 256
    TURN_ON_OFF = 512


class Role(StrEnum):
    """What an underlying entity does for the appliance."""

    OPERATION_STATE = "operation_state"
    POWER = "power"
    SELECTED_PROGRAM = "selected_program"
    ACTIVE_PROGRAM = "active_program"
    START = "start"
    PAUSE = "pause"
    RESUME = "resume"
    STOP = "stop"
    FINISH_TIME = "finish_time"
    REMAINING_TIME = "remaining_time"
    ELAPSED_TIME = "elapsed_time"
    PROGRESS = "progress"
    DOOR = "door"
    TARGET_TEMPERATURE = "target_temperature"
    CURRENT_TEMPERATURE = "current_temperature"
    REMOTE_START = "remote_start"
    DELAYED_START = "delayed_start"


# Which entity domains may fill a role (used by the config flow selectors).
ROLE_DOMAINS: Final[dict[Role, list[str]]] = {
    Role.OPERATION_STATE: ["sensor", "select", "input_select"],
    Role.POWER: ["switch", "input_boolean", "select"],
    Role.SELECTED_PROGRAM: ["select", "input_select"],
    Role.ACTIVE_PROGRAM: ["select", "sensor"],
    Role.START: ["button", "script", "select"],
    Role.PAUSE: ["button", "script", "select"],
    Role.RESUME: ["button", "script", "select"],
    Role.STOP: ["button", "script", "select"],
    Role.FINISH_TIME: ["sensor"],
    Role.REMAINING_TIME: ["sensor"],
    Role.ELAPSED_TIME: ["sensor"],
    Role.PROGRESS: ["sensor"],
    Role.DOOR: ["sensor", "binary_sensor"],
    Role.TARGET_TEMPERATURE: ["number", "input_number", "sensor"],
    Role.CURRENT_TEMPERATURE: ["sensor"],
    Role.REMOTE_START: ["binary_sensor"],
    Role.DELAYED_START: ["number", "input_number"],
}

# When a control role is filled by a select (SmartThings, LG ThinQ), the
# option to pick for each action, in order of preference.
CONTROL_OPTIONS: Final[dict[Role, tuple[str, ...]]] = {
    Role.START: ("start", "run", "resume", "on"),
    Role.RESUME: ("resume", "run", "start"),
    Role.PAUSE: ("pause",),
    Role.STOP: ("stop", "cancel"),
    Role.POWER: ("power_on", "power_off", "on", "off"),
}
POWER_ON_OPTIONS: Final = ("power_on", "on", "wake_up")
POWER_OFF_OPTIONS: Final = ("power_off", "off")

ATTR_PROGRAM: Final = "program"
ATTR_PROGRAM_LIST: Final = "program_list"
ATTR_ACTIVE_PROGRAM: Final = "active_program"
ATTR_FINISH_TIME: Final = "finish_time"
ATTR_REMAINING_TIME: Final = "remaining_time"
ATTR_ELAPSED_TIME: Final = "elapsed_time"
ATTR_PROGRESS: Final = "progress"
ATTR_DOOR: Final = "door"
ATTR_TARGET_TEMPERATURE: Final = "target_temperature"
ATTR_CURRENT_TEMPERATURE: Final = "current_temperature"
ATTR_MIN_TEMP: Final = "min_temp"
ATTR_MAX_TEMP: Final = "max_temp"
ATTR_TEMP_STEP: Final = "target_temp_step"
ATTR_TEMP_UNIT: Final = "temperature_unit"
ATTR_REMOTE_START: Final = "remote_start_allowed"
ATTR_DELAYED_START: Final = "delayed_start"
ATTR_DELAYED_START_MAX: Final = "delayed_start_max"
ATTR_DELAYED_START_STEP: Final = "delayed_start_step"
ATTR_RAW_STATE: Final = "raw_state"
ATTR_ENTITIES: Final = "entities"
ATTR_PROGRAM_OPTIONS: Final = "program_options"
ATTR_ALERTS: Final = "alerts"
ATTR_ACTIVE_ALERTS: Final = "active_alerts"
ATTR_NOTICES: Final = "notices"
ATTR_ACTIVE_NOTICES: Final = "active_notices"
