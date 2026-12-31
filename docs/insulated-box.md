# Insulated shutter boxes and façade continuity

Open [InsulatedBox.arq](../examples/insulated-box.arq) in Studio and select Construction → Frame junctions and openings → Frame placement. Change the front insulation to 60 mm and preview the 20 mm gap. Apply the edit to write it into the placement annotation. Compare with [SillDrainage](sill-drainage.md), where the box removes the exterior insulation and has no lining.

## Geometry in millimetres

The optional fields extend one mapped rectangular masonry opening with one wall-mounted roller shutter. Omitted or zero fields keep the previous behaviour when all five are off.

| Field | Study | Interpretation |
| --- | ---: | --- |
| boxFrontMm | 80 | First exterior EPS or XPS layer continued across the box behind the same finish thickness |
| boxRearMm | 20 | Rear lining inside the box envelope, separate from the exterior plane |
| railMm | 5 | Width of each rectangular rail inside the lateral allowance, checked against jamb returns |
| hatchMm | 4 | Underside panel thickness behind the curtain. Review if it extends behind the outer seal |
| lapMm | 50 | Top and side overlap of a 1 mm exterior head sheet onto the façade |

With a front lining the curtain starts 5 mm behind it. The panel starts 5 mm behind the 20 mm curtain. The 180 mm recess contains 10 mm of finish, 80 mm of front insulation, 70 mm of casing depth and 20 mm of rear insulation. The panel has 40 mm of depth. The example moves the frame to a 200 mm setback to provide access. The casing is a reserved volume. Obtain supplier dimensions for the roll, fixing space and usable maintenance opening before choosing a system.

## Review

The gap compares thickness at the box with the removed EPS/XPS. Only the matching front plane gets credit up to its original thickness. This is local geometric screening. It does not evaluate thermal bridges, moisture, joint sealing or the full façade. The sheet represents a local lap only, without an inferred connection to other membrane runs. Review interfaces against a manufacturer section and a project detail.

Read B001.csv for interrupted, restored and missing thickness, casing depth, panel depth, rails, overlap and conflicts. The IFC shading device contains the reduced casing and deployed curtain. Liners, finish, guide profiles, hatch and sheet are separate named proxy solids. Inspect the same placement via MCP read_project with thermal enabled.

After building the SDK, use a fresh output directory and the exchange validator dependencies.

```sh
node tools/exchange.mjs examples/insulated-box.arq /tmp/box57-study
node tools/section-gallery.mjs /tmp/box57-study /tmp/box57-study/sections.html
python tools/validate-exchange.py /tmp/box57-study
```
