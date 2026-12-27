# RFC 0014 · Parcel feasibility studies

Arqon 0.9.2 adds a planning layer for one building and one convex parcel. All limits and surface coefficients are explicit project assumptions. The examples are fictional. No municipality, zoning map, survey, cadastral boundary or planning permission is inferred.

## Compare two designs

Select **Parcel.arq** in Studio. In **Site**, compare the red east edge with the dashed inset and inspect the results. Switch to **Parcel-B.arq** to see a narrower kitchen and adjusted window. Both versions use the same parcel, surfaces and limits. Toggle the envelope in plan or 3D. Exploding storeys hides it. The shaded prism shows only setbacks and height. Filling the prism could exceed other limits.

| Independent calculation | A | B | Assumed maximum or minimum |
| --- | ---: | ---: | ---: |
| Parcel, 20 × 25 m | 500 m² | 500 m² | — |
| Area after setbacks, (20 − 3 − 5) × (25 − 5 − 4) | 192 m² | 192 m² | — |
| East setback, 20 − easternmost X | 4 m | 5 m | ≥ 5 m |
| Footprint, ground rectangle | 10 × 8 m | 9 × 8 m | — |
| Coverage, footprint / 500 | 16% | 14.4% | ≤ 20% |
| Floor area, ground + upper 64 m² | 144 m² | 136 m² | — |
| Floor area ratio, floor area / 500 | 0.288 | 0.272 | ≤ 0.35 |
| Equivalent sealed area, footprint + 60 × 0.5 | 110 m² | 102 m² | — |
| Impermeability, equivalent sealed area / 500 | 22% | 20.4% | ≤ 21% |
| Height, 3 + 2.8 + 0.3 | 6.1 m | 6.1 m | ≤ 7 m |
| Storeys | 2 | 2 | ≤ 2 |

## Declaration

Add one dedicated line anywhere outside strings. The Rust compiler treats the line as a comment. The planning reader validates its JSON separately. Save the .arq file to retain changes.

```arq
// @parcel {"reference":"Study A","boundary":[[0,0],[20,0],[20,25],[0,25]],"setbacks":[5,5,4,3],"heightM":7,"storeys":2,"coveragePct":20,"far":0.35,"sealedPct":21,"surfaces":[{"name":"Paving","areaM2":60,"coefficient":0.5}]}
```

- Use 3–64 strictly convex vertices in either winding. Use local model coordinates in metres. Omit the repeated closing vertex. Setback i applies from vertex i to the next, including the final closing edge. Studio accepts one X Y setback triple per line.
- Each actual distance is the minimum signed perpendicular distance from the combined building projection to the edge line. Negative values indicate a crossing. Intersect the inward half-planes to get the inset. A collapsed inset has zero area.
- Use whole storeys, a dimensionless floor area ratio and percentages from 0 to 100. Comparisons tolerate floating-point noise of 1e-8. Output values are rounded for display.
- Enter mutually exclusive exterior surfaces outside the footprint, with coefficients from 0 to 1. In Studio use one name | area | coefficient per line. Use decimal points. Geometry and placement of these surfaces require manual review. Unlisted ground has coefficient zero. Enter uncovered terraces and pools separately. Excess surface area suppresses the impermeability result. Boundary crossings suppress all three site indices.
- The [Portuguese planning terminology, Decreto Regulamentar 5/2019](https://files.diariodarepublica.pt/1s/2019/09/18600/0000700121.pdf#page=40) informs the weighted calculation. A professional must check the definitions, areas, exclusions and coefficients applicable to the specific site.

## Calculation basis and exclusions

The pilot uses orthogonal room polygons on floors with elevation ≥ 0. It unions vertical strips and attached wall bands with square ends, including door openings and circulation voids. It sums the per-floor unions for floor area and unions all projections for footprint, including upper overhangs. Room-only takeoff numbers in the viewport have a different basis. Standalone walls, detached structural elements, terrain, basement geometry, eaves, independent roof projections and non-room spaces are outside the estimate. Height uses the highest floor elevation plus enclosed height and flat roof thickness relative to zero. The check counts levels with rooms.

Do not use the approximation as an official area schedule. Angled rooms and concave parcels require a separate study. A positive dimension check gives no assurance of route access, fire safety, title, easements, PDM applicability or licensing.

## Integration

After building, run `node dist/sdk/planning-cli.js examples/parcel.arq`. The installed command is `arqon-planning project.arq`. CLI output contains the source revision. The existing MCP read_project response includes planning data for tagged projects and isolates declaration errors. Studio exports a Portuguese print sheet and JSON.

```ts
import { compile } from '@areabranca/arqon'
import { planningReport, planningHTML } from '@areabranca/arqon/planning'

const report = await planningReport(source, compile)
const sheet = planningHTML(report)
```

For editing, readParcel returns null when no declaration exists. parcelEdit returns one text replacement for the supplied source. Call planning(source, model) only with the corresponding compiled model. Prefer planningReport for exports.
