# Arqon · 1.0.0-rc.9

by [Areabranca](https://areabranca.pt)

Arqon is the studio bridge language for architecture projects. Architects, specialty consultants, engineers and AI assistants work from one `.arq` source. Studio compiles that source, shows the building in plan and 3D, and derives quantity maps, licensing packs and CAD snapshots from the approved model.

SketchUp, Archicad and ZWCAD remain production and viewing tools. They receive snapshots. The `.arq` file stays the source of truth.

[Studio demo](https://arqon-studio.areabranca.pt/) · [Studio specification](docs/studio.md) · [Project team guide](docs/users.md) · [Codex and AI](docs/codex.md) · [CAD exchange](docs/cad.md) · [Language](rfcs/0021-language.md) · [Plan](PLAN.md) · [Roadmap](ROADMAP.md)

## Whole-storey wall reconciliation in RC.9

Open a local IFC, create a draft and select **Reconcile storey**. Preview all supported walls together, inspect blocked junctions and provisional height adjustments, then apply the reviewed subset with one undo step. Unresolved reference walls can be isolated in orange in 3D. [Workflow, SDK and independent measurements](rfcs/0031-storey.md).

## Model alignment and conflict resolution in RC.8

Open an IFC and preview its wall axes, quarter-turn rotation and X/Y/Z offsets. Convert up to 20 compatible walls together. Compare a revision against the attached file and decide per host whether to keep local geometry or use the incoming dimensions. [Try the two-wall example](rfcs/0030-alignment.md).

## Open your own IFC in RC.7

In Studio choose **Open .arq / IFC** and select a local metric IFC. Start an empty draft from its levels or map the storeys to an existing explicit project. Convert selected walls and hosted openings. Reopen the original after reloading to compare a revision by GlobalId. [Workflow, supported geometry and limits](rfcs/0029-user-ifc.md).

## Selective IFC authoring in RC.6

Open **Schependomlaan.arq**. Click a wall, door or window or use **Author IFC** to search the reference. Review a proposed conversion, apply it as one undoable edit and export authored products with their original GlobalIds. [Follow the two-host example](rfcs/0028-selective.md). This pilot uses a bundled IFC reference.

## Opening families and IFC context in RC.5

Open **Schependomlaan.arq** to see 100 authored spaces with a reference of 2,024 original IFC products. Select **L0** and **Cutaway** for interior walls. The reference stays outside authored quantities and export. Open **Envelope.arq → Quantities → Opening schedule** for single and double families. [Reference scope, schedule conventions and FreeCAD verification](rfcs/0027-openings.md).

## Building envelope in RC.4

Open **Envelope.arq** and select **Quantities** to compare declared floor outlines, room areas, slab voids and wall layers. Download the schedule and export IFC to [repeat the geometry checks](rfcs/0026-envelope.md). The example uses simulated planning data for Santa Maria da Feira.

## Physical construction in RC.3

Open **Physical.arq** for a layered two-room example. **Hosts.arq** and **Panel.arq** reconstruct measured wall and slab geometry. **Schependomlaan.arq** keeps 100 room outlines independent of construction. [Geometry rules, migration and checks](rfcs/0025-construction.md).

## Open Studio

Try the hosted demo with the example projects: [https://arqon-studio.areabranca.pt/](https://arqon-studio.areabranca.pt/). Choose a project such as **Studios.arq**, **Courtyard.arq** or **Portugal.arq** from the project menu.

To run Studio locally, install Node 22.12 or newer, then:

```sh
npm run setup
npm run studio
```

Open the local URL printed in the terminal. Use a browser with WebGL 2. For an offline file, run `npm run build:studio` and open `studio/dist/Arqon-Studio.html`.

1. Choose **Studios.arq**.
2. Select **East** and set Width to `6`. Combined area changes from 31.5 m² to 35 m².
3. Undo, then **Save .arq**.

The [Studio guide](studio/README.md) covers placement, room handles, drafts and the other example projects. The older playground remains available with `npm start` at http://127.0.0.1:4173.

## How the studio uses Arqon

| Step | What happens |
| --- | --- |
| Write | Architecture, structure and services live in named `.arq` source |
| Compile | The Rust compiler checks syntax, units, references and geometry |
| Review | Studio shows plan, 3D, takeoff, clashes and declared findings |
| Propose | Codex or another assistant returns a revision-bound change |
| Approve | A person compares Original and Proposed, then saves the `.arq` file |
| Derive | Quantity maps, licensing packs and IFC4 come from that approved source |

A valid compile means the language checks passed. It does not license the project or certify it for construction. A person remains responsible for approval and issue.

## Language

```arq
building Studio {
  floor Ground {
    height 2.8 m
    room Office {
      at (0 m, 0 m)
      size (4 m, 350 cm)
      min_area 12 m2
    }
  }
}
```

Coordinates start at the south-west corner. X points east, Y north, Z up. Lengths accept m, cm and mm in whole millimetres. Compiled output uses metres and square metres. Areas follow the room boundary and do not deduct walls or stairs.

```arq
height 2.8 m
thickness 150 mm
room Living { at (0 m, 0 m) size (6 m, 5 m) }
room Kitchen { at east Living size (4 m, 5 m) }
wall Partition { side Living east }
wall Front { side Living south }
door Passage { host Partition offset 2 m width 1 m height 2.1 m }
window Bay { host Front offset 1 m width 3 m height 1.6 m sill 80 cm }
```

Edition 1 is the current language. Existing projects can stay unmarked. See the [language reference](rfcs/0021-language.md), [EBNF](rfcs/edition-1.ebnf) and [geometry notes](rfcs/0002-geometry.md).

## Review an AI proposal

Open **AI** in Studio. Preview a local example, or copy a prompt into Codex and paste the JSON reply back. Studio recompiles the proposal against the current revision. Approve only after checking geometry and quantities.

Codex can also call the read-only MCP tools `read_project` and `propose_changes`. Those tools never write the file. See [docs/codex.md](docs/codex.md).

## Quantities and licensing

**Takeoff** exports the quantity map from the compiled model: room areas, walls, finishes, materials, openings and optional prices. Example rates are fictional.

Portuguese dwelling screens, parcel checks and field records prepare a licensing pack from declared evidence. Missing evidence stays missing. A professional reviews and submits the pack. Start with **Portugal.arq**, **Accessibility.arq** or **Parcel.arq**.

## CAD and BIM

Export **IFC** from an approved model. Archicad is the BIM target. SketchUp can import that IFC when the edition includes an importer. ZWCAD can prepare a survey DXF boundary for Studio **Site**. Arqon does not import SKP, Archicad or DWG files, and it does not export building DWG/DXF.

See [docs/cad.md](docs/cad.md).

## Examples

| File | Use |
| --- | --- |
| [Studios.arq](examples/components.arq) | Two instances of one room |
| [Courtyard.arq](examples/courtyard.arq) | Named rooms, walls and openings |
| [Quinta.arq](examples/materials.arq) | Three storeys, materials and takeoff |
| [Coordination.arq](examples/coordination.arq) | Beam and duct clash |
| [Portugal.arq](examples/portugal.arq) | Accessibility pre-check |
| [Schependomlaan.arq](examples/schependomlaan.arq) | Residential space comparison |

## SDK

```ts
import { readFileSync } from 'node:fs'
import { Arqon } from '@arqon/core'

const project = Arqon.project(readFileSync('examples/courtyard.arq', 'utf8'))
const result = project.validate()
if (result.success) {
  console.log(project.getRoom('Ground.Living')?.area) // 30
  console.log(project.measure('floorArea').value) // 68
} else {
  console.error(result.diagnostics)
}
```

The package is ESM and loads `arqon.wasm` beside the module. Query helpers live on `@arqon/core`. Units that skip WASM are on `@arqon/core/units`. JSON guards are on `@arqon/core/validate`. The optional Vite plugin is on `@arqon/core/vite`.

Contracts: [model schema](schema/model.schema.json) · [result schema](schema/result.schema.json) · [proposal schema](schema/changes.schema.json) · [RFC 0004](rfcs/0004-contracts.md)

## Capabilities

| Area | Guide |
| --- | --- |
| Studio editing | [studio/README.md](studio/README.md) |
| Language edition 1 | [rfcs/0021-language.md](rfcs/0021-language.md) |
| AI review and MCP | [rfcs/0009-review.md](rfcs/0009-review.md) |
| IFC4 export | [rfcs/0010-ifc.md](rfcs/0010-ifc.md) |
| Coordination | [rfcs/0011-coordination.md](rfcs/0011-coordination.md) |
| Portuguese licensing screens | [rfcs/0012-portugal.md](rfcs/0012-portugal.md) |
| Parcel and municipal studies | [rfcs/0014-planning.md](rfcs/0014-planning.md) |
| Materials and quantities | [rfcs/0003-materials.md](rfcs/0003-materials.md) |
| Release candidate checks | [rfcs/0023-release-candidate.md](rfcs/0023-release-candidate.md) |
| Residential evaluation | [rfcs/0024-residential.md](rfcs/0024-residential.md) |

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
- `npm pack` builds the package. Then run `node dist/tools/check-package.js arqon-core-1.0.0-rc.9.tgz`.

For public model changes, edit `src/model.rs`, run `npm run generate`, and commit the generated contracts with the rebuilt WASM. Rust changes need Rust 1.85.0 and the `wasm32-unknown-unknown` target.

```sh
rustup target add wasm32-unknown-unknown
cargo run -- examples/courtyard.arq
npm run build
npm test
```

The native CLI exits 1 on language errors. Include a small example and regression test with proposed syntax changes.

## Licence

Copyright 2026 Arqon contributors. Licensed under the [Apache License, Version 2.0](LICENSE).

Third-party components retain their own licences. The offline playground includes Three.js under MIT.
