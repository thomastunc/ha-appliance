# Appliance for Home Assistant

[![Open your Home Assistant instance and open this repository in HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=thomastunc&repository=ha-appliance&category=integration)

[![Validate](https://github.com/thomastunc/ha-appliance/actions/workflows/validate.yml/badge.svg)](https://github.com/thomastunc/ha-appliance/actions/workflows/validate.yml)
[![HACS Custom](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](https://hacs.xyz)
[![GitHub release](https://img.shields.io/github/v/release/thomastunc/ha-appliance)](https://github.com/thomastunc/ha-appliance/releases)

Home Assistant has entities for lights, climate and covers, but not for an oven, dishwasher or washing machine. Those arrive as a pile of loose sensors, selects and buttons. **Appliance** turns them into one `appliance.*` entity, with tile card features and its own dialog, so a dishwasher behaves on your dashboard the way a light does.

<p>
  <img src="docs/tiles.png" alt="Tile cards for a dishwasher and an oven" width="560"><br>
  <img src="docs/dialog_dw_running.png" alt="Dishwasher dialog" width="300">
  <img src="docs/dialog_oven_dark.png" alt="Oven dialog, dark theme" width="300">
  <img src="docs/program_picker.png" alt="Program picker, grouped" width="300">
  <img src="docs/phone_sheet.png" alt="Dishwasher on a phone" width="300">
</p>

## Install

1. Click the button above. Or in HACS go to ⋮ → *Custom repositories*, add `https://github.com/thomastunc/ha-appliance` as *Integration*.
2. Download **Appliance** and restart Home Assistant.
3. Go to *Settings → Devices & services → Add integration → Appliance*, or use [this link](https://my.home-assistant.io/redirect/config_flow_start/?domain=appliance).
4. Pick your appliance's device. Its entities are matched for you; check them and finish.

The appliance entity is attached to the device you picked, so it shows up on that device's page and in its area. You don't need a dashboard resource either, because the integration loads its own frontend.

## Supported appliance types

| Type | `device_class` | Icon | Notes |
|---|---|---|---|
| Oven | `oven` | `mdi:stove` | Combi ovens with microwave programs stay an oven |
| Microwave | `microwave` | `mdi:microwave` |  |
| Dishwasher | `dishwasher` | `mdi:dishwasher` |  |
| Washing machine | `washer` | `mdi:washing-machine` |  |
| Dryer | `dryer` | `mdi:tumble-dryer` |  |
| Washer-dryer | `washer_dryer` | `mdi:washing-machine` |  |
| Coffee machine | `coffee_maker` | `mdi:coffee-maker` | Drinks are the programs |
| Cooker hood | `hood` | `mdi:fan` | Status only; fan speed belongs in `fan` |
| Cooktop | `cooktop` | `mdi:induction` | Status only |
| Other | `other` | `mdi:power-plug` | Anything with a status and start/stop |

The type is guessed from the device's model and name, then from its entities, and you can change it when you add the appliance or later in its options. An appliance that is off keeps its normal icon; a fault or something you need to do shows a warning variant.

**Colour:** every appliance uses your theme's primary colour for the tile icon while a program runs and for the dialog. Pick another colour per tile in the tile editor (or `color:` in YAML), or change the default for all appliances in your theme with `appliance-color: "#ff9800"`.

## Supported brands

Every integration works: if a role isn't matched automatically, you pick the entity yourself. These integrations have a profile, written against their source code, so everything below is matched without help:

| Integration | Status | Program | Start / pause / stop | Time left | Temperature | Delayed start | Door, remote start, alerts |
|---|---|---|---|---|---|---|---|
| **Home Connect** (Bosch, Siemens, Neff, Gaggenau) | ✓ | choose & start | ✓ / ✓ / ✓ | finish time, progress | set (oven) | ✓ | ✓ / ✓ / ✓ |
| **Miele** | ✓ | shown | ✓ / ✓ / ✓ | ✓ | shown | – | ✓ / ✓ / ✓ |
| **SmartThings** (Samsung) | ✓ | shown | ✓ / ✓ / ✓ | ✓ | oven setpoint | – | ✓ / ✓ / – |
| **LG ThinQ** | ✓ | shown | ✓ / – / ✓, on/off | ✓ | set (oven) | ✓ (hours) | ✓ / ✓ / ✓ |
| **Whirlpool** | ✓ | shown (oven) | – | ✓ | shown (oven) | – | – |
| **Matter** (1.3+ appliances) | ✓ | choose | ✓ / ✓ / ✓ | ✓ | set | – | ✓ / – / – |

What's possible is decided by the integration underneath: if it can't pause, neither can the appliance.

**Other integrations and hand-made setups** (a smart plug and an `input_select`, say) are matched on device class (a door sensor is the door, a *problem* sensor is an alert, a *finish* timestamp is the finish time) and on keywords. States are understood in English, Dutch and German ("Washing", "Spoelen", "Fertig"…).

## What you get

**One entity** with a normalised state:
`off` · `idle` · `ready` · `delayed_start` · `running` · `paused` · `action_required` · `finished` · `aborting` · `error`

**Attributes:** program, program list, finish time, remaining time, elapsed time, progress, door, current and target temperature, remote start allowed, delayed start, program options, alerts (salt low, clean the filter) and notices (preheating done, timer elapsed), and the linked entities.

**Services:**

| Service | Data |
|---|---|
| `appliance.start` | optional `program`, optional `delay` |
| `appliance.pause` / `resume` / `stop` | – |
| `appliance.select_program` | `program` |
| `appliance.set_temperature` | `temperature` |
| `appliance.set_delayed_start` | `delay` |
| `appliance.turn_on` / `turn_off` | – |

**Supported features** follow from what's linked, so the UI only shows what works.

**Tile features:**

| Feature | Shows |
|---|---|
| `custom:appliance-progress` | progress bar, time left, finish time (only while running) |
| `custom:appliance-program` | program dropdown (hidden while off or running) |
| `custom:appliance-controls` | start, pause, resume, stop, on (only what can be done now) |
| `custom:appliance-temperature` | target temperature, in steps of 5 (hidden while off) |

The tile icon lights up while a program runs, in your theme's primary colour or the card's `color:`, and turns grey when it's done. A thin line along the bottom of the tile shows how far the program is, and the text under the name says when it's ready: *Ready 15:11 · 21%*. Both are left out when the tile has the progress feature, and the text also when you set the tile's own `state_content`.

**Dialog:** tapping an appliance anywhere in Home Assistant opens its own dialog. On a phone it is a sheet from the bottom, like Home Assistant's own: swipe it down, tap outside it or use the back gesture to close it. What you tap shows its result straight away while the appliance catches up, and goes back with a message if the appliance refuses. Only what can be done right now is shown. The program is one row that shows what is selected or running; tap it for a list with your recent programs on top, grouped into heating, microwave, grill, steam and special when there are many. It has a progress ring (with the oven temperature for ovens), programs, temperature, delayed start, program options and alerts. The cog opens Home Assistant's normal settings.

## Dashboard

```yaml
type: tile
entity: appliance.dishwasher
features:
  - type: custom:appliance-progress
  - type: custom:appliance-program
  - type: custom:appliance-controls
```

```yaml
type: tile
entity: appliance.oven
color: orange  # optional, any tile colour
features:
  - type: custom:appliance-progress
  - type: custom:appliance-temperature
  - type: custom:appliance-controls
```

Open the dialog from any other card:

```yaml
tap_action:
  action: fire-dom-event
  appliance_dialog: appliance.oven
```

## Automations

```yaml
triggers:
  - trigger: state
    entity_id: appliance.dishwasher
    to: finished
actions:
  - action: notify.mobile_app_phone
    data:
      message: The dishwasher is done
```

```yaml
action: appliance.start
target:
  entity_id: appliance.dishwasher
data:
  program: dishcare_dishwasher_program_eco_50
  delay: "03:00:00"
```

## Notes

- **Home Connect** creates some entities only after a program is selected, such as the oven setpoint. With *Keep matching new entities automatically* on, they are picked up when they appear. Starting remotely needs **remote start** enabled on the appliance; the dialog tells you when it isn't. Alerts and notices like *Salt nearly empty* or *Preheating finished* are disabled by default in Home Connect, so enable them on the device page; Appliance picks them up by itself.
- Appliance is set up as a helper, because it adds its own entity type. You can find it under both *Integrations* and *Helpers*.
- `appliance` is not a core domain, so Assist, Google Assistant and Alexa don't know it.
- Durations (such as an oven's cooking time) are shown in minutes or h:mm and step per 5 minutes; tap the value to type it.
- The integration icon needs Home Assistant 2026.3 or newer.
- After an update, the browser loads the new frontend by itself: its URL carries a hash of the file.
- If Home Assistant ever adds an `appliance` domain of its own, remove this integration.

## Development

```bash
pip install -r requirements_test.txt
pytest
```

Tests use fake entities shaped like each integration creates them. To add a brand, add a profile to `custom_components/appliance/discovery.py` and a test to `tests/test_brands.py`.

## License

MIT
