# Arqon by Areabranca

[![CI](https://github.com/areabranca/arqon/actions/workflows/test.yml/badge.svg)](https://github.com/areabranca/arqon/actions/workflows/test.yml)
[![npm rc](https://img.shields.io/npm/v/@areabranca/arqon/rc)](https://www.npmjs.com/package/@areabranca/arqon)

**Arqon is an AI-oriented language for architecture.** Architects work with Codex in a shared `.arq` file, the source of truth for the building across CAD and BIM tools. From that same revision, the architect can produce a bill of quantities, check planning rules and see how well the design meets the client’s brief. Arqon aims to reduce AI credit use by running these checks locally and reusing earlier proposals.

[Arqon website](https://arqon.areabranca.pt/) · [Open Studio](https://arqon-studio.areabranca.pt/) · [Documentation](https://github.com/areabranca/arqon/blob/main/docs/README.md) · [Examples](https://github.com/areabranca/arqon/tree/main/examples) · [Downloads](https://arqon.areabranca.pt/#extensions) · [Release history](https://github.com/areabranca/arqon/releases)

## Four primary goals

### 1. Design with Codex

Describe the client’s needs in plain language. [Codex](https://github.com/areabranca/arqon/blob/main/docs/codex.md) can read the current project, draft named rooms, walls and openings, compile the result and correct errors at the reported lines. In Studio, the architect compares the plans, 3D views and quantities before deciding which changes to keep.

> Widen the living room window to 3.60 m. Keep the existing columns in place. Show me which drawings, quantities and client requirements would change.

### 2. Keep one source of truth across CAD and BIM

A wall has a name, dimensions and materials in `.arq`. When the team needs a drawing or a model, [CAD and BIM exchange](https://github.com/areabranca/arqon/blob/main/docs/cad.md) carries a snapshot of the reviewed revision to the appropriate tool. Use IFC4 for coordination with Archicad and compatible BIM or 3D tools, and DXF for drawings in ZWCAD. Review incoming changes and bring accepted decisions back to the source. Editing an exported drawing does not update the project automatically.

### 3. Make everyday project checks easier for architects

| Question | What the architect can do in Studio |
| --- | --- |
| What do we need to measure and price? | Generate a [bill of quantities](https://github.com/areabranca/arqon/blob/main/docs/users.md), export CSV and identify items still missing a price. |
| Which rules apply to this design? | Review declared evidence against supported [Portuguese licensing checks](https://github.com/areabranca/arqon/blob/main/docs/licenciamento-pt.md) and [municipal planning rules](https://github.com/areabranca/arqon/blob/main/docs/pdm.md). Confirm applicability and exceptions with the responsible professional. |
| Does the design meet the client’s needs? | Compare [alternatives against the brief](https://github.com/areabranca/arqon/blob/main/docs/briefing.md), including room areas, circulation and furniture clearances. Keep unmet needs and missing evidence visible. |

### 4. Reduce the AI credits architects use throughout a project

Use Codex to explore design options. Arqon compiles each proposal, measures rooms, updates quantities and checks the brief and budget locally. For example, an architect can reopen a kitchen layout, check its cost and compare it in 3D without another model request. When the design needs a new idea, [refine the chosen alternative](https://github.com/areabranca/arqon/blob/main/docs/assistente-arquitetura.md#poupar-créditos-de-ia) with a focused edit.

## Supporting studies and visualisation

[Rendering](https://github.com/areabranca/arqon/blob/main/docs/generative.md), [sun and shadow studies](https://github.com/areabranca/arqon/blob/main/docs/studies.md), [waterproofing](https://github.com/areabranca/arqon/blob/main/docs/waterproofing.md), [drainage](https://github.com/areabranca/arqon/blob/main/docs/drainage.md) and [terrain modelling](https://github.com/areabranca/arqon/blob/main/docs/terrain.md) help the team examine specific design decisions. Lighting and sound insulation are also areas of interest. Detailed photometric and acoustic performance assessments currently require specialist tools.

## Try a project

Open **Studios.arq** in Studio. Select the room **East**, set its width to 6 m and press Enter. Check the combined area changes from 31.5 to 35 m², then use Undo. Switch between **EN** and **PT** or press **Alt+K** to find a tool.

### Compare tile layouts

For a material with a piece size such as `tile (600 mm, 1200 mm)`, open [Tile layout](https://github.com/areabranca/arqon/blob/main/docs/studio.md#adjusting-a-tile-layout) in Studio. Try 45° on the floor, then align it to an angled wall. Inspect the cuts in 3D and compare the order including the purchase margin. Wall finishes have independent angles on each interior elevation.

### Compare architectural alternatives with Codex

Open **DesignHouse.arq** and select **AI → Codex · Design alternatives**. Compare three studies of a house in Ovar with the original on a common scale. Check the client’s brief, the indicative budget, cut and fill, municipal findings and a window that overlaps a column. Select **B → Refinar B com Codex** and try the local example to enlarge the kitchen. Refine the result again to bring the estimate back under budget. Studio keeps the original, the selected design and each revision available for review.

Use **Editar programa** to prepare a new brief. The [design guide](https://github.com/areabranca/arqon/blob/main/docs/assistente-arquitetura.md) explains how to work offline or generate proposals with `npm run studio:codex`. Review the whole source before sharing it with an AI service.

### Portuguese planning studies

Try **PDM-Ovar.arq**. Under **Site** compare the project's floor area ratio target of 0.80 with the selected PDM limit of 0.70. This simulated house measures 240 m² on 324 m² of land. Its ratio of 0.741 meets the design target and exceeds that PDM reference. Open **PT → Prepare licensing documents** to see the same finding in the draft statement and area schedule.

The profiles cover selected residential categories in Santa Maria da Feira, Ovar, Vila Nova de Gaia and Porto. The reviewer supplies the mapped zone, measurement assumptions and applicable exceptions. The tool does not determine legal entitlement or structural safety.

### Widen a window while keeping its supports

Open **SupportImpact.arq** and select **AI → Structure · Change impact**. The wider window intersects the existing east column. Compare two positions for the same 3.60 m opening, inspect the beam and footing linked to the column, and download a proposal for review. The [structural change guide](https://github.com/areabranca/arqon/blob/main/docs/impacto-estrutural.md) explains how to repeat the comparison against the revision supplied to the engineer.

### Coordinate a structural reference

Open **Coordination.arq**, then **AI → IFC · Structural engineering coordination**. Load the sample [IFC](https://github.com/areabranca/arqon/blob/main/examples/engineering.ifc) and [calculation links](https://github.com/areabranca/arqon/blob/main/examples/engineering.csv). Check the shared origin and run the review. Locate the duct **Ground.Supply** at beam **Ground.B1** in 3D. Export the draft request and JSON for review. The [coordination guide](https://github.com/areabranca/arqon/blob/main/docs/coordination-ifc.md) explains the CSV, the geometry checks and their limits.

### Open Studio from another application

Append `?project=PDM-Gaia.arq` to a Studio URL to open a bundled example. The [project link guide](https://github.com/areabranca/arqon/blob/main/docs/studio-links.md) covers same-origin files, inline samples and temporary sessions. Use the local file picker for confidential projects.

## Quick start

### Compile a room with Node.js

Use Node.js 22.12 or newer with ES modules. The SDK includes its WebAssembly compiler and TypeScript declarations. No Rust toolchain is needed to use it.

```sh
npm install --save-exact @areabranca/arqon@rc
```

Save this as `room.mts`. A 4 m by 3 m studio gives 12 square metres.

```ts
import { compile, exportIFC } from '@areabranca/arqon'

const source: string = `building House {
  floor Ground {
    height 3 m
    room Studio { at (0 m,0 m) size (4 m,3 m) }
  }
}`
const result = compile(source)
if (!result.success) throw new Error(JSON.stringify(result.diagnostics))

const room = result.model.floors[0]?.rooms[0]
console.log(room?.area) // 12
const ifc = await exportIFC(result.model)
console.log(ifc.includes('IFCSPACE(')) // true
```

```sh
node --experimental-strip-types room.mts
```

For JavaScript, remove `: string`, save as `room.mjs` and run `node room.mjs`.
To validate a standalone project on disk, run `npx arqon-check house.arq`.
For a project with imports, use `compileProject` or open the project files together in Studio.

### Choose an integration

- **Node.js** — [Compile a file](https://github.com/areabranca/arqon/blob/main/integrations/node/check.mjs) and inspect diagnostics before using its model.
- **Vite** — [Configure the plugin](https://github.com/areabranca/arqon/blob/main/integrations/vite.config.js) to import a compiled model from an `.arq` file.
- **Browser and React** — [Display a model in plan and 3D](https://github.com/areabranca/arqon/tree/main/packages/viewer) with WebGL 2. See the [React lifecycle example](https://github.com/areabranca/arqon/blob/main/integrations/react/main.jsx).
- **AI tools** — [Connect the MCP server](https://github.com/areabranca/arqon/blob/main/docs/codex.md) to review changes before applying them.

## Browser viewer

Once both packages are public, install the matching pair. The viewer consumes a compiled model from Vite or your server.

```sh
npm install --save-exact @areabranca/arqon@1.0.0-rc.18.87 @areabranca/arqon-viewer@1.0.0-rc.18.87
```

## Working with the repository

- [Language and grammar](https://github.com/areabranca/arqon/blob/main/rfcs/0021-language.md) · [Edition 1 EBNF](https://github.com/areabranca/arqon/blob/main/rfcs/edition-1.ebnf) · [Model schema](https://github.com/areabranca/arqon/blob/main/schema/model.schema.json)
- [Studio deployment](https://github.com/areabranca/arqon/blob/main/docs/studio-deploy.md) · [SDK and distribution](https://github.com/areabranca/arqon/blob/main/docs/distribution.md) · [Development guides](https://github.com/areabranca/arqon/blob/main/docs/developers.md)
- [Roadmap](https://github.com/areabranca/arqon/blob/main/ROADMAP.md) · [Implementation plan](https://github.com/areabranca/arqon/blob/main/PLAN.md) · [Evidence and quality](https://github.com/areabranca/arqon/blob/main/docs/quality.md)

## npm security policy

Run `npm run setup` for a clean install. It audits the lockfile, including development dependencies, before running `npm ci --ignore-scripts`. CI uses the same command.

- `npm run audit:deps` reports all severities. High or critical findings, or a failed audit, stop setup.
- Use setup rather than a bare `npm ci` or `npm install`.
- Core and Studio production builds and the default npm prepack step repeat the audit. Tests can run offline after setup.

## Develop

Install Node 22.12+ and run `npm run setup`. The checked-in WASM binary supports TypeScript-only development without installing Rust.

- `npm run studio` starts the editor.
- `npm run typecheck` checks the SDK, viewer, tools, tests and fixture imports.
- `npm test` builds TypeScript and runs the regression suite.
- `npm start` serves the classic playground.
- `npm run standalone` writes `Arqon.html`.
- `npm pack` builds the package. Then run `node dist/tools/check-package.js areabranca-arqon-1.0.0-rc.18.87.tgz`.

For public model changes, edit `src/model.rs`, run `npm run generate`, and commit the generated contracts with the rebuilt WASM. Rust changes need Rust 1.85.0 and the `wasm32-unknown-unknown` target.

```sh
rustup target add wasm32-unknown-unknown
cargo run -- examples/courtyard.arq
npm run build
npm test
```

The native CLI exits 1 on language errors. Include a small example and regression test with proposed syntax changes.

## Licence

Copyright 2026 Arqon contributors. Licensed under the [Apache License, Version 2.0](https://github.com/areabranca/arqon/blob/main/LICENSE).

Third-party components retain their own licences. The offline playground includes Three.js under MIT.
