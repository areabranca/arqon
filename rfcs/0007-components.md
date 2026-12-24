# RFC 0007 · Reusable rectangular rooms

Declare a component inside the building after bindings and materials, before floors. Its size defines two length parameters with positive defaults. Optional finish and ceiling refer to the building catalogue. Reuse existing opening syntax with a local side in place of a wall host.

```arq
component Studio {
  size (4 m, 3 m)
  window View { side north offset 0.5 m width self.width - 1 m height 1.5 m sill 0.8 m }
}
```

Within a floor, write `instance East of Studio { at (6 m, 0 m) width 5 m }`. The south-west corner is the origin. Placement also accepts the existing cardinal anchors. Override width and depth at most once in either order. Overrides use floor expressions, while opening dimensions can use building constants, self.width and self.depth. Offsets increase east on horizontal sides and north on vertical sides. There is no rotation or mirroring.

Each instance expands to one ordinary room before wall derivation. Its floor-qualified ID is Ground.East, the opening is Ground.East_View and its host is Ground.East_north. Local names and generated names share the normal uniqueness checks. Multiple openings may use one side. A side with openings must resolve to one wall segment and cannot be named by another declaration. Other sides follow ordinary wall rules.

Components cannot include components or instances, preventing recursive definitions. The compiler checks declaration syntax and defaults even without a placement. Floor-dependent checks such as wall height, intersections and opening fit run on placement. An instance can use an existing room as an anchor. Changes to anchors, shared walls or referenced properties can affect dependent geometry.

IR 4 remains unchanged. Consumers receive expanded elements and quantities. Source definitions and override provenance remain in the .arq file. Older compilers require explicit room and opening declarations.
