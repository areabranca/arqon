# Arqon · 1.0.0-rc.2

by [Areabranca](https://areabranca.pt)

Describe a building in text and inspect the compiled rooms in 3D. The Rust compiler runs natively and as WebAssembly. The Three.js playground is a separate consumer of its JSON result.

[Implementation plan](PLAN.md) · [Roadmap](ROADMAP.md)

## Start here

Arqon is the studio bridge language. Architecture, specialties, engineering and AI work from one `.arq` source. Studio validates that source. Quantity maps, licensing packs and CAD snapshots are derived from the approved model.

- [Studio bridge language](docs/studio.md): roles, source of truth, AI, quantities, licensing and tool boundaries.
- [Project team guide](docs/users.md): open Studio, edit a room, review a proposal and save the `.arq` file.
- [Codex and AI](docs/codex.md): connect the read-only MCP server, or paste a Studio prompt and review the JSON reply.
- [Archicad, SketchUp and ZWCAD](docs/cad.md): export IFC4, import a ZWCAD survey DXF, and see what does not round-trip.

A person approves every AI proposal in Studio before the file is saved.

## Residential evaluation

In Studio choose **Schependomlaan.arq → Compare IFC spaces**. Review 100 rooms on four levels and save their comparison with an Archicad IFC schedule. The 5 mm outlines and generated slabs are illustrative. [Evaluation, source credits, limitations and reproduction](rfcs/0024-residential.md).

## Release candidate

[Try an AI edit and export IFC](rfcs/0023-release-candidate.md) · [Review the frozen contracts](fixtures/compatibility/edition-1.json)

Run `npm run setup` and `npm run release:bundle` from a checkout for a verified local package, offline Studio, WASM and checksums. The public professional pilot remains pending.

## Edition 1

Open **Check source** in Studio or run `node dist/sdk/language-cli.js examples/components.arq` after building. Existing projects can stay unmarked. The SDK supports optional edition pinning, diagnostic hints, a shared AI proposal schema and compatibility checks against 0.9.8.

[Language reference](rfcs/0021-language.md) · [EBNF](rfcs/edition-1.ebnf) · [Migration and benchmarks](rfcs/0022-migration.md) · [Proposal schema](schema/changes.schema.json)

## Arqon Studio

Run `npm run setup` and `npm run studio` with Node 22.12+. Open the local Vite URL. Select East_View in the 3D model or Explorer, jump to its instance or shared definition, and edit the source. Save a local .arq file with Ctrl/Cmd+S. The browser handles editing and compilation locally.

Run `npm run build:studio` for the static app and self-contained `studio/dist/Arqon-Studio.html`. See the [Studio guide](studio/README.md) for placement, navigation and draft recovery.

## Field readiness in v0.9.8

Choose **Field.arq → Site → Check public case**. Recheck original files and professional declarations, then export a summary without coordinates or names. The public case remains blocked by design. [Readiness protocol and CLI](rfcs/0020-readiness.md). Run `npm run verify:release` to check the software distribution.

## Independent calculation checks in v0.9.7

Open **Field.arq → Site → Run independent GIS checks**. Compare 37 results, inspect disputed polygons and export an assessment template. The public parcel and historical layer are real. Survey observations are simulated. [Reproduction, limits and CLI](rfcs/0019-validation.md).

## Geographic evidence in v0.9.6

Open **Field.arq → Site**. Compare a synthetic DXF survey with real DGT cadastral and historical CRUS geometry. Inspect the edition conflict and record a review decision. [Workflow, SDK and source attribution](rfcs/0018-field.md).

## Survey reconciliation in v0.9.5

Open **Survey.arq** and **Survey-B.arq** in **Site**. Compare the public DGT outline with simulated surveys and test zoning. Inspect controls, restriction areas and split zones, then export a Portuguese report. [Import instructions and limits](rfcs/0017-survey.md).

## Geographic studies in v0.9.4

Open **Cadastro.arq** in **Site** to compare a public DGT cadastral polygon with its published area, view municipal sheet 153-2 and intersect a synthetic restriction. Import and export GeoJSON, or work offline with local PT-TM06 coordinates. The building and restriction are illustrative. See [the workflow, data attribution and precision limits](rfcs/0016-geography.md).

## Municipal PDM pilot in v0.9.3

Compare **Feira.arq** and **Feira-B.arq** in **Site**. The first design fits its project target but exceeds the low-density utilization limit. Inspect the municipal findings, edit the declared zoning and export a Portuguese report. The pilot requires manual map verification. See [the scope, official sources and worked example](rfcs/0015-feira.md).

## Parcel planning in v0.9.2

Compare **Parcel.arq** and **Parcel-B.arq** in **Site**. Inspect the 3D setback envelope and review the footprint, floor area, weighted impermeability, height and storeys. Edit the assumptions and export a Portuguese sheet or JSON. See [the worked example, scope and SDK](rfcs/0014-planning.md).

## Portuguese accessibility pilot in v0.9.1

Open **Accessibility.arq** to check an entrance, kitchen and internal stair. The two-storey study demonstrates separate counter clearance and turning space checks. See [measurements and limitations](rfcs/0013-accessibility.md).

Select **Portugal.arq** and the **PT** tab. Inspect the corridor and door findings, preview corrections, and export a printable report in Portuguese or a JSON report. Save the .arq source to keep the declared evidence.

See [scope, legal sources and SDK](rfcs/0012-portugal.md). The national pilot screens selected dimensions for new dwellings. Municipal planning and the final assessment remain with the project team.

## Coordination in v0.8

Select **Coordination.arq** and open the AI tab. Toggle discipline layers, locate the beam and duct clash, and use **Preview route**. Compare the original with the proposed 2.7 m elevation. Approve, undo or export the result as IFC4.

The [coordination guide](rfcs/0011-coordination.md) covers the syntax, SDK, MCP tools, BCF workflow and limits of the straight-run solver.

## IFC4 export in v0.7

Choose **IFC** in Studio to download the whole building. Use `await exportIFC(model)` with a successful compilation or run `node dist/sdk/ifc-cli.js examples/components.arq Studios.ifc` after building TypeScript.

See [IFC mapping, stable identifiers and limitations](rfcs/0010-ifc.md), the [CAD exchange guide](docs/cad.md) and the [optional IDS and BCF checker](exchange/check.py). Keep the .arq project for editing.

## AI-assisted editing in v0.6

Open **AI** in Studio and preview the example. Compare the original and proposed models, inspect the quantity changes and approve or reject the source edits. Try Courtyard.arq to move a partition. Use your own AI client through the optional read-only MCP server or copy a project prompt and paste back a JSON proposal.

See [review examples, MCP setup and SDK](rfcs/0009-review.md) and the [Codex guide](docs/codex.md). Local commands work offline. Free-form requests require an external assistant.

## Room edits in v0.5.1

Select East in Studios.arq. Change its dimensions in Properties, or choose **Edit room** and drag the handles in 3D or plan. The editor validates each proposed change before committing it to source. Undo and redo treat one drag or form submission as a single operation.

The SDK exposes the same operation for integrations.

```ts
import { proposeRoomEdit } from '@arqon/core'

const proposal = proposeRoomEdit(source, 'Ground.East', { width: 6, depth: 4 })
console.log(proposal.model.building, proposal.source)
```

The function returns a candidate source, ordered text edits and a compiled IR 4 model. It throws for invalid geometry or unsupported fields and leaves the original source untouched. See [RFC 0008](rfcs/0008-room-edits.md) for precise behavior.

## Classic playground

With Node 22.12 or newer, run `npm run setup` and `npm start`. Visit http://127.0.0.1:4173. The compiled WASM is included. Drag to orbit, scroll to zoom and select a room. The default [Studios](examples/components.arq) example contains two instances of one room. Switch to [Quinta](examples/materials.arq) for the three-storey building. Each example keeps its draft until the page closes. Toggle Above ground to include the basement. Explode reveals all three levels. Click the angled window to inspect it. Select a floor for a room list, or use Explode and Transparent with All floors. Reset restores the example. Use Save .arq and Open to keep edits locally. Toggle Floor plan for a north-up section or Cutaway to lower the display height. Click a wall, floor or frame to inspect it. Run `npm run standalone` to generate an offline Arqon.html.

## Reusable rooms

Change East’s width from 5 m to 6 m in the playground. Its north window grows from 3.8 m to 4.8 m while West stays at 14 m². Edit the shared depth instead to change both rooms.

```arq
building GardenStudios {
  component Studio {
    size (4 m, 3.5 m)
    window View {
      side north offset 600 mm
      width self.width - 1.2 m height 1.6 m sill 0.8 m
    }
  }
  floor Ground {
    height 2.8 m
    instance West of Studio { at (0 m, 0 m) }
    instance East of Studio { at (6 m, 0 m) width 5 m }
  }
}
```

The SDK can use `getRoom('Ground.East')` and `getWall('Ground.East_north')`. Look for `East_View` in Takeoff. In the Vite fixture, choose **studios.arq** and edit that file on disk. The compiler expands each rectangular instance into ordinary IR 4 elements. See [RFC 0007](rfcs/0007-components.md) for placement, local IDs and limitations.

## Architectural details

Open **Takeoff** and select an opening ID to locate it on its floor. Switch between plan and 3D. Enable **Roof** on the top floor or choose **@roof** in the schedule. **Details CSV** exports the selected scope separately from the priced materials.

```arq
building Studio {
  floor Ground {
    height 3 m
    room Office { at (0 m, 0 m) size (6 m, 4 m) }
    wall Front { side Office south }
    door Entry { host Front offset 0.4 m width 1 m height 2.1 m swing left }
    window View { host Front offset 2 m width 3 m height 1.5 m sill 0.8 m frame 65 mm }
    roof flat thickness 200 mm
  }
}
```

Use `detailSchedule(model)` from `@arqon/core` or `@arqon/core/project` for the same measurements. See [RFC 0006](rfcs/0006-details.md) for hinge direction, frame calculations and optional IR 4 fields. Update strict validators before exchanging files that use these details.

## Materials and quantities

Click **Takeoff** for the selected level or whole building, including hidden floors. Export CSV for individual wall and surface records. In Quinta, change the Oak price from 48 to 50 EUR/m2 and compare the totals. Select a wall for its layer sequence. **Ceilings** projects ceiling finishes onto the plan and omits the stair treads.

The [materials RFC](rfcs/0003-materials.md) covers the grammar, units and exclusions. Example rates are fictional. The [studio library](examples/studio-library.arq) can be prepended to other projects. The sample project already includes those definitions.

## Language

See [RFC 0002](rfcs/0002-geometry.md) for polygon syntax, wall intersections, IR 4 fields and limitations.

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

One building, one or more floors, positive height and spaces or independent walls in the order shown. The minimum area constraint is optional. Identifiers start with an ASCII letter followed by letters, digits or underscores. Use // for line comments. Lengths accept m, cm and mm in whole millimetres up to 100 km magnitude. Area uses m2 or m². Coordinates start at the southwest corner, X east and Y north. Touching edges are allowed. Areas follow the room boundary without wall or stair deductions.

## Walls and openings

After floor height, set an optional default thickness (default 150 mm). Declare all rooms first, then name wall segments, then add doors or windows. For example, inside a floor:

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

- Relative placement uses east, west, north or south of a previously declared room. The other axis aligns at the lower coordinate.
- Walls follow room centreline boundaries. A shared segment has one ID and two sides. When a side is split, use e.g. `wall Study { side Living north at 2 m }` to pick a point on the side. The start is included and the end excluded.
- Side positions start at the west or south end of the room side. Opening offsets measure from the west or south end of the selected segment to the first jamb. Leave half a wall thickness at both ends. Each segment must exceed the thickness. Overlapping horizontal spans are rejected even if heights differ.
- Each floor contains walls with sides, openings and solid rectangles in elevation. For a solid rectangle, subtract wall.start from each endpoint to obtain distances along the wall from its first point. Use explicit wall names for persistent references. Derived IDs may change when room names or topology change.
- The floor plan cuts at the lower of 1.2 m and 70% of the storey height. Cutaway clips at 40%. Frames and glazing are indicative. Detailed door hardware, IFC import, engineering and code checks are outside this alpha. Very close detached walls can intersect.

## SDK

```js
import { compile } from '@arqon/core'
import { readFileSync } from 'node:fs'
const result = compile(readFileSync('examples/courtyard.arq', 'utf8'))
console.log(result.success ? result.model.floors[0]?.rooms : result.diagnostics)
```

ES modules with top-level await. Serve arqon.wasm beside index.js. The JS wrapper accepts up to 64 KiB. The public contract lives in src/model.rs. TypeScript emits declarations alongside the SDK in dist/sdk. The compiler reports the first error at the current token. Output lengths are metres and areas square metres.

## Query a project

```ts
import { readFileSync } from 'node:fs'
import { Arqon, meters, millimeters, multiply } from '@arqon/core'

const project = Arqon.project(readFileSync('examples/courtyard.arq', 'utf8'))
const result = project.validate()
if (result.success) {
  console.log(project.getRoom('Ground.Living')?.area) // 30
  console.log(project.getWall('Ground.Link')?.openings[0]?.id) // D2
  console.log(project.query('room', 'Ground').length) // 4
  console.log(project.measure('floorArea').value) // 68
  console.log(project.dependencies('Ground.Link')) // Living, Kitchen and D2
} else {
  console.error(result.diagnostics)
}

const area = multiply(meters(5), millimeters(4000)) // 20 m²
console.log(multiply(area, meters(0.2))) // { unit: 'm3', value: 4 }
```

Each project compiles once. Returned records are copies. Create a new project after source changes. Invalid language input produces diagnostics through `validate()` and throws `ProjectError` on inspection. The compiler's input type and size limits still apply.

- Use `Floor.localName` for lookups. Missing IDs return undefined. `getRoom` includes terraces and pools. Generated wall IDs may contain dots and can change after geometry edits.
- Query `floor`, `room`, `terrace`, `pool`, `wall`, `door`, `window` or `stair`. Query and measure accept an optional floor name. Unknown floors throw RangeError.
- `floorArea` sums room polygon areas, including basements by default. It excludes terraces and pools and makes no wall or stair deductions. Regulatory area definitions may differ.
- `dependencies` accepts a room or wall ID and throws RangeError for unknown IDs. It returns direct compiled relationships such as boundary walls, adjacent rooms, openings and materials. Source expression dependencies are unavailable.
- Import the factories and `multiply` from `@arqon/core/units` to skip loading WASM. Lengths normalize to metres. Products support length × length and area × length in either order. These helpers use finite JavaScript numbers. The compiler separately enforces .arq precision.

## Validate imported JSON

```ts
import { isModel, isResult } from '@arqon/core/validate'

export function inspect(value: unknown) {
  if (isModel(value)) return value.floors
  if (isResult(value)) return value.success ? value.model.floors : value.diagnostics
  throw new TypeError('Expected an Arqon IR 4 model or compiler result')
}
```

These optional guards check JSON structure. To check syntax, dimensions, references and geometry, call compile on the original .arq text. For other languages use the [model schema](schema/model.schema.json) or [compiler result schema](schema/result.schema.json). See [RFC 0004](rfcs/0004-contracts.md).

## Typed .arq imports

The optional Vite plugin compiles `.arq` files during the build. The browser can query the baked model without loading WebAssembly. Core-only consumers do not need Vite.

```ts
import { arqon } from '@arqon/core/vite'

export default { plugins: [arqon()] }
```

```ts
import courtyard from './courtyard.arq'

console.log(courtyard.getRoom('Ground.Living')?.area)
console.log(courtyard.project.measure('floorArea').value)
```

Per-file declarations sit beside each fixture `.arq` source. Run `npm run generate:arq` after a source change, or `npm run check:arq` to detect drift. See [RFC 0005](rfcs/0005-vite.md). The fixture lives in [fixtures/vite](fixtures/vite). Run `npm run dev:vite` and edit `fixtures/vite/courtyard.arq`. An invalid edit keeps the last valid preview marked stale. Production builds fail on invalid input.

## npm security policy

Run `npm run setup` for a clean install. It audits the lockfile, including development dependencies, before running `npm ci --ignore-scripts`. CI uses the same command. Keep the lockfile under version control and review changes before installing.

- `npm run audit:deps` reports all severities. High or critical findings, or a failed audit, stop setup.
- Use setup rather than a bare `npm ci` or `npm install`. Those commands write `node_modules` before any repository script can run, and dependency install scripts still execute unless `--ignore-scripts` is set.
- Core and Studio production builds and the default npm prepack step repeat the audit. Tests can run offline after setup. If an audit fails, check registry connectivity or update the affected dependency and review the lockfile diff before retrying.

## Develop

Install Node 22.12+ and run `npm run setup`. The checked-in WASM binary supports TypeScript-only development without installing Rust.

- `npm run typecheck` checks the SDK, viewer, tools, runtime tests, fixture imports and positive and negative type examples.
- `npm test` builds TypeScript and runs the compiler, project and Vite regression suite.
- `npm start` builds and serves the playground locally.
- `npm run dev:vite` serves the typed Courtyard fixture.
- `npm run standalone` creates a self-contained Arqon.html.
- `npm pack` builds the ESM package with generated declarations and WASM. Run `node dist/tools/check-package.js arqon-core-1.0.0-rc.2.tgz` to validate it from a temporary consumer project.

For changes to the public model, edit src/model.rs. Run `npm run generate` to update sdk/model.ts and schema/\*.json, and `npm run check:generated` to detect drift. Commit those files alongside the regenerated WASM.

For Rust changes use Rust 1.85.0 with rustup and rebuild before testing:

```sh
rustup target add wasm32-unknown-unknown
cargo run -- examples/courtyard.arq
npm run build
npm test
npm pack
```

The native CLI exits 1 on language errors. Rebuild WASM before committing compiler changes. Include a small example and regression test with proposed syntax changes. The language changes and migration steps are documented in [RFC 0001](rfcs/0001-storeys.md).

## TypeScript boundary

`sdk/index.ts` exports the same synchronous compile function after module initialization. The browser and Node share `sdk/runtime.ts`. The Three.js viewer receives a compiler function through mount and is excluded from the SDK package. Consumers should import from @arqon/core. For a direct browser deployment serve the entire dist/sdk directory, including runtime.js and arqon.wasm.

TypeScript checks application code and the result union. Rust validates .arq text at runtime. The generated TypeScript interfaces and JSON schemas describe IR 4. The WASM adapter trusts the bundled compiler's JSON. Do not treat a TypeScript assertion as validation of arbitrary external JSON.

## Licence

Copyright 2026 Arqon contributors. Licensed under the [Apache License, Version 2.0](LICENSE).

Third-party components retain their own licences. The offline playground includes Three.js under MIT.
