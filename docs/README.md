# Arqon documentation

[Open Studio](https://arqon-studio.areabranca.pt/) · [Project examples](examples.md) · [Repository home](../README.md) · [Release notes](../ROADMAP.md)

[Arqon](overview.md) is a language for designing buildings with AI. The architect and Codex work on one source file across CAD and BIM workflows. That file also drives quantity schedules, checks against planning rules and comparisons with the client’s brief.

## Choose a workflow

| Task | Read in order |
| --- | --- |
| Compare designs in Studio | [Codex design assistant](assistente-arquitetura.md) → [Refine and compare](assistente-arquitetura.md#refinar-uma-alternativa) → [Check supports](impacto-estrutural.md) |
| Use an assistant | [Project intent](overview.md) → [Codex and MCP](codex.md) → [AI workflow](architectural-intelligence.md) |
| Reduce AI credit use | [Reuse a study](assistente-arquitetura.md#poupar-créditos-de-ia) → [Ask for a focused edit](codex.md#reduce-ai-credit-use) |
| Exchange a design | [CAD and BIM](cad.md) → [Studio tools](studio.md) |
| Measure and check the brief | [Quantities and costs](users.md) → [Briefing and alternatives](briefing.md) |
| Start a house | [Project team guide](users.md) → [Studio tools](studio.md) → [Measurements](dimensions.md) |
| Prepare a municipal submission | [Verificar o PDM](pdm.md) → [Preparar o processo](licenciamento-pt.md) |
| Coordinate site work | [Survey and controls](topography.md) → [Terrain and grading](terrain.md) → [Foundations](foundations.md) |
| Revise the design | [Compare support locations](impacto-estrutural.md) → [Structural changes](estruturas.md) → [IFC and analysis links](coordination-ifc.md) → [Contacts](supports.md) → [Bearing areas](bearings.md) |
| Work with others | [Briefing](briefing.md) → [Team studies](studies.md) → [Review](team-review.md) → [Decision impact](decision-impact.md) |
| Integrate Studio | [Launch parameters](studio-links.md) → [Development](developers.md) → [Deployment](studio-deploy.md) |

## Building systems

- **Construction** · [Explicit geometry](physical.md), [native features](native-elements.md), [directives](directives.md), [Studio settings](construction-studio.md), [sections](sections.md), [masonry](masonry.md).
- **Envelope** · [Junctions](junctions.md), [thermal continuity](thermal.md), [returns](returns.md), [frame placement](placement.md), [frame junctions](frame-junctions.md), [insulated boxes](insulated-box.md), [sills](sill-drainage.md), [skylights](skylights.md).
- **Water and ground** · [Site walls](site-walls.md), [rainfall](rainfall.md), [catchments](catchments.md), [stormwater](stormwater.md), [gullies](gullies.md), [drainage](drainage.md), [perimeter](perimeter.md), [waterproofing](waterproofing.md).
- **Services** · [Routing](routing.md), [ventilation](ventilation.md), [crawlspaces](crawlspace.md).
- **Visual review** · [Architectural exteriors](facades.md), [generative rendering](generative.md), [detail exchange](detail-exchange.md).

## Exchange and delivery

The editable project remains in `.arq`. See [CAD mappings](cad.md) and the [distribution guide](distribution.md) for what each adapter transfers. Check desktop support before relying on a preview.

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

## Language and SDK

- [Language](../rfcs/0021-language.md), [grammar](../rfcs/edition-1.ebnf), [model schema](../schema/model.schema.json), [proposal schema](../schema/changes.schema.json) and [compiler result](../schema/result.schema.json).
- [Install and run the SDK](../README.md#quick-start), [Node, React and Vite samples](../integrations/), [viewer](../packages/viewer/) and [offline bridge](../packages/bridge/).
- [Quality checks](quality.md), [current tasks](../PLAN.md), [long-term roadmap](../ROADMAP.md) and [design records](../rfcs/).
