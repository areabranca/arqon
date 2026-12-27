# RFC 0015 · Santa Maria da Feira municipal pilot

The optional PT.SMF.2026 pack v0.1.0 uses the [published second revision of the PDM, Aviso 30853/2026/2](https://diariodarepublica.pt/dr/detalhe/aviso/30853-2026-1205178971), published 16 December 2026 and effective 17 December under article 129. Sources checked 24 December 2026. This is a fixed snapshot. Confirm the applicable version for each case.

## Start with the map

1. Locate the property on the [municipality's official plan sheets](https://cm-feira.pt/web/guest/pdm). Consult Planta de Ordenamento I for land classification and zoning. Check the other sheets, constraints, easements, previous decisions and applicable detailed instruments separately.
2. In Studio open **Site** and save a [parcel](0014-planning.md). Choose **Add PDM · Santa Maria da Feira**. Select simulation for hypothetical work. For a documented study record the sheet, consultation date and parcel identifier. Arqon only records the declaration. No address lookup, georeferencing, GIS intersection or parcel ownership verification occurs.
3. Choose the ordinary regime only for a single new house wholly in one supported zone, with no special conditions. Confirm the legal distinction between a lote and a parcela. Use special review for infill, consolidated frontages, earlier rights, mixed uses, complex street access or other uncertainty. Leave unknown fields blank.
4. Save the evidence, then save the .arq file. Recheck the map, edge order, façade, floor levels and exclusions after each revision. Export the Portuguese sheet or JSON alongside the exact source. The teal envelope still uses the project's own setbacks and height.

## Worked simulation

[Feira](../examples/feira.arq) and [Feira B](../examples/feira-revised.arq) use a fictional 18 × 18 m lot in low-density urban space. The selected public frontage is 18 m and the largest façade is declared at 12 m. The outer footprint measures 10 × 12 m. The upper floor changes from 10 × 12 to 8 × 12 m. No exclusions are claimed.

| Quantity | A | B |
| --- | ---: | ---: |
| Counted area | 240 m² | 216 m² |
| Project target at 0.80 | 259.2 m² | 259.2 m² |
| Article 45 reference at 0.70 × 324 | 226.8 m² | 226.8 m² |
| Utilization | 0.740741 | 0.666667 |
| Reference minus counted area | −13.2 m² | +10.8 m² |

The balance concerns a single index. A positive value cannot establish a right to build. Both studies are synthetic and await validation against a real surveyed parcel with a qualified designer.

## Rules and scope

These codes are internal to Arqon. The screening covers urban land for housing only.

| Code | Category | Article | Maximum utilization | Storey baseline |
| --- | --- | ---: | ---: | ---: |
| C1 | Central I | 36 | 1.40 | 7 |
| C2 | Central II | 37 | 1.30 | 6 |
| C3 | Central III | 38 | 1.00 | 4 |
| H1 | Housing I | 41 | 1.60 | 10 |
| H2 | Housing II | 42 | 1.30 | 6 |
| H3 | Housing III | 43 | 1.00 | 3 |
| BD | Low-density urban, single-family | 45 | 0.70 | 3 |

- For lots, test a minimum of 200 m² or 300 m² in BD. Frontage thresholds are 8 m for row houses, 11 m for semidetached and 18 m for detached houses. The user identifies one full straight edge adjoining public access, numbered from one, closing at the first vertex. Partial or multiple frontages require manual review.
- Article 30 adds a separate public-frontage check using the declared largest façade and a 3 m minimum. Narrow parcel cases go to review. Articles 30(4–5) and 45 give a general 70% coverage screen for ordinary non-lot parcels and 60% in BD. The pilot omits the general cap for lots.
- For article 30(7), aggregate modeled enclosed floor unions above and below the threshold, then subtract only documented eligible areas already included. Review covered parking, attic and low-headroom basement areas, balconies, public-use covered areas and technical services. An explicit zero confirms no deductions. A negative balance flags an excess. The floor areas are geometric estimates with the wall and space limitations in RFC 0014.
- Confirm the threshold coincides with the zero floor. Count modeled enclosed levels from there. A fourth H3 storey requires review of attic or recessed-floor conditions. Earlier commitments and consolidated areas need review under articles 8 and 31.
- The pilot does not check parking, road classifications, alignment, heritage, acoustic zoning, environmental overlays, other land uses, subdivisions, regional constraints, municipal procedures or remaining legal requirements. Never infer approval from a collection of numeric results.

## Reproduction and API

The one-line annotation accompanies the existing @parcel declaration. Both are comments for the Rust compiler.

```arq
// @pdm {"pack":"PT.SMF.2026","mode":"simulation","mapReference":"Hypothetical study","zone":"BD","context":"standard","land":"lot","form":"detached","publicEdge":1,"facadeM":12,"datumZero":true,"excludedM2":0}
```

Run `node dist/sdk/planning-cli.js examples/feira.arq` after building, or use `arqon-planning` after installation. The existing MCP read_project response exposes planning.municipal. Missing evidence remains missing, special conditions require review, and invalid or duplicate annotations produce errors. Untagged projects retain the existing checks.

```ts
import { compile } from '@areabranca/arqon'
import { planningReport } from '@areabranca/arqon/planning'
import { readPDM, pdmEdit } from '@areabranca/arqon/rules/pt/feira'

const report = await planningReport(source, compile)
console.log(report.municipal?.findings)
const evidence = readPDM(source)
if (evidence) {
  const edit = pdmEdit(source, { ...evidence, excludedM2: 0 })
  // Review the replacement and confirm the revised measurement before applying it.
}
```

Use pdmEdit(source, null) to remove the declaration. Each edit targets only the supplied source. The planning report binds results to the source revision. See [boundary and integration tests](../tests/feira.test.ts).
