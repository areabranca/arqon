# RFC 0017 · Survey reconciliation and vector analysis

## Try the two studies

Open **Survey.arq → Site → Survey reconciliation** in Studio. The dashed pink line is the survey. Dots show observed controls. For a 3D comparison enable the planning envelope. Export the Portuguese planning sheet and JSON, then repeat with **Survey-B.arq**.

The reference parcel is [DGT Cadastro Predial](https://dados.gov.pt/pt/datasets/cadastro-predial), AAA001836887, retrieved 25 December 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [the projection and attribution record](0016-geography.md). Both examples transform the public outline for testing. All survey observations, zoning, restrictions, buildings and tolerances are synthetic. Neither study establishes a boundary, a municipal classification or development rights.

| Check | Survey A | Survey B |
| --- | ---: | ---: |
| Cadastre (m²) | 1720.419312 | 1720.419312 |
| Survey (m²) | 1705.710157 | 1720.419312 |
| Area on only one side (m²) | 52.033430 | 0.933783 |
| Restriction inside survey (m²) | 181.177666 | 182.516294 |
| Screening result | Split BD / H3, control P3 off by 0.4 m | BD for review |

A shifts the outline east 20 cm and adds a notch. B shifts it east 5 mm. A GIS cross-check using Shapely on the projected rings reproduces the table. The displayed precision serves reproducibility only. Test thresholds are 0.10 m and 2 m².

## Import and reproduce

1. Open **Cadastro.arq → Site → Import survey GeoJSON**. Keep simulation mode and enter a dated source for each layer.
2. Select [boundary](../examples/survey-boundary.geojson), [controls](../examples/survey-controls.geojson) and [zones](../examples/survey-zones.geojson). Use two-dimensional RFC 7946 longitude, latitude. Projection round trips may shift the last decimals.
3. Preview, review the differences and apply. Save the project. Changing the frame or boundary in the geography form clears the old survey and municipal declarations together. Undo restores them.
4. Run `node dist/sdk/planning-cli.js examples/survey.arq` after building. Compare the JSON revision with the SHA-256 of the UTF-8 project. The planning API and MCP read the same evidence.

## Source and SDK

The optional single-line `// @survey` JSON record is independent of `@parcel` and `@pdm`. See [the example](../examples/survey.arq) and [TypeScript API](../sdk/survey.ts). A georeferenced parcel is required. The module `@areabranca/arqon/survey` exports importSurvey, readSurvey, surveyEdit, reconcile and surveyHTML. Supply a dated reference, mode (simulation or documented), positionToleranceM, areaToleranceM2 and a zoneReference if zones are supplied. Documented mode records a user assertion. It performs no authenticity check.

- Store open rings in PT-TM06 metres. GeoJSON input requires closed rings. A parcel supports 3–128 vertices. Survey and zone rings support 3–512. Holes, multipart inputs and self-intersections require GIS preparation. Each file is limited to 1 MiB in Studio and the source to 256 KiB.
- Supply up to 100 Point features with unique string id and numeric local x and y properties. Residuals are observed grid coordinates minus the transformed model point. RMS uses horizontal errors. The frame stays fixed.
- Supply up to 24 polygon features with a zone property matching a Feira code. Union duplicate codes before clipping. Report uncovered area and excess coverage summed across codes. A boundary touch contributes zero area. Restrictions are measured separately for both outlines and may overlap.
- Compare the sum of both exclusive areas with the area tolerance. Check distances from each vertex to the closest opposite boundary segment in both directions. This samples vertices and does not bound deviations between them.
- A candidate needs both tolerances satisfied, at least two distinct controls, all residuals in tolerance and the same single zone covering both polygons. Numerical slack is 0.000001 m² and 0.0000001 m. Check all source dates, restrictions, control distribution, parcel identity and existing declarations manually. No raster classification, live vector lookup, automatic registration or municipal edit occurs.
- For concave sites, test footprint rectangles against the polygon and measure clearance to finite edges. Outside footprints suspend site indices. The indicative envelope subtracts rounded edge buffers using circumscribed 64-sided circles. Arc radius excess is below 0.121% before numerical rounding. Use envelopes for all components. The legacy envelope field contains the first component. Convex studies retain their half-plane calculation.

## Next evidence

Run a consented pilot with a surveyor and designer. Compare an independently surveyed boundary and a dated municipal vector extract against their assessment. Record provenance, residuals, disputed sections and explicit approval separately from calculated suggestions.
