# RFC 0001 · Parameters and storeys

Implemented in 0.3.0-alpha.1. See [the complete example](../examples/house.arq).

## Expressions

Declare immutable values before the building or at the beginning of its body. Values resolve from left to right. References to rooms are local to the current floor and can use x, y, width and depth of earlier rooms.

```arq
let width = 12 m
building Example {
  let half = width / 2
  floor Ground {
    height 280 cm
    room A { at (0 m,0 m) size (half,4 m) }
    room B { at east A size (width - A.width,A.depth) }
  }
  floor First {
    above Ground
    height 280 cm
    slab 250 mm
    room Studio { at (0 m,0 m) size (width,4 m) }
  }
}
```

Multiplication and division precede addition and subtraction. Parentheses and unary minus are supported. Add and subtract matching dimensions. Multiply by a scalar, divide by a nonzero scalar, or divide lengths to get a scalar. Length fields require a final whole millimetre. Use decimal literals. The minimum-area field still expects a literal and m2 or m². No forward references, formulas for areas or iterative solving.

## Floors and stairs

Declare floors in ascending order. Inside each, use optional elevation or above, required height, optional slab, optional thickness, rooms, named walls, openings and optionally one stair. Floor elevation is the finished surface. The slab extends downwards by its thickness (default 120 mm). Elevation defaults to zero on the first floor and the preceding ceiling plus the new slab thickness thereafter. The above clause checks the preceding floor name. Explicit elevations may leave a gap. Overlapping vertical ranges are rejected even for detached wings.

A straight stair is declared on the arrival floor. Give it a name, room, absolute southwest corner, width and horizontal run, and an integer step count from 2 to 128. It ascends north. The rectangle must fit within a room with the same name on both levels. The viewer cuts the upper slab and draws the stair from the lower level. Explode separates floors for inspection. Combined areas sum room rectangles before any deductions, including walls and stair voids. The model does not check headroom, structural feasibility, landings, egress, accessibility or regulatory compliance.

## SDK migration

IR 3 changes the JSON shape. Read model.floors instead of the flat model.floor, model.height, model.rooms and model.walls. Each entry contains name, elevation, height, slab, rooms, walls and stair (nullable). Lengths are metres. Wall elevations are local to the floor. Resolve objects by floor name and local ID. Existing v0.2 single-floor examples compile to a one-entry array. Floor-scoped room names can repeat across storeys.
