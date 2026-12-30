# Architectural junctions and thermal continuity

Open Junctions.arq in Studio → Studies → Exterior walls → Thermal continuity. The inspector always reads the current source, independently of the preset selector. To study a different assembly, download and open its variant. Pick a storey and a finding in the list or plan. The list distinguishes coincident markers. The viewer uses Portuguese labels.

## Workflow

1. Inspect the first L corner. Use Simular retorno to preview a square insulation return in orange. Toggle back to compare. SVG saves the visible drawing.
2. Select Incluir proposta na revisão on findings to include them in the draft. Changing storey or filters preserves these choices while the panel stays open.
3. Exportar revisão saves the full report, the selected draft and a source revision. Approval starts pending. Nothing updates the building. A preview is an inspection hypothesis and has no collision, buildability or thermal validation.
4. Ask Codex to run read_project with {"thermal":true}. In plugin mode also pass source. Use a separate request for supports. Compare revision IDs before reviewing drafts. Ask for alternatives and evidence before authorising edits. The inspector runs locally and makes no AI calls.

After npm run setup and npm run build:ts use new output names. The suffix selects the report. Treat offline HTML as project data.

~~~sh
node tools/physical.mjs examples/junctions.arq patio.thermal.html
node tools/physical.mjs examples/junctions.arq patio.thermal.json
~~~

## Reading findings

Declare an insulation material on a separate line using `// @insulation Cork`. Repeat for other material IDs. The reader rejects unknown IDs. The six standard facade variants identify their EPS bands from exact preset compositions. For multiple bands, corner screening follows the outermost identified band. No conductivity is inferred.

- Wall axes and compiler joints are grouped by floor and snapped XY. Two perpendicular arms form an L, three a T and four a cross. Interior intersections are recorded separately. Single-sided cardinal room walls are treated as exterior. Unsupported forms and mitres appear under skipped.
- For two exterior runs with some common solid height at the junction, gapMm is the shortest plan distance between layer rectangles. Point-only contact requires review. Plan contact at one height cannot certify full-height continuity. A gap represents the authored geometry, which may omit a real return. It is not proof of a constructed thermal bridge.
- In the Patio example, each unreturned strip stops 55 mm short of the other in one coordinate. The diagonal distance is 77.782 mm. The ground storey has four L corners, four T connections and one internal cross. The upper floor has four more L corners. Candidate rectangles are in world metres. They remain outside the compiler model and quantities.
- Slab and flat roof contacts reuse the geometric bearing report. The diagram is a local section at mid-run. Same-material projection in square metres is not continuous insulation through a slab. An interface without a modelled positive contact area may be absent. Automatic room slabs end at their outlines.
- Each exterior opening has four records. The two jambs follow wall-axis order. The upper edge is the head. Doors and zero-sill openings use threshold at the base. Other windows use sill. Dimensions and existing trim data come from the model. The diagram highlights an edge in schematic elevation and does not invent an insulation return.
- Missing material roles yield unknown. No heat-flow solver, linear transmittance, condensation assessment or regulatory conclusion is included. Check the original construction details with the responsible designers.
