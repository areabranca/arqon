# Roof slopes and drainage

Open Drainage.arq in Studio and select Construction → Roof drainage. White arrows show the surface fall. The gutter arrows point towards the low station. Orange marks findings and green indicates no finding in the declared path. The profile diagram exaggerates the vertical scale. The 3D geometry uses the model dimensions.

The example places the outlet at station 4750 mm and the gutter low point at 4000 mm. The gutter invert under the outlet centre is 3.75 mm above the low point. Set the outlet to 4000 and apply. Clear the outlet field to study a missing outlet. Undo and redo work on the source.

## Authoring

Create a single straight roof membrane in Waterproofing. Reference its ID in one JSON comment in the main source. The TypeScript wrapper reads this convention alongside [membranes](waterproofing.md). Keep the source because serialized edition 1 models omit the annotations.

```arq
// @drainage {"roof":"Terrace","slope":2,"gutterSlope":0.5,"low":4000,"outlet":4750,"width":160,"diameter":90,"discharge":0}
```

- The roof path runs from inside to the eave at a common reference height. Use two points, no linked terminations and a cardinal exterior wall. Positive slope in percent raises the inner edge. The outer centreline stays fixed. The structural deck stays unchanged.
- Gutter slope is a nonnegative percentage. The two branches fall towards low, measured from the lower wall-axis coordinate. The longer branch starts at the eave underside. The shorter branch starts lower. The gutter has a square U section of the given width. Width, outside diameter, stations and discharge elevation relative to the storey use integer mm.
- Set outlet to a station or null. A nominal 30 mm connector meets the vertical pipe. The pipe and gutter have nominal 2 mm walls. The low station is checked against the projected outlet diameter. The displayed height difference uses the outlet centre.
- D049 rejects ambiguous references, incompatible paths and invalid dimensions. Review flags cover flat or reversed falls, a level gutter, a missing or misplaced outlet, an edge inside the wall, membrane gaps and short laps.
- The example covers 50.6 m² in plan. A 2% fall across 6325 mm gives a 126.5 mm drop. The inclined membrane covers 50.610119 m² and uses 51.242745 m² including the lap. The bill measures developed strips, gutter length, outlet count and pipe length.

## Exchange

Use MCP read_project with thermal set to true and inspect thermal.drainage. The flow points sample three nominal paths at 20%, 50% and 80% of the span, from the inner edge to the low point in floor-local metres. Evaluate issues before using those paths. The samples do not simulate moving water.

```sh
node tools/exchange.mjs examples/drainage.arq export49
node tools/section-gallery.mjs export49 export49/sections.html
python tools/validate-exchange.py export49
```

Use a new directory. The validator uses IfcOpenShell and ezdxf. Compare S008 before and after the edit. The transverse section cuts the gutter in both cases and includes the outlet and downpipe when centred. Vertical sections use the actual mesh intersection. The IFC contains membrane coverings, pipe segments and a roof drain. The outlet is a coordination object without a boolean cut in the channel.

## Limits

One plane and one straight gutter per independent run. The low station is authored. No automatic discovery of depressions, tapered substrate, penetrations, multi-plane valleys, overflows, hydraulic sizing or verification of watertightness. Existing parametric form gutters remain separate. Avoid duplicating them in the study. Independently review details, sizing and CAD import before issue.
