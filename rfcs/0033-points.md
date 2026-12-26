# RFC 0033 · Electrical and plumbing points

A `point` marks where a network is used: a socket, a light, a KNX button, a toilet, a dishwasher or an irrigation outlet. Points can name their electric circuit and what they control. Pipes can start or end at a point. Existing files compile to the same model as before.

Open **Points.arq** in Studio, or [examples/points.arq](../examples/points.arq). Its positions, circuits and diameters are illustrative.

## Types

| Type | Usual systems | Default size, mm | IFC4 class |
| --- | --- | --- | --- |
| `socket` | electric | 80 × 80 × 80 | IfcOutlet |
| `switch` | electric | 80 × 80 × 80 | IfcSwitchingDevice |
| `light` | electric | 200 × 200 × 80 | IfcLightFixture |
| `sensor` | knx | 80 × 80 × 80 | IfcSensor |
| `actuator` | knx | 80 × 80 × 80 | IfcActuator |
| `toilet` | cold_water, black_water | 380 × 650 × 420 | IfcSanitaryTerminal |
| `basin` | cold_water, hot_water, grey_water | 600 × 450 × 850 | IfcSanitaryTerminal |
| `bidet` | cold_water, hot_water, grey_water | 360 × 550 × 400 | IfcSanitaryTerminal |
| `shower` | cold_water, hot_water, grey_water | 900 × 900 × 1200 | IfcSanitaryTerminal |
| `bath` | cold_water, hot_water, grey_water | 1700 × 700 × 700 | IfcSanitaryTerminal |
| `kitchen_sink` | cold_water, hot_water, grey_water | 800 × 600 × 900 | IfcSanitaryTerminal |
| `laundry_sink` | cold_water, hot_water, grey_water | 600 × 500 × 900 | IfcSanitaryTerminal |
| `washing_machine`, `dishwasher` | cold_water, grey_water | 600 × 600 × 850 | IfcElectricAppliance |
| `tap` | cold_water | 100 × 100 × 100 | IfcValve |
| `irrigation` | cold_water | 100 × 100 × 200 | IfcValve |
| `floor_drain` | grey_water | 150 × 150 × 100 | IfcWasteTerminal |

[RFC 0037](0037-quantities.md) adds kitchen appliances, dryers, vehicle chargers and urinals. [RFC 0034](0034-building-systems.md) adds data, sound, alarm, solar, hot water, heating and cooling types.

Default sizes are coordination boxes, not products. The shower box includes the space for its mixer.

Points introduce the `knx` system. Pipes carry it as conduit and ducts as trunking. IFC exports it as a `CONTROL` system.

## Syntax

```arq
// @arqon 1
building Wiring {
  floor Ground {
    height 2.8 m
    room Bath { at (0 m, 0 m) size (3 m, 3 m) }
    box Panel { type panel system [electric, knx] at (100 mm, 100 mm) size (120 mm, 400 mm) height 600 mm elevation 1.3 m }
    point Light { type light at (1.4 m, 1.4 m) elevation 2.7 m circuit Lights from Panel }
    point Switch { type switch at (2.8 m, 200 mm) elevation 1.1 m circuit Lights from Panel controls Light }
    point Toilet { type toilet at (1 m, 2.3 m) elevation 0 m }
    pipe ToiletDrain { system black_water at (1.1 m, 2.4 m) vertical length 400 mm diameter 110 mm elevation -350 mm end Toilet }
  }
}
```

Fields have a fixed order: `type`, `system`, `at`, `size` with `height`, `elevation`, `circuit`, `controls`. Only `type`, `at` and `elevation` are required.

- **System.** Replaces the usual systems, for example `system knx` on a switch or `system cold_water` on a basin without hot water. Electrical points accept `electric` and `knx`. The other types accept water and drainage systems.
- **Position.** `at` is the south-west corner and `elevation` the underside, relative to the floor. Give `size` to turn a fixture or use a real product size.
- **Circuit.** `circuit Lights from Panel` names the circuit and its panel. The panel is a `box` of type `panel` that carries `electric`. Electrical points, washing machines and dishwashers accept a circuit.
- **Controls.** Switches, sensors and actuators can control lights, sockets, actuators and irrigation points. Use a list for several, such as `controls [LightA, LightB]`.
- **Other floors.** Panels and controlled points can be on any floor and declared in any order. Write `Floor.Element` when it is another floor.
- **Pipes.** `start` and `end` accept a point on the same floor or the one directly below. The end must lie in or on its box and carry one of its systems.

| Code | Meaning |
| --- | --- |
| N007 | Unknown point type, or a system the type cannot use |
| N008 | The circuit does not start at a panel that carries its system, or the type has no circuit |
| N009 | The controlled element is missing, repeated or cannot be controlled |

## Schedule, plan and IFC

`pointSchedule(model)` lists each point with its room, circuit, commands and connected pipes, and groups circuits by panel. It also reports what is missing:

- a water or drainage system with no pipe at the point
- a socket, light, washing machine or dishwasher without a circuit
- a light that nothing controls
- a switch or sensor that controls nothing

These are reminders, not errors, so an early design still compiles. Studio shows the list under **Points** and exports CSV. The MCP `read_project` result includes it as `points`. `serviceSchedule` still covers only pipes, ducts and boxes.

In plan, Studio marks each point with a short code and draws its declared or estimated tube. With tubes hidden, a straight line joins the point to its panel. A dashed line shows what it controls. See [tubes and cables](0036-installation.md).

IFC4 export adds an `IfcDistributionCircuit` for each circuit. The controlled elements are written as a text property.

## Outside this release

Loads, protection, cable sections, KNX group addresses, flow rates, traps, ventilation, wet-zone distances and code compliance are not checked. The responsible engineer designs and approves each installation.
