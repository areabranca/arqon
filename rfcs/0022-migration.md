# Moving from v0.9.8 to v0.9.9

## First project

Open the standalone Studio HTML. Choose Studios.arq and select **Check source** in the status bar. Confirm the implicit edition and inspect the two rooms. Select **Pin language edition**, close the dialog and save a separate file. Reopen it and confirm the explicit edition. Undo before reopening if you want to revert the insertion in the editor.

Pinning is optional. It adds a single comment, preserves the existing source body and verifies that the compiled model is unchanged. An existing valid marker is idempotent. Inspect any old standalone comment starting with the word @arqon because it now has reserved meaning. Never relabel a future file to bypass an edition error.

A new marker changes the revision. Regenerate proposals and external assessments. Keep projects with an existing @fieldReview journal unmarked if they were unmarked before. The migration helper refuses to change them. Preserve your original file and review records.

## From a source checkout

Use Node 22.12 or newer, npm and the Rust toolchain with wasm32-unknown-unknown. Run from the repository root.

```sh
npm run setup
npm run build
node dist/sdk/language-cli.js examples/components.arq
node dist/sdk/language-cli.js examples/components.arq --pin copy.arq
npm run check:compat
npm run benchmark
npm run verify:release
```

With the package installed, use `npx arqon-check project.arq --pin copy.arq`. Output is exclusive. Exit 0 means success, 1 means usage, I/O or migration failure and 2 means invalid source. The JSON report includes line numbers and repair hints.

## Integrating TypeScript

```ts
import { checkSource, parseChangeRequest, reviewChanges } from '@areabranca/arqon'

export async function preview(source: string, proposal: unknown) {
  const report = await checkSource(source)
  if (!report.valid) return report.diagnostics
  const request = parseChangeRequest(proposal)
  return reviewChanges(source, request)
}
```

Catch exceptions from invalid proposals. Only present successful previews for acceptance. In a browser use a bundler such as Vite for the dynamically loaded site dependencies and a secure context for revision checks. The low-level compile API continues to load independently.

## Compatibility evidence

The fixture manifest records v0.9.8 commit 5b6efa0 and the previous WASM digest. It hashes JSON serialization of each compiled model and generated ID collection, including order. One library fragment uses the wrapper recorded in the manifest. The compatibility runner checks all 17 cases, compares native and WebAssembly results and repeats 16 after pinning. Field.arq remains unchanged. Investigate any drift before replacing a baseline. This corpus covers the shipped examples and cannot establish compatibility for every external project.

Local reference run on Node 24.24.0, AMD EPYC 9V74, three warmups and 25 measured runs per size. Times include warm WASM compilation and JSON decoding. Validation, cold startup, rendering and field checks are excluded.

| Floors | Rooms | Source bytes | Median ms | p95 ms |
| --- | --- | --- | --- | --- |
| 1 | 10 | 461 | 0.559 | 0.682 |
| 4 | 100 | 4250 | 3.670 | 5.715 |
| 10 | 500 | 21120 | 18.273 | 24.704 |
| 20 | 1000 | 42220 | 34.592 | 42.305 |

## Before v1.0

For the release candidate, freeze edition 1, model 4, ID generation, SDK exports and proposal format 1 against a clean installation. Review the grammar against external projects and test cold browser performance. Proposed 1.x policy keeps these contracts readable, documents additive changes and requires a new edition or major version with a migration path for incompatible changes. This alpha has no final stability guarantee.

Keep professional sign-off pending until an authorized project has an independent survey, current matching municipal evidence and professional assessment. Record drawing, quantity and IFC discrepancies as regression cases. See [field readiness](0020-readiness.md).
