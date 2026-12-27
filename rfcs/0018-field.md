# RFC 0018 · Geographic evidence and professional review

## Reproduce the public-data case

Open **Field.arq → Site**. The survey is synthetic. The parcel is DGT Cadastro Predial AAA001836887, transformed as documented in [RFC 0016](0016-geography.md). The building, strip, points and review entry are demonstrations. The simulated reviewer returned the evidence for changes.

The [DGT CRUS GeoJSON](../examples/feira-crus-2015.geojson) is an unmodified [OGC API response](https://ogcapi.dgterritorio.gov.pt/collections/crus/items?bbox=-8.55,40.9068,-8.5495,40.9078&limit=10&f=json) from 25 December 2026. Attribution to Direção-Geral do Território, [Carta do Regime de Uso do Solo](https://dados.gov.pt/pt/datasets/carta-do-regime-de-uso-do-solo-portugal-continental), CC BY. Retain the source and licence with derivatives. Studio transforms the geometry to PT-TM06 and intersects both outlines.

Feature 113021 covers 1720.419312 m² of the reference parcel and 1705.710157 m² of the simulated survey. Its source plan is dated 2015-06-05, deposit 01.01.09/PDM/03/2015/78. Its historical agricultural description and Vigente attribute cannot establish the parcel's current classification. Compare the [municipality's documents](https://cm-feira.pt/web/guest/pdm) and [Aviso 30853/2026/2](https://diariodarepublica.pt/dr/detalhe/aviso/30853-2026-1205178971). The pinned package uses publication 2026-12-16 and effect from 2026-12-17. Verify subsequent changes with a professional.

## Import

1. Open **Cadastro.arq → Site → Import survey GeoJSON or DXF**. Use simulation, a reference and acquisition date 2026-12-25.
2. Select [field.dxf](../examples/field.dxf) and layer LIMITE. Use [survey-controls.geojson](../examples/survey-controls.geojson) for observations. Keep 0.1 m and 2 m² as illustrative tolerances.
3. Select the local CRUS file and enter its reference. Alternatively choose **Fetch DGT CRUS**. This sends the enclosing rectangle rounded outward to 0.0001° to DGT. The project, reviewer names and survey files stay local. Save the returned extract before applying. Responses can change, including timestamps and hashes. Use a local copy if the service fails.
4. Preview the two outlines, read the conflicts and apply. Add a note or return the study under **Record decision**. Save the project and export the Portuguese report and JSON.

DXF input is UTF-8 text with ASCII group codes and explicit metre units ($INSUNITS 6). Use one closed model-space [LWPOLYLINE](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-748FC305-F3F2-4F74-825A-61F04D757A50.htm) on a dedicated layer, absolute EPSG:3763 eastings and northings. Confirm the CRS independently. Nonzero widths, elevation, bulges, tilted planes, blocks on the selected layer and binary files are unsupported. Export a clean 2D boundary from CAD. Existing [GeoJSON limits](0017-survey.md) apply, including 1 MiB per file, 256 KiB project size, up to 24 features and simple single rings. For larger sources, prepare a documented extract in GIS.

## Evidence contract

Use importField, fingerprint, crusURL, fieldReview and decisionEdit from `@areabranca/arqon/field`. Input files have name and bytes. Use [these tests](../tests/field.test.ts) for SDK examples. Run `node dist/sdk/planning-cli.js examples/field.arq` after building. The async planningReport and read_project MCP include fieldReview. Synchronous planning supplies the geometry only.

- The optional @survey record holds filenames, byte-level SHA-256, acquisition date, layer, municipality and edition where available, projected CRUS context and a digest over imported values. Keep the original files separately. Compare fingerprint(file) against the corresponding hash to check a re-supplied file.
- CRUS uses dtcc 0109 and data_pub_origem. Mixed editions and paginated responses require preparation. Only matching local zone names map to the seven Feira articles in [the rule package](0015-feira.md). For manually prepared zone codes the user declares the municipality and publication date. Article links guide review. Special contexts and restrictions require manual checks. No change to @pdm occurs.
- Professional acceptance requires documented evidence, three fingerprints, a matching edition, adequate controls, a consistent zone and no conflict with an existing PDM declaration. The surveyor accepts first. A differently named architect follows. Returning a study resets acceptance. Notes preserve it. Review dates are chronological.
- Each @fieldReview stores a decision, date, reviewer, reason, previous entry digest and a SHA-256 over the rule version and LF-normalized source excluding review lines. Project changes mark older decisions stale. Restoration of exactly the same basis reactivates them. Edited imported values require reimport for acceptance.
- Entries are editable local declarations. Hashes help identify unintended changes. They cannot authenticate the publisher, prove identity, prevent journal rewriting or replace signed records. Reviewer details travel with shared files. A reviewed record is no permit.

A consented on-site survey, current matching municipal vector and independent professional sign-off are still outstanding.
