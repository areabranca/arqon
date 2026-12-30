# Building envelope and waterproofing

Open Waterproofing.arq in Studio. Choose Construction → Waterproofing and select the EastBelow warning. The diagram shows strips along the wall. Blue represents membranes in 3D, ochre represents metal details and purple represents vapour control. Select an existing path or choose New to add one. Changes are checked before application and support Undo.

The example deliberately leaves 40 mm uncovered at station 2980. Replace the strips with `[[0,3100],[3000,6000]]` and apply. The two sheets now overlap by the example target of 100 mm. These dimensions are test inputs, not installation instructions.

| EPDM across three runs | Original m² | Edited m² |
|---|---:|---:|
| Gross | 65.8418 | 66.0378 |
| Covered | 65.224 | 65.28 |
| Overlap | 0.6178 | 0.7578 |
| Gap | 0.056 | 0 |

## Source convention

Use one JSON comment per run in the main .arq source. The TypeScript compiler wrapper reads the annotations. Preserve the source when exchanging models because the Rust grammar and serialized edition 1 model do not retain this metadata.

```arq
// @membrane {"id":"EastBelow","host":"Ground/East","role":"buried","material":"EPDM","mm":2,"path":[[1,-200],[1,1200]],"strips":[[0,2980],[3020,6000]],"lap":100}
```

- Give each run a unique identifier and an existing material. The host is a floor and a single-sided exterior wall on a cardinal axis without mitres.
- Choose roof, flashing, drip, foundation, buried, vapour or waterproofing. Roles label geometry. They do not generate construction automatically.
- Set thickness in mm between 0.01 and 100. Path points are [offset from exterior face, height above wall base] in mm, positive outwards and up. Use up to 64 points at 0.01 mm precision. Alternate horizontal and vertical legs longer than the thickness. Square corners share a face. Self-intersections are rejected.
- Strips are [start, end] stations from the lower wall-axis coordinate in mm. Optional range defaults to the wall span. The compiler sorts strips and rejects nested or triple overlaps. Limit the project to 128 runs and 2048 solids.
- Lap defaults to zero. An exact butt joint then passes. The report flags gaps, insufficient and excess overlap against the authored target. Optional connect compares the last centreline point with the first point of another run on the same host and extent. It checks endpoint alignment only.
- Malformed annotations produce M048. Geometric findings remain editable. Review gaps at the limits as well as interior seams.

## Reproduce the exchange

After building the SDK, use a fresh output directory and the Python dependencies IfcOpenShell and ezdxf.

```sh
node tools/physical.mjs examples/waterproofing.arq initial.thermal.json
node tools/exchange.mjs examples/waterproofing.arq export48
node tools/section-gallery.mjs export48 export48/sections.html
python tools/validate-exchange.py export48
```

MCP read_project with thermal set to true returns thermal.membranes with runs, quantities and issues. Gross area multiplies developed centreline length by total strip width. Covered area uses the union of strip intervals within each run. Billing uses gross area or volume according to the material price unit. Avoid duplicating an existing assembly layer as a separate path.

The original example contains six paths, 13 IFC covering solids (MEMBRANE) and 92.2498 m² gross across all materials. Open sections.html and inspect S008 for RoofEdge, Cap and Drip. The 12 DXF files use millimetres and SEC_MEMBRANE. Print A3 SVG sheets at actual size for 1:5 or 1:10. The validator checks against a trusted manifest. A second directory argument compares independently saved office DXF files.

Overlaps deliberately occupy coincident volumes for gross takeoff. There is no ply stacking, opening subtraction, automatic clipping, cross-run area union, slope or drainage analysis. A clear report only covers the declared seams and endpoints. Watertightness, condensation, compliance and suitability require independent review.
