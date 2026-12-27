# Arqon · 1.0.0-rc.18.1

by [Areabranca](https://areabranca.pt)

[![CI](https://github.com/areabranca/arqon/actions/workflows/test.yml/badge.svg)](https://github.com/areabranca/arqon/actions/workflows/test.yml)
[![npm rc](https://img.shields.io/npm/v/@areabranca/arqon/rc)](https://www.npmjs.com/package/@areabranca/arqon)

[Installation, SDK and release guide](docs/distribution.md) · [Node, Vite and React examples](https://github.com/areabranca/arqon/tree/main/integrations)

Arqon is an AI-first language for architecture projects. It is designed so that an assistant such as Codex can write, read, check and change a building as text, and an architect can review every step.

It is also the bridge between that text and the tools a studio already uses. IFC4 carries the approved model to Archicad, SketchUp and other BIM or 3D tools. A local IFC can come back as a reference, with selected walls and openings converted to `.arq`. ZWCAD supplies survey boundaries as DXF. The `.arq` file stays the source of truth.

[Studio demo](https://arqon-studio.areabranca.pt/) · [Studio specification](docs/studio.md) · [Project team guide](docs/users.md) · [Codex and AI](docs/codex.md) · [CAD exchange](docs/cad.md) · [Team projects](docs/studies.md) · [Language](rfcs/0021-language.md) · [Adjacent floors](rfcs/0039-adjacent.md) · [Whole building and visibility](rfcs/0040-building.md) · [Visual coordination](rfcs/0041-visual.md) · [Advanced geometry](rfcs/0042-forms.md) · [Construction detailing](rfcs/0043-detailing.md) · [Connections and fills](rfcs/0044-connections.md) · [Parametric authoring](rfcs/0045-parametric.md) · [Wall editing and checks](rfcs/0046-operation.md) · [Direct editing](rfcs/0047-viewport.md) · [Plan](PLAN.md) · [Roadmap](ROADMAP.md)

## An AI-first language

A drawing or a mesh is hard for an assistant to edit safely. Arqon makes the building something it can reason about:

| Design choice | What it gives the assistant |
| --- | --- |
| Plain text with one [small grammar](rfcs/edition-1.ebnf) | Expanded projects support up to 256 KiB of UTF-8 text |
| Named floors and elements, such as `Ground.East` | A change points at one element, not at coordinates on a sheet |
| Units on every length | No guessing between metres and millimetres |
| A strict compiler | Each error returns a line, a code and often a repair hint, so the assistant can correct its own draft |
| Intent instead of geometry | One line can declare a room, a circuit or a heating loop. The compiler derives walls, areas and pipe lengths |
| Read-only [MCP tools](docs/codex.md) and JSON schemas | Structured rooms, services, clashes and open items instead of a screenshot |
| Proposals bound to a revision | A person compares Original and Proposed before anything is saved |

The assistant drafts and proposes. A person decides.

## One source, many tools

| Tool | From Arqon | Into Arqon |
| --- | --- | --- |
| Archicad | IFC4 model | IFC exported from Archicad, as a reference. Selected walls and openings convert to `.arq` |
| SketchUp | IFC4 model, when the edition can import IFC | IFC exported from SketchUp, under the same limits |
| ZWCAD | IFC4 model, when the edition or an add-on can import IFC | DXF with one closed survey boundary |
| Codex and other assistants | Source, MCP results and diagnostics | A draft `.arq` or a proposal for review |

There is no native plugin. Arqon does not read or write DWG, SKP or Archicad project files, and it does not export building drawings as DXF. See [how elements map between formats](docs/cad.md#how-elements-map).

## Who does what

| Who | Uses Arqon to | Leaves to a person |
| --- | --- | --- |
| Architect | Author rooms, construction, materials and evidence | Design intent and issue |
| Codex | Generate a draft, read the model, validate a change, prepare quantities or licensing findings | Approval, save and professional judgement |
| Archicad | Document and coordinate the IFC snapshot | Native BIM editing of the issued model |
| SketchUp | Visualise the IFC snapshot in 3D | Presentation and visual studies |
| ZWCAD | Prepare a survey DXF boundary and 2D production drawings | The coordinated building source |

## Open Studio

Try the hosted demo: [https://arqon-studio.areabranca.pt/](https://arqon-studio.areabranca.pt/). Choose **Studios.arq**, **Team.arq**, **Physical.arq** or **Portugal.arq**. Switch the interface with **EN** and **PT**.

To run Studio locally, install Node 22.12 or newer, then:

```sh
npm run setup
npm run studio
```

Open the local URL printed in the terminal. Use a browser with WebGL 2. For an offline file, run `npm run build:studio` and open `studio/dist/Arqon-Studio.html`.

1. Choose **Studios.arq**.
2. Select **East** and set Width to `6`. Combined area changes from 31.5 m² to 35 m².
3. Undo, then **Save .arq**.

The [Studio guide](studio/README.md) covers editing, team files, IFC references and the other examples.

## How a project moves

| Step | What happens |
| --- | --- |
| Write | Architecture, structure and services live in named `.arq` source, in one file or in sibling parts |
| Reference | A local metric IFC can be aligned and reviewed beside the project |
| Compile | The Rust compiler checks syntax, units, references and geometry |
| Review | Studio shows plan, 3D, quantities, clashes, studies and declared findings |
| Propose | Codex returns a revision-bound change |
| Approve | A person compares Original and Proposed, then saves the `.arq` file |
| Derive | Quantity maps, licensing packs and IFC4 come from that approved source |
| Exchange | Archicad, SketchUp and ZWCAD receive the snapshot they can read |

A valid compile means the language checks passed. Licensing, structural safety and professional issue remain with a named person.

## Work with Codex

Codex can generate a draft `.arq`, read rooms, openings, clashes and findings, and propose a change against the current revision. It cannot approve, save or issue the project.

Two paths work today:

1. In Studio, open **AI**, copy the prompt, paste it into Codex, then paste the JSON reply back and preview it.
2. Connect the read-only MCP tools `read_project` and `propose_changes` to one complete `.arq` file.

Point MCP at a file the compiler can read on its own. Team projects that still contain `import` lines must be opened in Studio, or expanded first. The [Codex guide](docs/codex.md) has the setup, prompt patterns and language rules for assistants.

## Team files, studies and measurements

Open **Team.arq** or the five files in [examples/team](examples/team). **Project files** keeps architecture, structure, services and reusable components in sibling `.arq` files. `import "Structure.arq"` joins them for compile, 3D, quantities and export.

**Studies** records responsibilities, north, sun and shadows, and column compression from entered axial forces. **Measure** stores point-to-point checks on the 3D model. These studies help review. They do not certify structure or daylight. See [team projects](docs/studies.md), [team review](docs/team-review.md) and [measurements](docs/dimensions.md).

## Construction, quantities and IFC

Edition 1 still infers walls and slabs from rooms. Add `construction explicit` to describe spaces and physical construction independently. **Physical.arq** and **Envelope.arq** show that mode. **Quantities** reports slabs, envelopes and opening schedules.

Studio can open a local metric `.ifc` with **Open .arq / IFC**, align it, and convert selected walls and hosted openings into `.arq`. Unsupported reference products stay visible. Quantities and IFC export use authored geometry only.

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

Coordinates start at the south-west corner. X points east, Y north, Z up. Lengths accept m, cm and mm in whole millimetres. Compiled output uses metres and square metres.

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

Edition 1 is the current language. See the [language reference](rfcs/0021-language.md), [EBNF](rfcs/edition-1.ebnf) and [geometry notes](rfcs/0002-geometry.md). Assistants should follow the generation rules in [docs/codex.md](docs/codex.md).

## Quantities and licensing

**Takeoff** exports the quantity map from the compiled model. It includes the [tubes and cables](rfcs/0036-installation.md) of every point, declared or estimated. **Bill of quantities** counts sockets, switches, taps, sanitary ware, machines, doors and other equipment, and measures floors, tiles, tubes and cables. See [quantities](rfcs/0037-quantities.md). **Circuits** compares electrical circuits with the Portuguese rules for dwellings and suggests a separation. See [circuits](rfcs/0038-circuits.md). Example rates are fictional. Portuguese dwelling screens, parcel checks and field records prepare a licensing pack from declared evidence. Missing evidence stays missing. A professional reviews and submits the pack.

## Examples

| File | Use |
| --- | --- |
| [Studios.arq](examples/components.arq) | Two instances of one room |
| [Team.arq](examples/team/Main.arq) | Architecture, structure, services and a reusable bay |
| [Courtyard.arq](examples/courtyard.arq) | Named rooms, walls and openings |
| [Quinta.arq](examples/materials.arq) | Three storeys, materials and takeoff |
| [Physical.arq](examples/physical.arq) | Explicit walls, openings and slab |
| [Envelope.arq](examples/envelope.arq) | Multi-slab envelope and quantity schedule |
| [Coordination.arq](examples/coordination.arq) | Beam and duct clash |
| [Networks.arq](examples/networks.arq) | Water, drainage, gas, electricity and air conditioning with connections |
| [Points.arq](examples/points.arq) | Sockets, lights, KNX, sanitary fixtures and irrigation with circuits and pipes |
| [Systems.arq](examples/systems.arq) | Alarms, ethernet, fibre, sound, solar, hot water, heating and air conditioning |
| [Interiors.arq](examples/interiors.arq) | Suspended ceilings and underfloor heating, with voids and pipe lengths |
| [Circuits.arq](examples/circuits.arq) | A mixed electrical circuit to separate, with bathroom checks |
| [Shutters.arq](examples/shutters.arq) | Roller shutters, screens and blinds with boxes, motors and switches |
| [Sills.arq](examples/sills.arq) | Window and door sills with overhang, ears and stone quantities |
| [Slats.arq](examples/slats.arq) | Slat screens with a repeating rhythm, gaps and profile quantities |
| [Portugal.arq](examples/portugal.arq) | Accessibility pre-check |
| [Schependomlaan.arq](examples/schependomlaan.arq) | Residential spaces with an IFC reference |

## SDK

```ts
import { readFileSync } from 'node:fs'
import { Arqon } from '@areabranca/arqon'

const project = Arqon.project(readFileSync('examples/courtyard.arq', 'utf8'))
const result = project.validate()
if (result.success) {
  console.log(project.getRoom('Ground.Living')?.area) // 30
  console.log(project.measure('floorArea').value) // 68
} else {
  console.error(result.diagnostics)
}
```

The package is ESM and loads `arqon.wasm` beside the module. Query helpers live on `@areabranca/arqon`. Team projects use `compileProject`. The optional Vite plugin is on `@areabranca/arqon/vite`.

Contracts: [model schema](schema/model.schema.json) · [result schema](schema/result.schema.json) · [proposal schema](schema/changes.schema.json)

## Capabilities

| Area | Guide |
| --- | --- |
| Studio editing | [studio/README.md](studio/README.md) |
| Codex and AI | [docs/codex.md](docs/codex.md) |
| CAD, BIM and SketchUp | [docs/cad.md](docs/cad.md) |
| Team projects and studies | [docs/studies.md](docs/studies.md) |
| Language edition 1 | [rfcs/0021-language.md](rfcs/0021-language.md) |
| AI review and MCP | [rfcs/0009-review.md](rfcs/0009-review.md) |
| IFC4 export | [rfcs/0010-ifc.md](rfcs/0010-ifc.md) |
| Explicit construction | [rfcs/0025-construction.md](rfcs/0025-construction.md) |
| IFC reference and authoring | [rfcs/0029-user-ifc.md](rfcs/0029-user-ifc.md) |
| Portuguese licensing screens | [rfcs/0012-portugal.md](rfcs/0012-portugal.md) |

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
- `npm pack` builds the package. Then run `node dist/tools/check-package.js areabranca-arqon-1.0.0-rc.18.1.tgz`.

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
