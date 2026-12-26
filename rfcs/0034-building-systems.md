# RFC 0034 · Alarms, data, sound, solar and heating

This release adds systems and [point](0033-points.md) types for alarms, data, sound, solar energy, hot water, heating and air conditioning. The syntax does not change. Existing files compile to the same model as before.

Open **Systems.arq** in Studio, or [examples/systems.arq](../examples/systems.arq). Its positions, sizes and routes are illustrative.

## Systems

| System | Carried by | Discipline | IFC4 system |
| --- | --- | --- | --- |
| `ethernet` | conduit or trunking | Communications | DATA |
| `fibre` | conduit or trunking | Communications | COMMUNICATION |
| `audio` | conduit or trunking | Communications | ELECTROACOUSTIC |
| `intrusion_alarm` | conduit or trunking | Security | SECURITY |
| `fire_alarm` | conduit or trunking | Security | FIREPROTECTION |
| `flood_alarm` | conduit or trunking | Security | SIGNAL |
| `solar_electric` | conduit or trunking | Electrical | POWERGENERATION |
| `solar_heating` | pipe | HVAC | HEATING |
| `heating_flow`, `heating_return` | pipe | HVAC | HEATING |
| `flue` | pipe | HVAC | EXHAUST |

A conduit is a `pipe` and trunking is a `duct`. One `refrigerant` or `solar_heating` pipe can stand for a pair of lines.

## Point types

| Type | Usual systems | Default size, mm | IFC4 class |
| --- | --- | --- | --- |
| `data_socket` | ethernet | 80 × 80 × 80 | IfcOutlet |
| `fibre_socket` | fibre | 80 × 80 × 80 | IfcOutlet |
| `access_point` | ethernet | 200 × 200 × 50 | IfcCommunicationsAppliance |
| `camera` | ethernet | 120 × 120 × 120 | IfcAudioVisualAppliance |
| `speaker` | audio | 200 × 200 × 100 | IfcAudioVisualAppliance |
| `motion_detector` | intrusion_alarm | 80 × 80 × 120 | IfcSensor |
| `opening_contact` | intrusion_alarm | 80 × 30 × 30 | IfcSensor |
| `keypad` | intrusion_alarm | 120 × 120 × 150 | IfcSwitchingDevice |
| `siren` | intrusion_alarm | 200 × 200 × 200 | IfcAlarm |
| `smoke_detector`, `heat_detector` | fire_alarm | 120 × 120 × 60 | IfcSensor |
| `call_point` | fire_alarm | 100 × 100 × 100 | IfcAlarm |
| `flood_detector` | flood_alarm | 80 × 80 × 40 | IfcSensor |
| `shutoff_valve` | cold_water | 100 × 100 × 100 | IfcValve |
| `solar_panel` | solar_electric | 1134 × 1762 × 40 | IfcSolarDevice |
| `solar_collector` | solar_heating | 1200 × 2000 × 100 | IfcSolarDevice |
| `inverter` | solar_electric, electric | 400 × 200 × 500 | IfcTransformer |
| `water_heater` | cold_water, hot_water, gas, flue | 350 × 250 × 650 | IfcBoiler |
| `hot_water_tank` | cold_water, hot_water | 600 × 600 × 1600 | IfcTank |
| `heat_pump` | heating_flow, heating_return, electric | 1000 × 400 × 900 | IfcUnitaryEquipment |
| `boiler` | heating_flow, heating_return, gas, flue | 450 × 350 × 750 | IfcBoiler |
| `biomass_boiler` | heating_flow, heating_return, flue | 700 × 800 × 1400 | IfcBoiler |
| `stove` | flue | 500 × 500 × 1000 | IfcSpaceHeater |
| `radiator` | heating_flow, heating_return | 800 × 100 × 600 | IfcSpaceHeater |
| `ac_indoor` | refrigerant, condensate, electric | 800 × 200 × 300 | IfcUnitaryEquipment |
| `ac_outdoor` | refrigerant, electric | 800 × 300 × 600 | IfcUnitaryEquipment |
| `fan_coil` | heating_flow, heating_return, condensate, electric | 1000 × 600 × 250 | IfcUnitaryEquipment |
| `manifold` | heating_flow, heating_return | 600 × 120 × 500 | IfcPipeFitting |
| `thermostat` | electric | 80 × 80 × 80 | IfcUnitaryControlElement |

Underfloor loops start at a `manifold`. See [RFC 0035](0035-interiors.md).

Declare `system` when the equipment differs from the usual case:

- An electric radiator uses `system electric`.
- A heat pump for domestic hot water uses `system [cold_water, hot_water, electric]`.
- An electric water heater uses `system [cold_water, hot_water, electric]`.
- A tank with a solar coil uses `system [cold_water, hot_water, solar_heating]`.

Data and alarm points accept every cable system except `solar_electric`. Heating, solar and valve points accept every system except drainage, rain water, fibre and audio.

## Syntax

```arq
// @arqon 1
building Alarm {
  floor Ground {
    height 2.8 m
    room Plant { at (0 m, 0 m) size (3 m, 3 m) }
    box Central { type panel system [fire_alarm, flood_alarm] at (100 mm, 100 mm) size (100 mm, 400 mm) height 400 mm elevation 1.4 m }
    point Smoke { type smoke_detector at (1.4 m, 1.4 m) elevation 2.7 m circuit Fire from Central }
    point Valve { type shutoff_valve at (2 m, 2.8 m) elevation 300 mm }
    point Leak { type flood_detector at (2 m, 2.4 m) elevation 0 m circuit Flood from Central controls Valve }
    point Solar { type solar_panel at (500 mm, 500 mm) elevation 3.1 m circuit String from Inverter }
    point Inverter { type inverter at (2.4 m, 100 mm) elevation 1.3 m }
    roof flat thickness 200 mm
  }
}
```

- **Panels.** Use a `box` of type `panel` for a network rack, an alarm central or an amplifier. A circuit must start at a panel that carries a system of the point. A fire detector cannot start at a panel that only carries `electric`.
- **Solar strings.** Solar panels can name an `inverter` as the source of their circuit.
- **Controls.** Switches, KNX sensors and actuators, thermostats, keypads, detectors, contacts and call points can control other points. The targets are lights, sockets, actuators, irrigation, sirens, valves and heating or cooling equipment.
- **On the roof.** On the last floor, a pipe, box or point with a system can rise up to 5 m above the ceiling. Set `elevation` above the ceiling height plus the roof thickness. Ducts and structure stay below the ceiling.

The diagnostics N007, N008, N009 and C004 cover these rules.

## Schedule, plan and IFC

`pointSchedule(model)` includes the new types. It reports a missing circuit for data, alarm, solar and electric equipment, and a missing pipe for each water, gas, heating, refrigerant, condensate or flue connection. Thermostats need a target.

In Studio, **All services** in the status bar limits the plan and 3D view to one discipline. **Points** can filter its list and CSV in the same way. In plan, the line to each panel uses the colour of its system.

IFC4 export uses native classes for the new equipment. Racks, alarm centrals and amplifiers use IfcCommunicationsAppliance, IfcUnitaryControlElement and IfcAudioVisualAppliance. Each circuit takes the type of its system.

## Outside this release

- Solar panels and collectors are flat boxes. Tilt, orientation, shading and yield are not modelled.
- Heat loads, equipment power, refrigerant charge, pipe sizes and combustion air are not calculated.
- Detector coverage, alarm grades, data rates, sound levels and cable lengths are not checked.
- Flue clearances, gas safety and code compliance are not checked.

The responsible engineers design and approve each installation.
