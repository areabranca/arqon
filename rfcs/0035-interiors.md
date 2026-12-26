# RFC 0035 · Suspended ceilings and underfloor heating

A `ceiling` hangs a panel below the storey height of a room. An `underfloor` statement lays a heating loop below the finished floor of a room. Existing files compile to the same model as before.

Open **Interiors.arq** in Studio, or [examples/interiors.arq](../examples/interiors.arq). Its heights, spacing and rates are illustrative.

## Syntax

```arq
// @arqon 1
building Interior {
  material Board { color "#F4F2EC" price 28 EUR/m2 }
  material PEX { color "#D8D8D8" }
  floor Ground {
    height 2.8 m
    room Living { at (0 m, 0 m) size (5 m, 4 m) }
    room Bath { at east Living size (3 m, 4 m) }
    ceiling BathCeiling { room Bath height 2.4 m material Board }
    ceiling LivingEdge { room Living at (0 m, 3 m) size (5 m, 1 m) height 2.5 m thickness 30 mm }
    point Manifold { type manifold at (7 m, 3.7 m) elevation 300 mm }
    underfloor BathLoop { room Bath from Manifold material PEX diameter 16 mm spacing 100 mm elevation -60 mm }
    underfloor LivingWest { room Living at (0 m, 0 m) size (2.5 m, 4 m) from Manifold diameter 16 mm spacing 150 mm margin 200 mm elevation -60 mm }
  }
}
```

Both statements go with the members of a floor, after its walls, openings and stair. Their fields have a fixed order.

## Suspended ceilings

Order: `room`, `at` with `size` or `boundary`, `height`, `thickness`, `material`.

- **Area.** Without `at` or `boundary`, the ceiling covers the whole room. Several ceilings in one room can have different heights. They can share an edge but cannot overlap. With derived walls, a whole-room ceiling follows the wall axes, like the other finishes.
- **Height.** The finished underside, measured from the finished floor. The default `thickness` is 13 mm. The top of the panel must stay within the storey height.
- **Material.** Optional. It adds the panel to the material takeoff as `ceiling`, with its area, volume, mass and cost. The room `ceiling` field is still the finish of the slab above.
- **Void.** The space between the panel and the storey height. Hangers and the frame are not modelled.

## Underfloor heating

Order: `room`, `at` with `size`, `from`, `material`, `along`, `diameter`, `spacing`, `margin`, `elevation`.

- **Zone.** Without `at`, the loop covers a rectangular room. A polygon room needs `at` and `size`. Use several zones to split a long loop or to leave out fixed furniture.
- **Manifold.** `from` names a point of type `manifold` on the same floor. It must carry `heating_flow` and `heating_return`.
- **Margin.** The distance from the edge of the zone to the pipe axis. The default is 100 mm. For a whole room with derived walls, half of the wall thickness is added.
- **Layout.** The compiler lays a serpentine with semicircular turns. It starts at the corner nearest to the manifold. Runs follow the longer side unless `along x` or `along y` is given.
- **Depth.** `elevation` is the underside of the pipe. The whole pipe must lie below the finished floor and inside the build-up of the storey.

| Code | Meaning |
| --- | --- |
| T001 | The room is unknown or not indoor, or the ceiling leaves its outline |
| T002 | The ceiling does not fit below the storey height |
| T003 | Two suspended ceilings overlap |
| H001 | The room is unknown or not indoor, or the heated zone leaves its outline |
| H002 | The spacing or margin does not fit the zone, or the pipe is not below the floor |
| H003 | The zone overlaps another heated zone or a stairwell |
| H004 | The manifold is missing or does not carry heating flow and return |

## Schedule, view and IFC

`interiorSchedule(model)` lists each ceiling with its area, height and void. It also reports what needs a review:

- **Above.** Ducts, pipes, boxes and beams that fit in the void.
- **Crossing.** Ducts, sloped or horizontal pipes, boxes, beams and stairs that cut through the panel. Risers and columns are ignored.
- **Hidden.** Lights, detectors, speakers and similar points left above the panel.
- **Openings.** Doors and windows of the room that rise above the panel.

These are reminders, not errors. Structural clashes do not include ceilings.

For each loop, the schedule gives the length in the zone and the length of both leads to the manifold. Leads are estimated along x, y and z. Totals are grouped by manifold. **Takeoff** lists the pipe under tubes and cables.

Studio shows both lists under **Ceilings and floors** and exports CSV. The plan and 3D view draw each loop from the flow colour to the return colour. Turn on **Ceilings** to see the suspended panels with their heights, lights and detectors. The MCP `read_project` result includes the schedule as `interior`.

IFC4 export writes each ceiling as an `IfcCovering` of its space, and each loop as a flexible `IfcPipeSegment` in the heating systems.

Proposals cannot edit these statements. Return a candidate `.arq` instead.

## Outside this release

- Heat output, floor temperature, flow, pressure loss, balancing and maximum loop length are not checked.
- Screed, insulation panels and expansion joints are not modelled. Slab voids other than the stairwell are not avoided.
- Acoustic and fire ratings, access hatches and minimum room heights are not checked.
