# Arqon by Areabranca

[Areabranca](https://areabranca.pt) · [Documentation](https://arqon.areabranca.pt/#docs) · [Playground](https://arqon.areabranca.pt/#play) · [Developer tools](https://github.com/areabranca/arqon/blob/main/docs/developers.md) · [Open Studio](https://arqon-studio.areabranca.pt/) · [SDK guide](https://github.com/areabranca/arqon/blob/main/docs/distribution.md) · [Node, Vite and React examples](https://github.com/areabranca/arqon/tree/main/integrations)

[![CI](https://github.com/areabranca/arqon/actions/workflows/test.yml/badge.svg)](https://github.com/areabranca/arqon/actions/workflows/test.yml)
[![npm rc](https://img.shields.io/npm/v/@areabranca/arqon/rc)](https://www.npmjs.com/package/@areabranca/arqon)

Arqon by Areabranca is a language for architecture projects, oriented toward AI, and a bridge between the software a studio already uses. Today it is hard for an assistant to work across Archicad, Revit, SketchUp, ZWCAD and other BIM or CAD tools, and hard to carry a checked model from one of those tools to another. Arqon gives people and assistants one named `.arq` source, a compiler that checks it, and Studio for human review. After approval, snapshots go to the tools that document or visualise the building.

Describe the building in a plain text `.arq` file. Compile it into a typed model, inspect rooms and quantities, review AI proposals and export IFC4. Architects can inspect the same source in plan and 3D in Studio.

Read [what Arqon is for](https://github.com/areabranca/arqon/blob/main/docs/overview.md) for the main problem, why the language is oriented toward AI, the secondary problems and the features that serve them.
[Stormwater chambers and gullies](https://github.com/areabranca/arqon/blob/main/docs/gullies.md) · Open Gullies.arq to compare inlet levels, sump storage and patio runoff.

[Skylights and roof openings](https://github.com/areabranca/arqon/blob/main/docs/skylights.md) · Open Skylights.arq to inspect a glazed curb, shaft and two roof cuts.

[Insulated shutter boxes](https://github.com/areabranca/arqon/blob/main/docs/insulated-box.md) · Open InsulatedBox.arq and compare front and rear insulation, guides and maintenance access.

[Shutter boxes and sill drainage](https://github.com/areabranca/arqon/blob/main/docs/sill-drainage.md) · Open SillDrainage.arq to review curtain travel and the fall to the drip.

[Façade openings and frame placement](https://github.com/areabranca/arqon/blob/main/docs/placement.md) · Open Placement.arq and compare exterior and interior setbacks in Studio.

[Frame junctions and openings](https://github.com/areabranca/arqon/blob/main/docs/frame-junctions.md) · Open FrameJunctions.arq to review lintel projections, sill beds and insulation returns.

[Framed construction and masonry infill](https://github.com/areabranca/arqon/blob/main/docs/masonry.md) · Open Masonry.arq in Studio to compare brick leaves, cavities and continuous insulation around a structural frame.

[Construction details and AI exteriors](https://github.com/areabranca/arqon/blob/main/docs/junctions.md) · Inspect wall junctions and export printable sections in Studio. Compare Cycles with an AI presentation on the [review page](https://arqon.areabranca.pt/render.html).

[Studio construction configuration](https://github.com/areabranca/arqon/blob/main/docs/construction-studio.md) · Open Construction.arq, edit exterior defaults or individual walls and inspect eight viewport modes.

[Architectural assembly sections](https://github.com/areabranca/arqon/blob/main/docs/sections.md) · Compare wall systems and inspect opening, slab and roof details in A3 SVG and DXF.

[Construction detail exchange](https://github.com/areabranca/arqon/blob/main/docs/detail-exchange.md) · Export insulation as IFC4 solids, dimensioned SVG sheets and DXF profiles.

[Insulation returns](https://github.com/areabranca/arqon/blob/main/docs/returns.md) · Validate, approve and measure corner, opening and slab insulation in Returns.arq.

[Architectural junctions](https://github.com/areabranca/arqon/blob/main/docs/thermal.md) · Inspect insulation bands in Junctions.arq. Compare a proposed corner return and export selected findings for review.

[Bearing areas and sections](https://github.com/areabranca/arqon/blob/main/docs/bearings.md) · Inspect direct and projected contacts in Portico and export a scaled SVG.

[Structural contacts](https://github.com/areabranca/arqon/blob/main/docs/supports.md) · Inspect the Portico example in Studio and query original contact geometry through MCP.

[Exterior architecture](https://github.com/areabranca/arqon/blob/main/docs/facades.md) · Render the whole building in Cycles. Compare [six wall systems in 3D](https://github.com/areabranca/arqon/blob/main/docs/physical.md) in Studio under Studies → Exterior walls → Compare in 3D.


[Generative rendering and office pilot](https://github.com/areabranca/arqon/blob/main/docs/generative.md) · Compare a guided variant with the original Cycles frame and print a catalogue estimate from a matching source revision.

Render a [two-storey example](https://github.com/areabranca/arqon/blob/main/docs/codex.md#whole-buildings-and-finishes) with local Blender Cycles. Choose cameras and furniture in Studio under Studies. Try the [Lounge interior and asset library](https://github.com/areabranca/arqon/blob/main/docs/codex.md#interior-rendering-and-asset-library).

Try the [calibrated render and local catalogue](https://github.com/areabranca/arqon/blob/main/docs/codex.md#calibrated-review-and-local-catalogue). Keep Cycles as the reference when using optional AI denoising.

Inspect [rainfall scenarios and hydraulic screening](https://github.com/areabranca/arqon/blob/main/docs/rainfall.md) in Studio using the [Twin example](https://github.com/areabranca/arqon/blob/main/examples/rainfall.arq).

Test [stormwater networks and overflows](https://github.com/areabranca/arqon/blob/main/docs/stormwater.md) in Studio with the [blocked inlet example](https://github.com/areabranca/arqon/blob/main/examples/stormwater.arq). Compare primary, emergency and unserved areas.

Explore [multi-plane roofs and catchments](https://github.com/areabranca/arqon/blob/main/docs/catchments.md) in Studio. Remove one outlet in the [two-basin example](https://github.com/areabranca/arqon/blob/main/examples/catchments.arq) and inspect the affected area.

Try [roof slopes and drainage](https://github.com/areabranca/arqon/blob/main/docs/drainage.md) in Studio. Move the outlet in the [terrace example](https://github.com/areabranca/arqon/blob/main/examples/drainage.arq) and compare the gutter profile with section S008.

Explore [building envelope and waterproofing](https://github.com/areabranca/arqon/blob/main/docs/waterproofing.md) in Studio with the [six-path example](https://github.com/areabranca/arqon/blob/main/examples/waterproofing.arq). Review a gap, edit the overlap and compare quantities with IFC and DXF.

Open [Licenciamento.arq](https://github.com/areabranca/arqon/blob/main/examples/licensing.arq) and choose **PT → Prepare licensing documents**. Review the [Portuguese procedure and municipality](https://github.com/areabranca/arqon/blob/main/docs/licenciamento-pt.md), then download the draft statement, area schedule, estimate and filing checklist. The sample uses simulated zoning and fictional prices.

Open [Terrain-Excavation.arq](https://github.com/areabranca/arqon/blob/main/examples/terrain-excavation.arq) and choose **Excavation** for [working clearances, overlapping trenches and net backfill](https://github.com/areabranca/arqon/blob/main/docs/terrain.md). For Portugal, check the [national licensing update](https://github.com/areabranca/arqon/blob/main/docs/licenciamento-pt.md) and review dates under **PT** in Studio.

Try [Terrain-WallDetails.arq](https://github.com/areabranca/arqon/blob/main/examples/terrain-wall-details.arq) in **Building pads → Edit in plan → Wall details** to model strip footings, waterproofing and drains. Review the [quantities, cover warnings and IFC4 components](https://github.com/areabranca/arqon/blob/main/docs/terrain.md).

Open [Terrain-Walls.arq](https://github.com/areabranca/arqon/blob/main/examples/terrain-walls.arq) to edit retaining walls in a recess. In **Building pads → Edit in plan**, select a side, set its thickness and drag either end of the wall profile to adjust its minimum height.

Open [Terrain-MultiSlope.arq](https://github.com/areabranca/arqon/blob/main/examples/terrain-multislope.arq) in Studio and choose **Building pads → Edit in plan**. Set a local or absolute elevation for each vertex and adjust the cut and fill ratios along individual sides of the L-shaped pad. Compare the [single plane](https://github.com/areabranca/arqon/blob/main/examples/terrain-polygon.arq) and [triangulated surface](https://github.com/areabranca/arqon/blob/main/docs/terrain.md) before applying changes.

Open [Terrain-Grading.arq](https://github.com/areabranca/arqon/blob/main/examples/terrain-grading.arq) and choose **Building pads** or press **Alt+K** and search for **slopes**. Preview the change from −0.10 to −0.20 m and check the cut, fill and retaining wall in the [grading exercise](https://github.com/areabranca/arqon/blob/main/docs/terrain.md).

Open [Terrain-TIN.arq](https://github.com/areabranca/arqon/blob/main/examples/terrain-tin.arq) to inspect native survey faces, contours and breaklines. The example retains an earlier proposed grid for cut and fill. IFC4 includes both surfaces and 3D annotations.

Import DXF spot heights, contours and breaklines or XYZ and CSV points in [the survey walkthrough](https://arqon.areabranca.pt/topography.md). Compare two dates and inspect missing coverage before applying new levels.

Try [Terrain.arq](https://github.com/areabranca/arqon/blob/main/examples/terrain.arq) in Studio. Lower Supply and compare the profile, remaining clashes and earthworks in [the terrain guide](https://arqon.areabranca.pt/terrain.md).

Open [Perimeter.arq](https://github.com/areabranca/arqon/blob/main/examples/perimeter.arq) and follow [the underground drainage exercise](https://arqon.areabranca.pt/perimeter.md). Select Return to inspect the membrane seam or Ring to trace the drain to the stormwater chamber.

Try [Foundations.arq](https://github.com/areabranca/arqon/blob/main/examples/foundations.arq) in Construction. Select EastBore and change its diameter from 160 to 220 mm. Check the second outlet in [the crossing walkthrough](https://arqon.areabranca.pt/foundations.md).

Open [Crawlspace.arq](https://github.com/areabranca/arqon/blob/main/examples/crawlspace.arq) and follow [the Studio field guide](https://arqon.areabranca.pt/#systems). Select Stack in Explorer to trace an external riser. See [the Portuguese walkthrough](https://github.com/areabranca/arqon/blob/main/docs/crawlspace.md).

Open Ventilation.arq, SingleFlow.arq or WC.arq in Studio to [review ventilation and WC extraction](https://github.com/areabranca/arqon/blob/main/docs/ventilation.md).

Open Downpipes.arq in Studio to [review service routes and rainwater downpipes](https://github.com/areabranca/arqon/blob/main/docs/routing.md).

See the [native geometry guide](https://github.com/areabranca/arqon/blob/main/docs/native-elements.md) for skylights and site walls and the [directive audit](https://github.com/areabranca/arqon/blob/main/docs/directives.md) before migrating projects.

Open Briefing.arq in Studio to [compare three alternatives](https://github.com/areabranca/arqon/blob/main/docs/briefing.md) and review which option meets the client’s requirements.
See the [architectural quality guide](https://github.com/areabranca/arqon/blob/main/docs/quality.md) to trace everyday routes and review furniture clearances.

Open DecisionImpact.arq in Studio to review a window change, select individual edits and [compare existing LegUp revisions](https://github.com/areabranca/arqon/blob/main/docs/decision-impact.md).

Run the [Archicad round-trip pilot](https://github.com/areabranca/arqon/blob/main/extensions/archicad/README.md#rc1861-round-trip-pilot) with the matching Windows development add-on. The automated test uses simulated selections. Real PLN validation is pending.

Explore [site walls and fences](https://github.com/areabranca/arqon/blob/main/docs/site-walls.md) in Studio or replay the [garden opening impact study](https://github.com/areabranca/arqon/blob/main/docs/architectural-intelligence.md).

## Extensions and downloads

| Application | Availability | Get started |
| --- | --- | --- |
| Blender 4.3+ | Experimental · Node.js 22.12+ | [Install ZIP and sample](https://arqon.areabranca.pt/#extensions/blender) |
| Codex CLI | Experimental · Node.js 22.12+ | [Configure renders](https://arqon.areabranca.pt/render.html) · [Eight MCP tools and plugin ZIP](https://arqon.areabranca.pt/#extensions/codex) |
| ZWCAD 2024 Standard | LISP + selection MCP preview · desktop tests pending | [Download and guide](https://arqon.areabranca.pt/#extensions/zwcad) |
| Revit 2027 for Windows | Developer preview · desktop tests pending | [Developer kit and guide](https://arqon.areabranca.pt/#extensions/revit) |
| Archicad 30 for Windows | Leg-Up export adapter, wall and composite reconciliation, opening review via MCP · desktop checks pending | [Developer kit and guide](https://arqon.areabranca.pt/#extensions/archicad) |
| SketchUp Desktop | Experimental · unsigned | [Download RBZ and installation guide](https://arqon.areabranca.pt/#extensions/sketchup) |
| Visual Studio Code | Experimental | [Download VSIX and installation guide](https://arqon.areabranca.pt/#extensions/vscode) |
| Arqon Studio | Browser | [Open Studio](https://arqon-studio.areabranca.pt/) · [Offline HTML](https://arqon.areabranca.pt/#extensions/studio) |

[Developer packages](https://arqon.areabranca.pt/#extensions/packages) · [Release history and checksums](https://github.com/areabranca/arqon/releases) · [Distribution guide](https://github.com/areabranca/arqon/blob/main/docs/portal.md)

The [ZWCAD MCP guide](https://github.com/areabranca/arqon/tree/main/extensions/zwcad) covers ARQONLIVE, manual and optional automatic refresh, and read-only proposals. The catalogue lists available builds, target platforms and desktop test status. The [Archicad MCP preview](https://github.com/areabranca/arqon/tree/main/extensions/archicad) inspects selected elements and flags potential overlaps. The Windows add-on source supports simple wall exchange and manual height review. The Revit preview adds rectangular slabs, hosted doors and windows. Blender imports .arq and Bridge JSON and exports supported geometry from an imported project.

## Native Archicad 30 pilot

Use the [Windows pilot guide](https://github.com/areabranca/arqon/tree/main/extensions/archicad#windows-pilot) to check the loaded APX release and two selected basic walls via local MCP. The public ZIP contains source. The [Windows workflow](https://github.com/areabranca/arqon/actions/workflows/archicad.yml) packages a development APX separately after a successful build. Native wall exchange needs no IFC conversion.

## Cross-application synchronization

Open **DXF → Sync → Demo** in Studio. Choose between the two edits to wall AF and check the independent change to B0. A new draft and choices.json are available after successful compilation. [Try the ZWCAD kit](https://github.com/areabranca/arqon/tree/main/extensions/zwcad#sync) for a file-based review with stable handles. Only a separate, interactive desktop command can update a native rectangle. Windows validation is pending.

## Architectural drawings

In Studio choose **DXF → Drawings** on the active model. Select the floor plan, X or Y section or a cardinal elevation. Check dimensions and room areas, set A0–A4 paper, orientation, title block and scale. Print PDF or SVG at 100%. DXF exports model geometry and annotations at 1:1 in mm. [Drawing limits and SDK](https://github.com/areabranca/arqon/blob/main/docs/cad.md#architectural-drawings).

## Review 2D drawings in Studio

Open [conversion.dxf](https://raw.githubusercontent.com/areabranca/arqon/main/examples/conversion.dxf) with **DXF**, choose **2D → BIM**, check the proposed elements and heights, then preview in 3D. Open a separate draft after review. See the [recognition limits](https://github.com/areabranca/arqon/blob/main/docs/cad.md#review-a-2d-plan).

## Quick start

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

It also connects to design tools. IFC4 carries the approved model to Archicad, SketchUp and other BIM or 3D tools. A local IFC can come back as a reference, with selected walls and openings converted to `.arq`. ZWCAD supplies survey boundaries as DXF. The `.arq` file stays the source of truth.

[Studio demo](https://arqon-studio.areabranca.pt/) · [Studio specification](https://github.com/areabranca/arqon/blob/main/docs/studio.md) · [Project team guide](https://github.com/areabranca/arqon/blob/main/docs/users.md) · [Codex and AI](https://github.com/areabranca/arqon/blob/main/docs/codex.md) · [CAD exchange](https://github.com/areabranca/arqon/blob/main/docs/cad.md) · [Team projects](https://github.com/areabranca/arqon/blob/main/docs/studies.md) · [Language](https://github.com/areabranca/arqon/blob/main/rfcs/0021-language.md) · [Adjacent floors](https://github.com/areabranca/arqon/blob/main/rfcs/0039-adjacent.md) · [Whole building and visibility](https://github.com/areabranca/arqon/blob/main/rfcs/0040-building.md) · [Visual coordination](https://github.com/areabranca/arqon/blob/main/rfcs/0041-visual.md) · [Advanced geometry](https://github.com/areabranca/arqon/blob/main/rfcs/0042-forms.md) · [Construction detailing](https://github.com/areabranca/arqon/blob/main/rfcs/0043-detailing.md) · [Connections and fills](https://github.com/areabranca/arqon/blob/main/rfcs/0044-connections.md) · [Parametric authoring](https://github.com/areabranca/arqon/blob/main/rfcs/0045-parametric.md) · [Wall editing and checks](https://github.com/areabranca/arqon/blob/main/rfcs/0046-operation.md) · [Direct editing](https://github.com/areabranca/arqon/blob/main/rfcs/0047-viewport.md) · [Plan](https://github.com/areabranca/arqon/blob/main/PLAN.md) · [Roadmap](https://github.com/areabranca/arqon/blob/main/ROADMAP.md)

## Browser viewer

Once both packages are public, install the matching pair. The viewer consumes a compiled model from Vite or your server.

```sh
npm install --save-exact @areabranca/arqon@1.0.0-rc.18.81 @areabranca/arqon-viewer@1.0.0-rc.18.81
```

## An AI-oriented language

A drawing, a mesh or a native BIM file is hard for an assistant to edit safely, and harder still to carry from one architecture application to another. Arqon makes the building something an assistant can reason about:

| Design choice | What it gives the assistant |
| --- | --- |
| Plain text with one [small grammar](https://github.com/areabranca/arqon/blob/main/rfcs/edition-1.ebnf) | Expanded projects support up to 256 KiB of UTF-8 text |
| Named floors and elements, such as `Ground.East` | A change points at one element, not at coordinates on a sheet |
| Units on every length | No guessing between metres and millimetres |
| A strict compiler | Each error returns a line, a code and often a repair hint, so the assistant can correct its own draft |
| Intent instead of geometry | One line can declare a room, a circuit or a heating loop. The compiler derives walls, areas and pipe lengths |
| Read-only [MCP tools](https://github.com/areabranca/arqon/blob/main/docs/codex.md) and JSON schemas | Structured rooms, services, clashes and open items instead of a screenshot |
| Proposals bound to a revision | A person compares Original and Proposed before anything is saved |

The assistant drafts and proposes. A person decides.

## One source, many tools

| Tool | From Arqon | Into Arqon |
| --- | --- | --- |
| Archicad | IFC4 model | IFC exported from Archicad, as a reference. Selected walls and openings convert to `.arq` |
| SketchUp | [Native .arq import](https://github.com/areabranca/arqon/tree/main/extensions/sketchup) or IFC4 | Reviewed .arq from classified objects or IFC as a reference |
| ZWCAD | Schematic floor plan via LISP or DXF | Selected geometry, classified wall and room candidates or a single DXF survey boundary |
| Codex and other assistants | Source, MCP results and diagnostics | A draft `.arq` or a proposal for review |

[create-arqon starter kit](https://arqon.areabranca.pt/#extensions/packages) · [Six project templates](https://github.com/areabranca/arqon/tree/main/packages/create-arqon)

[Bridge offline kit](https://arqon.areabranca.pt/#extensions/packages) · [Revision review and CLI](https://github.com/areabranca/arqon/tree/main/packages/bridge)

SketchUp Desktop users can import a complete .arq and export classified geometry via the [shared bridge](https://github.com/areabranca/arqon/tree/main/packages/bridge). Arqon does not read or write DWG, SKP or Archicad project files. Use **DXF** or **Alt+K → CAD 2D** in Studio to review layers and export a schematic floor plan. The [TypeScript CAD module](https://github.com/areabranca/arqon/blob/main/docs/cad.md#zwcad) is available at `@areabranca/arqon/cad` from RC.18.18. See [how elements map between formats](https://github.com/areabranca/arqon/blob/main/docs/cad.md#how-elements-map).

## Who does what

| Who | Uses Arqon to | Leaves to a person |
| --- | --- | --- |
| Architect | Author rooms, construction, materials and evidence | Design intent and issue |
| Codex | Generate a draft, read the model, validate a change, prepare quantities or licensing findings | Approval, save and professional judgement |
| Archicad | Document and coordinate the IFC snapshot | Native BIM editing of the issued model |
| SketchUp | Edit native groups or visualise the IFC snapshot | Presentation and visual studies |
| ZWCAD | Prepare a survey DXF boundary and 2D production drawings | The coordinated building source |

## Open Studio

Try the hosted demo: [https://arqon-studio.areabranca.pt/](https://arqon-studio.areabranca.pt/). Choose **Studios.arq**, **Team.arq**, **Physical.arq** or **Portugal.arq**. Switch the interface with **EN** and **PT**.

To run Studio locally, install Node 22.12 or newer, then:

```sh
npm run setup
npm run studio
```

Open the local URL printed in the terminal. Use a browser with WebGL 2. For an offline file, run `npm run build:studio` and open `studio/dist/Arqon-Studio.html`. Use **Alt+K** for quick actions and the panel controls for a larger model view. See [Studio deployment](https://github.com/areabranca/arqon/blob/main/docs/studio-deploy.md) for cPanel hosting.

1. Choose **Studios.arq**.
2. Select **East** and set Width to `6`. Combined area changes from 31.5 m² to 35 m².
3. Undo, then **Save .arq**.

The [Studio guide](https://github.com/areabranca/arqon/blob/main/studio/README.md) covers editing, team files, IFC references and the other examples. For a short review loop, open **Interiors.arq**, turn on **Ceilings**, hide **Slabs** and **Suspended ceilings**, then use **Brief** and **IFC**.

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

Point MCP at a file the compiler can read on its own. Team projects that still contain `import` lines must be opened in Studio, or expanded first. The [Codex guide](https://github.com/areabranca/arqon/blob/main/docs/codex.md) has the setup, prompt patterns and language rules for assistants.

## Team files, studies and measurements

Open **Team.arq** or the five files in [examples/team](https://github.com/areabranca/arqon/tree/main/examples/team). **Project files** keeps architecture, structure, services and reusable components in sibling `.arq` files. `import "Structure.arq"` joins them for compile, 3D, quantities and export.

**Studies** records responsibilities, north, sun and shadows, and column compression from entered axial forces. **Measure** stores point-to-point checks on the 3D model. These studies help review. They do not certify structure or daylight. See [team projects](https://github.com/areabranca/arqon/blob/main/docs/studies.md), [team review](https://github.com/areabranca/arqon/blob/main/docs/team-review.md) and [measurements](https://github.com/areabranca/arqon/blob/main/docs/dimensions.md).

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

Edition 1 is the current language. See the [language reference](https://github.com/areabranca/arqon/blob/main/rfcs/0021-language.md), [EBNF](https://github.com/areabranca/arqon/blob/main/rfcs/edition-1.ebnf) and [geometry notes](https://github.com/areabranca/arqon/blob/main/rfcs/0002-geometry.md). Assistants should follow the generation rules in [docs/codex.md](https://github.com/areabranca/arqon/blob/main/docs/codex.md).

## Quantities and licensing

**Takeoff** exports the quantity map from the compiled model. It includes the [tubes and cables](https://github.com/areabranca/arqon/blob/main/rfcs/0036-installation.md) of every point, declared or estimated. **Bill of quantities** counts sockets, switches, taps, sanitary ware, machines, doors and other equipment, and measures floors, tiles, tubes and cables. See [quantities](https://github.com/areabranca/arqon/blob/main/rfcs/0037-quantities.md). **Circuits** compares electrical circuits with the Portuguese rules for dwellings and suggests a separation. See [circuits](https://github.com/areabranca/arqon/blob/main/rfcs/0038-circuits.md). Example rates are fictional. Portuguese dwelling screens, parcel checks and field records prepare a licensing pack from declared evidence. Missing evidence stays missing. A professional reviews and submits the pack.

## Examples

| File | Use |
| --- | --- |
| [Studios.arq](https://github.com/areabranca/arqon/blob/main/examples/components.arq) | Two instances of one room |
| [Team.arq](https://github.com/areabranca/arqon/blob/main/examples/team/Main.arq) | Architecture, structure, services and a reusable bay |
| [Courtyard.arq](https://github.com/areabranca/arqon/blob/main/examples/courtyard.arq) | Named rooms, walls and openings |
| [Quinta.arq](https://github.com/areabranca/arqon/blob/main/examples/materials.arq) | Three storeys, materials and takeoff |
| [Physical.arq](https://github.com/areabranca/arqon/blob/main/examples/physical.arq) | Explicit walls, openings and slab |
| [Envelope.arq](https://github.com/areabranca/arqon/blob/main/examples/envelope.arq) | Multi-slab envelope and quantity schedule |
| [Coordination.arq](https://github.com/areabranca/arqon/blob/main/examples/coordination.arq) | Beam and duct clash |
| [Networks.arq](https://github.com/areabranca/arqon/blob/main/examples/networks.arq) | Water, drainage, gas, electricity and air conditioning with connections |
| [Points.arq](https://github.com/areabranca/arqon/blob/main/examples/points.arq) | Sockets, lights, KNX, sanitary fixtures and irrigation with circuits and pipes |
| [Systems.arq](https://github.com/areabranca/arqon/blob/main/examples/systems.arq) | Alarms, ethernet, fibre, sound, solar, hot water, heating and air conditioning |
| [Interiors.arq](https://github.com/areabranca/arqon/blob/main/examples/interiors.arq) | Suspended ceilings and underfloor heating, with voids and pipe lengths |
| [Circuits.arq](https://github.com/areabranca/arqon/blob/main/examples/circuits.arq) | A mixed electrical circuit to separate, with bathroom checks |
| [Shutters.arq](https://github.com/areabranca/arqon/blob/main/examples/shutters.arq) | Roller shutters, screens and blinds with boxes, motors and switches |
| [Sills.arq](https://github.com/areabranca/arqon/blob/main/examples/sills.arq) | Window and door sills with overhang, ears and stone quantities |
| [Slats.arq](https://github.com/areabranca/arqon/blob/main/examples/slats.arq) | Slat screens with a repeating rhythm, gaps and profile quantities |
| [Portugal.arq](https://github.com/areabranca/arqon/blob/main/examples/portugal.arq) | Accessibility pre-check |
| [Schependomlaan.arq](https://github.com/areabranca/arqon/blob/main/examples/schependomlaan.arq) | Residential spaces with an IFC reference |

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

Contracts: [model schema](https://github.com/areabranca/arqon/blob/main/schema/model.schema.json) · [result schema](https://github.com/areabranca/arqon/blob/main/schema/result.schema.json) · [proposal schema](https://github.com/areabranca/arqon/blob/main/schema/changes.schema.json)

## Capabilities

| Area | Guide |
| --- | --- |
| What Arqon is for | [docs/overview.md](https://github.com/areabranca/arqon/blob/main/docs/overview.md) |
| Studio editing | [studio/README.md](https://github.com/areabranca/arqon/blob/main/studio/README.md) |
| Codex and AI | [docs/codex.md](https://github.com/areabranca/arqon/blob/main/docs/codex.md) |
| CAD, BIM and SketchUp | [docs/cad.md](https://github.com/areabranca/arqon/blob/main/docs/cad.md) |
| Team projects and studies | [docs/studies.md](https://github.com/areabranca/arqon/blob/main/docs/studies.md) |
| Language edition 1 | [rfcs/0021-language.md](https://github.com/areabranca/arqon/blob/main/rfcs/0021-language.md) |
| AI review and MCP | [rfcs/0009-review.md](https://github.com/areabranca/arqon/blob/main/rfcs/0009-review.md) |
| IFC4 export | [rfcs/0010-ifc.md](https://github.com/areabranca/arqon/blob/main/rfcs/0010-ifc.md) |
| Explicit construction | [rfcs/0025-construction.md](https://github.com/areabranca/arqon/blob/main/rfcs/0025-construction.md) |
| IFC reference and authoring | [rfcs/0029-user-ifc.md](https://github.com/areabranca/arqon/blob/main/rfcs/0029-user-ifc.md) |
| Portuguese licensing screens | [rfcs/0012-portugal.md](https://github.com/areabranca/arqon/blob/main/rfcs/0012-portugal.md) |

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
- `npm pack` builds the package. Then run `node dist/tools/check-package.js areabranca-arqon-1.0.0-rc.18.81.tgz`.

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
