# Construction details and exterior presentations

Use Studio → Studies → Construction details. Select the floor, wall and opening, then pick the plan or section. Download the HTML to inspect the full set offline. Open a sheet and print at A3 landscape. Diagram scale bars follow the geometry. Do not measure a scaled browser print as a fixed drawing scale.

From a source checkout with Node 22.12+, run npm run setup and npm run build:ts. Use new file names on every run.

~~~sh
node tools/facade.mjs examples/cedar.arq icf house.arq
node tools/junctions.mjs house.arq details.html
node tools/junctions.mjs examples/sills.arq thresholds.html
node tools/render.mjs house.arq approach.png --options examples/views/approach.json
node tools/generative.mjs prepare approach.png guides
~~~

## Reading a sheet

The wall plan uses the compiled solid ends and mitres. I, L, T and X describe axis relationships. Overlapping profiles remain visible. Each cut through a sill and head uses the opening midpoint. A wall without openings uses its midpoint. The floor and flat roof sections intersect a perpendicular line with the plate outlines and voids. The tables show horizontal overlap in mm. The same straight wall can have different conditions along its length. A card for a wall with no side assignment uses the local transverse axis. Roof forms, inclined planes and free-form walls are outside this first version.

The two-storey Cedar example has no circulation design. On the ICF ground floor the room-based slab stops at the wall axis, giving 157.5 mm projected overlap for a 315 mm wall. The upper slab projects beyond it. The diagrams show the input as authored, including any gaps or overlaps. Resolve edges, flashings, lintels, insulation continuity and fixings before detailing for construction. No independently checked office detail was available.

Frame width follows the Cycles convention. Depth is the smaller of 85 mm and the wall thickness. This is a centred visual proxy. A sill or threshold appears as a material component only when explicitly declared. A head view shows the space above the opening and does not infer a structural lintel. Conventional sills now enter the Cycles scene at their declared offset and elevation.

## Photorealistic review

A realistic exterior with enhance enabled produces Cycles and aligned passes. Preparation creates a local prompt and reference pack. Review the images before sharing them. Use a permitted image editor with original, depth and segmentation for a full presentation. The editable mask is for the constrained local blend. Alternatively use the trusted adapter interface in [generative rendering](generative.md). No built-in upload or paid API calls are made.

~~~sh
node tools/generative.mjs apply approach.png variant candidate.png 0.7
node tools/visual-review.mjs approach.png review.html variant
~~~

The exterior review opens on the complete AI candidate. Drag to compare with Cycles. The strength parameter affects only the guided blend. Trees, reflections, sky, furniture, shadows and apparent frame widths can change. Inspect contours and the drift heat map. Edge counts include foliage and lighting and cannot establish a geometric error percentage. Refer to the source for dimensions. The website pairs a Cycles ICF render with a ChatGPT image edit. They are separate from the model and do not establish site conditions.
