# RFC 0012 · Portuguese licensing support

See [RFC 0013](0013-accessibility.md) for pack 0.2.0, including additional evidence expected in older projects.

## Scope and sources

PT.DL163.dwelling 0.1.0 is a national accessibility pre-check for explicitly declared new dwellings in Portugal. The example uses Santa Maria da Feira as project context. No municipal or land-use rule is implemented. Other interventions, rehabilitation, unusual openings, exceptions, transitional provisions and historical assessments need individual review.

The pilot uses the [Diário da República consolidated text](https://diariodarepublica.pt/dr/legislacao-consolidada/decreto-lei/2006-108253479) and [original publication of Decreto-Lei n.º 163/2006](https://diariodarepublica.pt/dr/detalhe/decreto-lei/163-2006-538624), checked on 24 December 2026. The effectiveFrom field refers to the [entry into force of the original decree](https://marcelorebelodesousa.arquivo.presidencia.pt//atualidade/toda-a-atualidade/2017/02/lei-da-acessibilidade-entrou-em-vigor-ha-10-anos/) on 8 February 2007. Review the applicable legal version for each project. This is a fixed snapshot.

| Annex reference | Pilot check | Evidence expected |
| --- | --- | --- |
| 3.3.2 | Horizontal circulation inside the dwelling, normally 1100 mm clear. A segment up to 1500 mm may use 900 mm if it has no lateral access to room doors. | One rectangular constant-width segment, transverse axis, deductions and detail reference. Declare lateral doors when relying on the exception. A modeled side door overrides a negative declaration. |
| 3.3.8 and 4.9.1 | Clear passage width at least 770 mm for covered openings. | Single-leaf door detail. Include leaf and stop in the total loss, using the 90° open position for hinged or pivot doors. |
| 3.3.8 and 4.9.2 | Clear passage height at least 2000 mm. | Height deduction from the opening down to the actual usable passage. |

Treat each check as conditional on the supplied data. Confirm passage continuity, full coverage, accurate measurements, projections, maneuvering areas, jamb depth, hardware, thresholds, other building requirements and local planning instruments separately. Do not divide a longer narrow corridor into artificial short segments. Arqon does not infer a permit decision or certify a project.

## Studio and evidence

Open Portugal.arq and choose PT. The example uses fictional detail references. Replace them with verified project details. Edit the project scope and element evidence in Studio or use one JSON object per dedicated comment line. Save the .arq file to retain the evidence. Ordinary Arqon compilation ignores these comments. The PT module rejects malformed or duplicated records.

```arq
// @pt {"country":"PT","municipality":"Santa Maria da Feira","scope":"new-dwelling"}
// @pt {"target":"Piso0.Corredor","kind":"corridor","across":"depth","lossMm":150,"lateralDoors":true,"reference":"A01"}
// @pt {"target":"Piso0.Entrada","kind":"single-door","lossMm":80,"headLossMm":50,"reference":"P01"}
```

For rooms, across selects width (X) or depth (Y). The other modeled dimension is used as the length. The total deduction includes relevant wall half-thicknesses, finishes and obstructions. All deductions are nonnegative whole millimetres. Zero is an explicit assumption. Missing deductions never default to zero. Use kind review for an element outside the simple checks.

Pass and fail apply only to individual dimensions. Missing indicates insufficient evidence. Review indicates a decision for a professional. Click an element to locate it, preview a suggested correction and inspect affected rooms or openings before approving. The suggestion holds the deductions constant. Recheck them after design changes. Shared or expression-linked dimensions may require a manual source change. Export a printable Portuguese HTML sheet or a machine-readable JSON report.

## SDK and tools

The optional versioned rule module ships under the core package subpath. No Portuguese rules are embedded in the Rust geometry compiler.

```ts
import { compile } from '@areabranca/arqon'
import { portugalReport, portugalHTML } from '@areabranca/arqon/rules/pt'

const report = await portugalReport(source, compile)
console.log(report.summary, report.revision)
const html = portugalHTML(report)
```

After building TypeScript, run `node dist/sdk/pt-cli.js examples/portugal.arq` or use the installed `arqon-pt project.arq` executable. Standard output is JSON. A successful process means a report was generated. Inspect its findings. Use the same source revision when reviewing proposals.

The read-only MCP read_project response includes portugal findings for annotated sources. Ask your client to propose a single correction through propose_changes using the supplied revision. Paste the resulting request into Studio’s AI tab, review the geometry and rerun PT. No AI provider or network access is required for the local rules.
