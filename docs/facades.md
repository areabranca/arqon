# Architectural exteriors and wall systems

Open Cedar.arq in Studio. In Studies → Exterior walls, choose Masonry, LSF, ICF, reinforced concrete, timber or CLT and inspect the section from outside to inside. Download a validated copy and open it to see the revised model. The settings download is separate. Use the whole building, Garden or Terrace and the Architectural exterior profile. Render locally with Blender 4.3 Cycles or use render_project through MCP.

The profile corrects verticals by keeping the camera level and shifting the sensor to preserve aim for perspective views with vertical offset below 60% of horizontal distance. Steep angles and orthographic cameras retain their orientation. The landscape is synthetic. A near-grade projection grid keeps grass clear of paths and slabs. No survey is inferred.

## Reproduce the comparison

Use a source checkout with Node 22.12+, npm run setup and npm run build:ts. Start in a fresh output directory. Set ARQON_BLENDER if Blender is outside PATH.

~~~sh
mkdir study
for system in masonry lsf icf; do
  node tools/facade.mjs examples/cedar.arq "$system" "study/$system.arq"
  node tools/render.mjs "study/$system.arq" "study/$system.png" --options examples/views/compare.json
done
node tools/compare-facades.mjs examples/cedar.arq examples/views/compare.json study study/index.html
node tools/render.mjs study/icf.arq study/approach.png --options examples/views/approach.json
node tools/render.mjs study/masonry.arq study/garden.png --options examples/views/facade.json
~~~

Open study/index.html offline. The comparison checks the PNG digest, source revision, scene settings, storeys, axes, openings and camera before embedding three frames. The comparison preset is a fast, noisy draft. The last two commands use final settings and generate aligned review passes. Cedar has two open floors and no internal circulation design. The material override ArqRenderCoat in these example settings belongs to the generated variants. For unrelated projects, remove the Cedar material, light and tree settings and use your own named camera.

## What changes

The generator sets room-based exterior defaults for all applicable storeys in a new source. Explicit physical floors, form walls and individual overrides retain their assignments. An explicit-only model requires manual assignment. Compare original and variant before replacing any project. Existing exterior finishes on default walls are replaced by a common render coat so comparisons isolate the wall assembly. Axes remain fixed, so face positions and reveal depths can move. Check clearances and any intersections with independent elements.

| Study | Layers from outside in, mm | Total |
| --- | --- | --- |
| Masonry | Render 10, EPS 80, clay block 200, plaster 15 | 305 mm |
| Light steel framing | Render 10, EPS 60, cement board 12, stud zone 150, service void 40, plasterboard 25 | 297 mm |
| Insulated concrete forms | Render 10, EPS 80, concrete core 150, EPS 60, plasterboard 15 | 315 mm |
| Reinforced concrete | Render 10, EPS 80, concrete 200, plaster 15 | 305 mm |
| Timber | Render 10, EPS 60, sheathing 15, studs 145, service void 40, plasterboard 25 | 295 mm |
| CLT | Render 10, EPS 100, panel 120, service void 40, plasterboard 25 | 295 mm |

See the [physical view](physical.md) for individual framing proxies.

These are editable conceptual examples. The LSF band represents the occupied zone. It must not be quantified as solid steel. The presets omit fasteners, ties, reinforcement, membranes and framing members. Exterior and interior faces of single-sided cardinal room walls use the first and last layer in Cycles. Returns keep the exterior finish. The strip diagrams show nominal layer thicknesses. Detailed junctions, structural, moisture, fire and thermal performance require separate design and verification.
