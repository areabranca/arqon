# RC.3 · Explicit construction

Existing edition 1 floors still infer walls and slabs. Add `construction explicit` immediately after floor height to describe enclosed spaces and physical construction independently. Open Physical.arq in Studio to see a complete example. Use the floor plan and cutaway to inspect the partition and openings. In Explorer choose Slabs, then @slab for net area, thickness, volume and void count.

```arq
building Studio {
  floor Ground {
    height 3 m construction explicit
    slab 200 mm boundary [(0 m,0 m),(6 m,0 m),(6 m,4 m),(0 m,4 m)]
    void boundary [(4 m,2 m),(5 m,2 m),(5 m,3 m),(4 m,3 m)]
    room Work { at (0 m,100 mm) size (6 m,3.9 m) }
    wall Front { from (0 m,0 m) to (6 m,0 m) thickness 200 mm }
    door Entry { host Front offset 1 m width 900 mm height 2.1 m }
  }
}
```

## Geometry rules

- A room is a spatial reference. Moving it leaves physical elements in place. Studio clips room colours to the plate where present. The plate can extend outside rooms or exist without rooms. The room schedule still measures declared space, including any void within its outline. Use the slab's own net area for concrete.
- Each explicit floor accepts zero or one slab with its top at the floor elevation. A missing slab contributes zero thickness to automatic storey spacing. Supply elevations when a gap matters. Cutouts must be simple polygons strictly inside the perimeter. Crossings, touching and nested voids fail. A stair on an arrival plate adds its well automatically.
- Use named from/to centre lines and assign thickness or a layered assembly to each wall. Direction controls opening offsets and material order. Layers run from the right face to the left when looking from start to end. Side-derived walls, implicit exterior/interior assignments and component openings that rely on generated hosts require automatic mode.
- A right-angle T trims the branch to the host face. At L corners the thicker wall runs through. Equal widths favour the axis closest to X, then positive slope. Renaming a wall does not change this choice. Layer quantities use the resulting solid length minus openings. These are square butt joins. Layer wrapping, sloped walls and general mitres are outside this model.
- Resolve crossing axes by retaining one through wall and splitting the other into branches. Oblique joins, overlapping solid footprints and openings cut by junctions fail compilation. Independent walls are not checked against every room, stair or service. Review intersections and vertical clearances separately.
- The existing parcel calculator relies on generated room sides. It withholds results for explicit construction until a separate planning envelope is defined. The design model alone cannot establish regulatory compliance.

## Interchange and compatibility

The edition 1 grammar and model 4 schemas gain an opt-in extension. RC.3 emits optional Floor.construction only in explicit mode. Its boundary and voids are metre coordinate arrays. netArea is in m². An empty boundary and zero slab thickness mean no physical plate. The legacy wire shape, CLI names, module exports, proposal and MCP contracts remain unchanged. Upgrade strict validators and consumers together before using new files. Older validators can reject the added field. Rebuild proposals after changing the source.

IFC4 output keeps spatial and physical identities separate. A slab receives one IfcSlab and a related IfcOpeningElement for every void. Named walls carry material layer usage where declared. Door and window offsets remain tied to wall design origins. IFC is a one-way coordination snapshot.

## Independent checks

Install the Python dependencies in exchange/requirements.txt. Set SOURCE_IFC to the original design file from the [pinned residential dataset](0024-residential.md). Run these commands from a built checkout with fresh output paths.

```sh
mkdir evidence
node dist/sdk/ifc-cli.js examples/physical.arq evidence/Physical.ifc
node dist/sdk/ifc-cli.js examples/hosts.arq evidence/Hosts.ifc
node dist/sdk/ifc-cli.js examples/panel.arq evidence/Panel.ifc
node dist/sdk/ifc-cli.js examples/schependomlaan.arq evidence/Schependomlaan.ifc
python exchange/check.py evidence/Physical.ifc
python exchange/check.py evidence/Schependomlaan.ifc
python exchange/construction.py "$SOURCE_IFC" evidence
python exchange/residential.py "$SOURCE_IFC" replay --verify evidence/Schependomlaan.ifc > evidence/spaces.json
```

Physical is an illustrative two-room design. Its five physical wall volumes total 18.7082 m³. The 42.3125 m² plate contains 9.30875 m³ after deducting a 1 m² void.

Hosts reconstructs two original wall solids in world coordinates with one window cut and one door cut. The test compares elevation polygons, lateral bounds and volume against source objects #27645 and #210395. Door and window objects stand in for the measured cutouts. The source joinery and detailed material properties are outside this comparison.

Panel is an independent reconstruction of one measured slab and through opening from the original IFC, snapped to millimetres. The net area is 22.22305 m². Its opening boundary differs by less than 0.7 mm from the original. Hosts and Panel are checked against EXPRESS and the source geometry separately because neither contains a space required by the residential IDS. Schependomlaan contains only the original 100 room outlines. These are separate studies. They do not reconstruct the complete building or certify a project.
