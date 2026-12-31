# Framed construction and masonry infill

Open Masonry.arq in Studio. In Construction choose Frame and masonry (Pórtico e alvenaria). Ground/Front shows the frame and brickwork. Select Double, preview the quantities and apply. Undo and redo edit the source. Use Construction sequence, Insulation or Exploded layers to inspect the other layers. Member IDs are local to the floor, separated by commas.

## Pilot and measurement convention

The wall is 6 × 3 m with a 1.20 × 1.50 m window. The 250 mm end columns and 200 mm deep beam occupy the inner leaf plane. Compare the following variants by replacing the beam height and elevation together. The second test deliberately overlaps the beam and column heads by 100 mm to exercise union subtraction. Resolve that overlap separately before detailing the structural frame.

| Beam height / elevation | Clear opening before window | Each infill leaf | Continuous EPS |
| --- | ---: | ---: | ---: |
| 400 / 2600 mm | 14.30 m² | 12.50 m² | 16.20 m² |
| 500 / 2500 mm | 13.75 m² | 11.95 m² | 16.20 m² |

Simple uses EPS and conventional brick. Warm uses XPS and a thermal block. Double has EPS and two independent 90 mm leaves around a 20 mm cavity. Plain, Block and Twin omit insulation. Filled and Cavity place insulation between leaves, with zero and 30 mm residual air respectively. The wall axis stays fixed. Where only some of the thickness meets concrete, area means surviving volume divided by nominal thickness. Changing a recipe can therefore change which layers are interrupted.

## Source and interchange

Use one single-line JSON comment per wall in the main source. The TypeScript compiler applies these annotations after the base language compiler. Keep the original .arq when transferring files. The Rust compiler and serialized model alone cannot reconstruct the attached geometry. Unannotated walls retain their previous behaviour.

```arq
// @masonry {"host":"Ground/Front","role":"infill","frame":["Left","Right","Head"],"materials":{"Clay":{"kind":"brick","length":300,"height":200,"joint":10,"bond":"running"},"Thermal":{"kind":"thermal","length":390,"height":190,"joint":10,"bond":"running"},"Air":{"kind":"air","ventilated":false},"EPS":{"kind":"eps"},"XPS":{"kind":"xps"}}}
```

- Use a straight single-sided cardinal assembly wall with no mitres or end extensions. Layers run from exterior to interior. Model to whole millimetres. Intersections use the actual floor-local beam, column and deck boxes. Every intersecting member must be listed. An unlisted or detached member or an opening through a member produces M053. Model lintels as explicit beams. See [frame junctions](frame-junctions.md) for embedded sills and beam references. No frame member is automatically cut.
- Use role infill with a frame or loadBearing with an empty frame and no frame intersections. Role is an author declaration. Optional clearanceMm (default 0, maximum 500) expands the cut in the wall plane on brick and thermal leaves only.
- Each material rule accepts an optional product string. Brick and thermal dimensions are length and height in mm. Thickness comes from the assembly. Joint width applies horizontally and vertically. Running bond shifts alternate rows half a module, stack aligns them. The grid begins at the wall origin. Use separate material IDs for different modulations. Air requires a ventilated flag. Unclassified layers are finishes.
- Whole and cut count grid cells before waste. Split fragments in one cell count once. jointsM3 is the geometric remainder within a leaf. Layer volume, pricing and mass use the assembly including joints. Enter composite rates accordingly. Air volume is informational and excluded from purchases. The model limits work to 30,000 cell intersections.
- MCP read_project with thermal enabled returns thermal.masonry. Each layer has a zero-based index. M001.csv numbers layers from one. IFC contains one wall with void relationships and separate members. Each solid includes joints and excludes frame intersections and air. NetArea on the IFC wall remains the envelope area after openings. MasonryVolume sums the leaves. Individual brick solids are for Studio and physical views.

Run the following from the built repository with IfcOpenShell and ezdxf installed. Use a new output directory.

```sh
node tools/exchange.mjs examples/masonry.arq /tmp/frame-study
node tools/section-gallery.mjs /tmp/frame-study /tmp/frame-study/sections.html
python tools/validate-exchange.py /tmp/frame-study
```

This pilot does not assess load capacity, stability, thermal performance, workmanship or compliance. Native office application comparison and review of junctions, ties, tolerances and product suitability remain pending.
