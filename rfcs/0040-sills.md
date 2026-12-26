# RFC 0040 · Window and door sills

A `sill` is the stone, or other piece, at the foot of one window or door. In Portuguese it covers the *peitoril* of a window and the *soleira* of a door. Existing files compile to the same model as before.

Open **Sills.arq** in Studio, or [examples/sills.arq](../examples/sills.arq). Its sizes and prices are illustrative.

## Syntax

```arq
// @arqon 1
building Threshold {
  material Limestone { color "#D8CDB4" price 95 EUR/m2 waste 5 }
  material Granite { color "#8D8F93" price 48 EUR/m }
  floor Ground {
    height 2.7 m
    room Living { at (0 m, 0 m) size (6 m, 4 m) }
    wall Front { side Living south }
    door Entrance { host Front offset 700 mm width 1 m height 2.1 m }
    window Garden { host Front offset 2.6 m width 2 m height 1.2 m sill 900 mm }
    sill GardenSill { host Garden thickness 30 mm overhang 40 mm inside 20 mm ears 50 mm material Limestone }
    sill EntranceSill { host Entrance thickness 30 mm overhang 30 mm raise 15 mm material Granite }
  }
}
```

`sill` goes with the members of a floor. Inside a `window`, the word `sill` is still the height of the opening. Fields have a fixed order: `host`, `thickness`, `overhang`, `inside`, `ears`, `raise`, `material`. Only `host` is required.

| Field | Meaning | Default |
| --- | --- | --- |
| `host` | A window or door on the same floor. Each one takes one sill | Required |
| `thickness` | Thickness of the piece | 30 mm |
| `overhang` | Projection beyond the outer face, for the drip | 40 mm for windows above the floor, 0 for the others |
| `inside` | Projection beyond the inner face | 0 |
| `ears` | Length that runs into the wall on each side | 0 |
| `raise` | Height of the top above the finished floor. Only at floor level | 0 |
| `material` | Priced per metre, m² or m³ | None |

The piece always spans the full thickness of the wall. The compiler finds the outdoor side from the rooms. Between two rooms there is no outdoor side, so the piece cannot project.

- **Above the floor.** The top of the piece is the bottom of the window. It replaces the masonry below, and beside it when it has ears. The wall area, its layers and their cost leave it out.
- **At floor level.** The piece of a door, or of a window with `sill 0 m`, lies in the floor build-up. The wall does not change.

| Code | Meaning |
| --- | --- |
| K001 | The window or door is missing, or already has a sill |
| K002 | A dimension is not valid, or `raise` is used above the floor |
| K003 | There is no masonry for the piece, or it meets another opening or sill |
| K004 | The piece projects from an opening between two rooms |

## Quantities and IFC

**Bill of quantities** counts sills by size. It measures the stone in the unit of its price: length, area or volume. Without a price it uses m². Openings at floor level count as door sills.

IFC4 export writes each piece as an `IfcCovering` with the object type `WINDOW_SILL` or `DOOR_SILL`. A piece in the wall gets its own opening. A door sill overlaps the slab, because the floor finish is not modelled as a layer.

## Outside this release

- Slope, drip groove, joints and separate inner and outer pieces are not modelled.
- Waterproofing and thermal breaks are not included.
- The height of a raised sill is not compared with accessibility rules. Check it for each project.
- Proposals cannot edit sills. Return a candidate `.arq` instead.
