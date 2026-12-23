# RFC 0002 · Polygon boundaries and independent walls

Implemented in 0.4.0-alpha.1. The native CLI and WebAssembly package emit IR 4.

```arq
building Studio {
  floor Ground {
    height 3 m
    room Lounge {
      boundary [(0 m,0 m),(6 m,0 m),(6 m,2 m),
                (3 m,2 m),(2 m,3 m),(2 m,6 m),(0 m,6 m)]
    }
    wall Splay { side Lounge edge4 thickness 200 mm }
    wall Screen { from (1 m,1 m) to (2 m,2 m) height 2 m thickness 100 mm }
    window Light { host Splay offset 200 mm width 1 m height 1.5 m sill 80 cm }
  }
}
```

## Spaces

A boundary replaces at and size. Provide 3–256 vertices in either winding. Closing the ring is optional. Reject redundant collinear points, self-intersections and positive-area overlap. No holes or curved edges. Stair hosts still require rectangular at/size rooms. Relative positioning and width/depth use axis-aligned bounds. A room's area and centroid come from the signed polygon area and first moments. A concave polygon can have an exterior centroid.

The floor rooms array includes room, terrace and pool kinds with boundary pairs in metres, perimeter in metres, area in square metres and centroid coordinates. Pools and terraces have no automatic walls and are excluded from combined room totals. The pool is a lowered surface for visualisation only.

## Walls

Edge numbers begin at 1 in declaration order. The last edge returns to vertex 1. Shared collinear boundaries split at endpoints and reuse a single wall. Derived edges run west to east, or south to north when vertical. An optional at distance picks a segment on a split side in this direction. Independent walls run from the declared first point to the second point. Specify optional height before optional thickness. Height must fit the floor.

Use from and to coordinate pairs for all orientations. For an opening, offset is the distance from the segment origin. Legacy axis and alongX fields alone cannot describe arbitrary angles. Each joints entry names another intersecting wall and gives a local centreline offset in metres. Crossings preserve the independent wall ID. Collinear duplication and openings spanning an interior junction are rejected. The compiler tests centreline intersections and nominal junction widths. It does not compute exact solid collisions or fabrication cuts. The viewer uses rounded end caps and overlapping solids at intersections. Shared endpoints can have multiple joints. Construction-grade mitres, layer joins and clearance checks remain future work.
