# RFC 0020 · Field readiness and release checks

## Public pilot

Open **Field.arq → Site → Field readiness → Check public case**. The first run uses the bundled public files locally. The result must remain **blocked**. The [DGT parcel and historical CRUS geometry](0018-field.md) are public. The DXF outline, controls, building, restriction and return note are demonstrations. The original filenames, DGT attribution and licence details are in [RFC 0016](0016-geography.md) and [RFC 0018](0018-field.md).

Three of ten checks succeed. The count is diagnostic. Each check is required independently.

| Check | Public case |
| --- | --- |
| Original file fingerprints | All three match |
| Geometry replay | Reimport reproduces the stored geometry |
| Documented survey | Pending. Simulation |
| Plan edition | Pending. Historical 2015 layer |
| Limits and controls | Pending. 52.03343 m² disputed and P3 off by 0.4 m |
| Consistent zone and declarations | Pending. No candidate |
| Comparison | All 37 independent GIS results agree |
| Professional assessment | Pending. GIS calculation only |
| Surveyor declaration | Pending |
| Architect declaration | Pending |

Agreement includes reproducing failed field checks. The public case has no current municipal classification or verified professional sign-off. See [the calculation protocol](0019-validation.md). Do not change simulation flags, remove review notes or relax field tolerances to obtain a passing demo.

## Check a project locally

1. Obtain permission and keep private projects outside the repository. Prepare the [survey and control files](0018-field.md), confirm the frame, obtain a dated municipal extract and save the .arq project.
2. Use **External assessment → Export blank template**. An independent professional supplies their own figures, reference, method and day. Retain the completed JSON unchanged. The assessment date must be on or after acquisition. Verify identities, professional credentials, data authority, acquisition dates, other applicable restrictions and permissions separately.
3. Under **Verify original files**, select the original boundary, controls, zoning and assessment. Check readiness. Missing files, differences, an incomplete assessment, a returned record or a stale revision require follow-up. For a return, address the findings before starting the surveyor sequence again. For a stale assessment, obtain a new comparison on the current basis.
4. Only after the evidence checks pass can a surveyor record acceptance. Save the project. The architect opens the revised file and rechecks the same originals and assessment before making a separate declaration. Use different reviewer names. Save and recheck once more. A new return cancels both acceptances.
5. Export the Portuguese sheet or JSON summary. Both omit geometry, file names, reviewer names, free text and assessment values. They contain stable hashes and status metadata that can link records. Treat these reports as potentially sensitive. The full project and other planning exports contain private information.

Local declarations include the assessment digest. Existing unbound review entries remain visible but cannot complete this workflow. The assessment digest uses JSON reserialization in input key order. Editing the assessment or its key order changes the digest. The project basis excludes decision lines. A new project basis requires a matching assessment. The full revision includes the journal. These are consistency checks. An editable local journal cannot authenticate a person, establish a legal boundary or grant municipal approval. Even record-complete requires external verification.

## SDK and CLI

Use checkReadiness(source, compile, input), acceptanceEdit(source, compile, input, decision) and readinessHTML(report) from `@areabranca/arqon/readiness`. The inputs include a files map with boundary, controls and zones as name and bytes, and the parsed assessment JSON. Each original is limited to 1 MiB. The CLI reads explicit paths only. File names embedded in the project never choose a path. Geometric replay uses the recorded import format and compares ordered points within 1e-8 m per projected coordinate to absorb cross-engine projection rounding. File hashes must match byte for byte. Independently validate the cadastral reference, georeferencing, restrictions and professional identity.

```sh
node dist/sdk/readiness-cli.js examples/field.arq \
  --boundary examples/field.dxf \
  --controls examples/survey-controls.geojson \
  --zones examples/feira-crus-2015.geojson \
  --assessment examples/field.gis.json
```

The packaged executable is arqon-readiness. Append --html to print the Portuguese report. Exit 0 means the local record is complete. Exit 2 means blocked or waiting for a reviewer. Exit 1 means invalid input or execution failure. The public example intentionally returns 2. See [readiness tests](../tests/readiness.test.ts).

## Software release

Run `npm run setup` then `npm run verify:release` using the pinned CI Rust toolchain and wasm32-unknown-unknown target. CI also runs the native example. The release check tests the compiler, generated files, TypeScript, applications, CLI and temporary npm consumer. It requires the public case to remain blocked with exactly three passing checks. It compares release versions and lockfile CLI entries and prints artifact hashes. It does not publish.

The npm package enumerates public files under examples and validation. Review additions and edits to all packaged paths, especially existing fixtures, documentation and generated files. A clean checkout is recommended. Run npm pack to create a distribution archive after verification. The optional Python reproduction remains separate.
