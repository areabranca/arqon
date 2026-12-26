# RFC 0032 · Typed service networks

Pipes, ducts and boxes can declare the system they belong to. Pipes can also run vertically, fall along their length and connect to other elements. Every addition is optional. A pipe or duct without these fields compiles to the same model as before.

Open **Networks.arq** in Studio, or [examples/networks.arq](../examples/networks.arq). Its routes, diameters and falls are illustrative.

## Systems

| System | Carried by | Discipline | IFC4 system |
| --- | --- | --- | --- |
| `cold_water` | pipe | Plumbing | DOMESTICCOLDWATER |
| `hot_water`, `hot_water_return` | pipe | Plumbing | DOMESTICHOTWATER |
| `black_water` | pipe | Plumbing | SEWAGE |
| `grey_water` | pipe | Plumbing | WASTEWATER |
| `rain_water` | pipe | Plumbing | RAINWATER |
| `gas` | pipe | Gas | GAS |
| `electric` | pipe as conduit, duct as trunking | Electrical | ELECTRICAL |
| `knx` | pipe as conduit, duct as trunking | Electrical | CONTROL |
| `refrigerant` | pipe | HVAC | REFRIGERATION |
| `condensate` | pipe | HVAC | DRAINAGE |
| `supply_air`, `return_air` | duct | HVAC | VENTILATION |
| `exhaust_air` | duct | HVAC | EXHAUST |

[RFC 0034](0034-building-systems.md) adds systems for data, sound, alarms, solar energy, heating and flues.

Black water comes from toilets. Grey water comes from basins, showers and similar fixtures. Use `material` and `insulation` for variations of the same system, such as copper or PPR hot water.

## Syntax

```arq
// @arqon 1
building Drainage {
  material PVC { color "#C8C8C2" }
  floor Ground {
    height 2.8 m
    room Bath { at (0 m, 0 m) size (3 m, 3 m) }
    box Chamber { type chamber system black_water at (1.2 m, -2 m) size (600 mm, 600 mm) height 1 m elevation -1 m }
    pipe Drain { system black_water material PVC at (1.5 m, -1.4 m) along y length 1.6 m diameter 110 mm elevation -700 mm fall 32 mm south start Chamber end Stack }
    pipe Stack { system black_water material PVC at (1.5 m, 200 mm) vertical length 3450 mm diameter 110 mm elevation -650 mm }
  }
}
```

Fields have a fixed order. For a pipe: `system`, `material`, `at`, then `along x`, `along y` or `vertical`, `length`, `diameter`, `insulation`, `elevation`, `fall`, `start`, `end`. For a box: `type`, `system`, `at`, `size`, `height`, `elevation`. A duct accepts `system` before `at`.

- **Position.** `at` is the south-west corner of the bare pipe. `elevation` is its lowest underside, relative to the floor. Insulation is added around it.
- **Fall.** `fall 32 mm south` is the total drop over the length, towards the named direction. It must follow the run. Studio shows the slope as a percentage. The compiled `height` includes the fall and `diameter` keeps the pipe size.
- **Boxes.** Types are `chamber`, `junction`, `panel`, `meter` and `equipment`. A box needs a system. Equipment can list several, such as `system [cold_water, hot_water, gas]`. Model a machine room as a normal `room` with equipment inside.
- **Below the floor.** An element with a system can go into the slab on an upper floor, or down to 10 m below the first floor. Use a negative elevation. On the last floor it can rise up to 5 m above the ceiling. Ducts and untyped elements stay above the finished floor.

## Connections

`start` is the west, south or lower end of the pipe. `end` is the opposite end. Each names a pipe, a box or a [point](0033-points.md) on the same floor. To continue a riser, name the element on the floor directly below, for example `start Ground.Stack`.

The compiler checks that the centre of the pipe end lies in or on the outer box of the target, and that both elements share a system. Grey water may join black water. Moving one side without the other fails with `N004`. A proposal can move several connected elements in one request.

A connection does not check flow direction, sizes, fittings or whether a network is complete.

| Code | Meaning |
| --- | --- |
| N001 | Unknown, repeated or missing system, or a system the element cannot carry |
| N002 | Fall is zero, longer than the run or against its direction |
| N003 | Connection target is missing, is not a pipe, box or point, or is on another floor |
| N004 | Pipe end does not reach its target |
| N005 | Connected elements carry different systems, or one has none |
| N006 | Unknown box type |

## Schedule, clashes and IFC

`serviceSchedule(model)` groups typed elements by floor, system, type, material, size and insulation. It returns counts and axis lengths. Studio shows it under **Networks** and exports CSV. The MCP `read_project` result includes it as `services`. Fittings, waste and prices are excluded, and the material takeoff is unchanged.

Clash checks still compare services with beams, columns and decks on one storey. They now follow slopes, risers and insulation. They do not compare services with each other, with walls or with slabs.

IFC4 export uses native classes for conduits, trunking, chambers, junctions, panels and meters. Equipment is a generic distribution flow element. Each system becomes an `IfcDistributionSystem`, and each declared connection becomes a pair of connected ports.

Points without a declared pipe get estimated tubes and cables. See [RFC 0036](0036-installation.md).

## Outside this release

Minimum falls, separation between networks, insulation thickness, ventilation of drains and code compliance are not checked. The responsible engineer sizes and approves each network.
