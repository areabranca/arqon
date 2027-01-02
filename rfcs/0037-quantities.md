# RFC 0037 · Bill of quantities and wall tiles

`billOfQuantities(model)` counts and measures everything a project declares. Studio shows it under **Bill of quantities** and exports CSV.

## Chapters

| Chapter | Items | Unit |
| --- | --- | --- |
| Electrical devices | Sockets, switches, sensors, actuators, thermostats, vehicle chargers, panels, junctions, breakers | un |
| Lighting, data, alarms | Lights, data and fibre sockets, Wi-Fi, cameras, speakers, detectors, sirens, racks and centrals | un |
| Sanitary ware | Toilets, urinals, basins, bidets, showers, baths, sinks, floor drains | un |
| Taps and valves | Taps, irrigation points, shut-off valves, mixer taps | un |
| Appliances | Washing machines, dryers, dishwashers, ovens, hobs, hoods, refrigerators | un |
| Heating, cooling, hot water and solar | Heat pumps, boilers, water heaters, tanks, radiators, air conditioning, solar panels, collectors, inverters | un |
| Tubes, cables and wires, ducts | Lengths by system, material, size and section | m |
| Floors | Floor finish and skirting | m², m |
| Wall tiles, ceilings, wall layers | Areas by material | m² |
| Doors and windows | Count by size | un |
| Sills | Window and door sills by size, and their stone in the unit of its price | un, m, m², m³ |
| Shutters and boxes | Shutters by type, boxes and motors, and the area of the curtain | un, m² |
| Slat screens | Screens, slats and the profile in the unit of its price | un, m, m², m³ |
| Structure | Beams, columns, decks, slabs and flat roofs, and stairs | m³, un |

Some items are inferred and marked with an asterisk in Studio: estimated tubes and cables, one mixer tap for each basin, bidet, shower, bath and sink, one breaker for each electrical circuit, and skirting.

## How surfaces are measured

Floors, tiles, skirting and whole-room ceilings are measured between finished walls. Rooms with derived walls follow wall axes, so half of each wall is taken off. **Takeoff** still follows the axes, so its areas are larger. Stairwells are left out of floors.

Skirting is the perimeter of indoor rooms without doors and without sides that are tiled from the floor.

## Wall tiles

```arq
// @arqon 1
building Tiles {
  material FloorTile { color "#CFC8BC" price 24 EUR/m2 tile (600 mm, 600 mm) waste 10 }
  material WallTile { color "#DDE8EC" price 18 EUR/m2 tile (200 mm, 200 mm) waste 10 }
  floor Ground {
    height 2.8 m
    room Bath { at (0 m, 0 m) size (3 m, 2.5 m) finish FloorTile }
    room Kitchen { at east Bath size (4 m, 2.5 m) }
    tiling BathTiles { room Bath height 2.1 m material WallTile }
    tiling Splash { room Kitchen side north base 900 mm height 600 mm material WallTile }
  }
}
```

`tiling` goes with the members of a floor. The field order is `room`, `side`, `offset`, `width`, `base`, `height`, `material`.

- **Side.** `north`, `south`, `east` or `west`, or a list. Polygon rooms use `edge1`, `edge2` and so on. Without it, every side is tiled.
- **Offset and width.** Measure from the left of the finished face looking at the wall from inside the room. The offset defaults to zero. An omitted width reaches the right corner. Each selected side must accommodate the rectangle. Adjacent zones can touch along an edge. A wall opening is clipped to each intersecting zone. See [several finishes on one wall](../docs/studio.md#several-finishes-on-one-wall).
- **Base and height.** The default base is the floor. The default height reaches the storey height. Doors and windows are left out.
- **Pieces.** A material can declare `tile (width, height)` and `waste`, a percentage. The bill then gives the area with waste and the whole tiles to buy. Both work for floors, walls, tubes and cables.

| Code | Meaning |
| --- | --- |
| T004 | The room or side is unknown, or a side repeats |
| T005 | The tiles leave the storey height |
| T006 | Two statements tile the same stretch of wall |
| T007 | A finish has a negative offset, a non-positive width or extends beyond the finished face |
| M014 | The tile size or waste is not valid |

## New points

`oven`, `hob`, `refrigerator`, `hood`, `dryer`, `ev_charger` and `urinal`. A gas hob uses `system gas`.

## Outside this release

- Prices for each unit, such as a socket or a toilet, are not declared. Unit items are counted without cost.
- The legacy bill counts pieces by area and waste. Studio and SDK purchase estimates include layout, cuts and joint width. Adhesive and corner trims remain separate.
- Reveals of doors and windows are not added.
- Tiles are drawn in Studio and stay out of IFC4.
