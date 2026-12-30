# Physical exterior wall studies

In Studio open Cedar.arq → Studies → Exterior walls → Compare in 3D. Orbit, isolate a wall, pick a part for dimensions and separate layers. Select another system without changing the source. Download a variant separately from the study controls. The 3D inspector uses Portuguese labels.

## Reproduce from a checkout

After npm run setup and npm run build:ts, use new output paths. The HTML embeds the six compiled models, so treat it as project data. The JSON describes one compiled variant.

~~~sh
node tools/physical.mjs examples/cedar.arq comparison.html
node tools/facade.mjs examples/cedar.arq lsf lsf.arq
node tools/physical.mjs lsf.arq parts.json
node tools/render.mjs lsf.arq structure.png --options examples/views/structure.json
~~~

Use Blender Cycles for the last command. The same constructionPhase option works in MCP render_project. Use structure, closure, insulation or finish. These are cumulative visibility filters. A filter may add nothing, e.g. ICF formwork includes its insulation at closure. Finish restores the normal architectural render including hosted features. Earlier filters suppress window fills and facade accessories. Other geometry may remain visible. Inspect unmodelledWalls before interpreting an image.

| Variant | Representation |
| --- | --- |
| masonry | Staggered blocks and illustrative lintels |
| lsf | Channels assembled from webs and flanges, tracks, jambs and trims |
| icf | Cast core and two faces of EPS formwork |
| concrete | Two grids of square bar proxies, followed by the concrete volume |
| timber | Studs, rails, opening trims and sheathing |
| clt | Panels divided into five lamella layers |

## Reading the data

Only matching [preset assemblies](facades.md) on single-sided cardinal room walls without mitres are decomposed. Explicit forms are outside this study. Check skipped for other walls. Each wall has world endpoints, base elevation and thickness in metres. Part x follows the wall from its start, y runs from exterior to interior, z starts at wall base. All local values are millimetres. The flip sign orients the plan normal. Openings are subtracted before display. The tool limits output to 30,000 pieces.

The parts are visual fragments. A cut can split one member into several boxes. Reinforcement overlaps its cast volume. Do not sum fragments for procurement, IFC quantities or load calculations. The framing grid and lintels are illustrative. No joint design, support verification, structural sizing or site sequence is supplied. Floor and roof context uses existing geometry. The original source, compiler schema and IFC remain independent of this overlay.

For structural contacts use read_project with supports set to true. Include source in plugin mode. Review skipped items, beam seats, column bases, wall spans and joints. Distinguish slab-only contact from gaps. Never infer bearing capacity or safety. See docs/supports.md and examples/portico.arq.
