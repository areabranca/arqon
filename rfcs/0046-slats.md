# RFC 0046 · Slat screens

A `slats` screen is a repeating row of upright pieces, such as a timber *ripado* between two rooms. One statement replaces a long list of separate solids. Existing files compile to the same model as before.

Open **Slats.arq** in Studio, or [examples/slats.arq](../examples/slats.arq). Its sizes and prices are illustrative.

## Syntax

```arq
// @arqon 1
building Screens {
  material Oak { color "#C4A574" price 18 EUR/m }
  floor Ground {
    height 2.7 m
    room Hall { at (0 m, 0 m) size (2.4 m, 4.2 m) }
    room Living { at east Hall size (6 m, 4.2 m) }
    slats Partition {
      at (2.325 m, 275 mm)
      size (150 mm, 3650 mm)
      along y
      slat 50 mm
      gap 100 mm
      material Oak
    }
  }
}
```

`slats` goes with the members of a floor. Fields have a fixed order: `at`, `size`, `along`, `slat`, `gap`, `base`, `height`, `material`. Only `at`, `size`, `slat` and `gap` are required.

| Field | Meaning | Default |
| --- | --- | --- |
| `at` | South-west corner of the screen, in floor coordinates | Required |
| `size` | Width and depth of the bounding rectangle | Required |
| `along` | Axis of the rhythm, `x` or `y` | The longer side. A square screen must name it |
| `slat` | Thickness of each piece along the rhythm | Required |
| `gap` | Clear space between neighbouring pieces | Required. Zero lets the pieces touch |
| `base` | Height of the bottom above the finished floor | 0 |
| `height` | Height of each piece | Up to the storey ceiling |
| `material` | Priced per metre, m² or m³ | None |

The first slat starts at `at`. The last slat ends at the far side of `size`. The run must fit a whole number of slats and gaps. Twenty-five slats of 50 mm with 100 mm gaps need a run of 3,650 mm.

| Code | Meaning |
| --- | --- |
| U001 | The size is not positive, the direction is not `x` or `y`, or a square screen has no `along` |
| U002 | A slat, gap or run does not fit |
| U003 | The screen leaves the storey height |
| U004 | The screen has more than 256 slats |

## Quantities and IFC

**Bill of quantities** counts each screen and each slat. It measures the profile in the unit of its price: length, face area or volume. Without a price it uses metres of slat.

IFC4 export writes each screen as one `IfcMember` with the object type `SLATS`. The body contains one solid for each piece.

## Outside this release

- Horizontal louvres, frames, rails and angled pieces are not modelled.
- The screen does not cut rooms, host openings or enter the clash check.
- Proposals cannot edit slats. Return a candidate `.arq` instead.
