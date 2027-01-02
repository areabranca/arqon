# What Arqon is for

[Documentation](README.md) · [Examples](examples.md) · [Studio project links](studio-links.md) · [PDM](pdm.md) · [Structural changes](estruturas.md)

Arqon by Areabranca is a language for architecture projects, oriented toward AI, and a bridge between the software a studio already uses. Architects, specialty consultants, engineers and assistants such as Codex work from the same named `.arq` source. Studio is the review desk. After a person approves the source, snapshots go to Archicad, SketchUp, ZWCAD and other BIM or 3D tools.

## Primary goals

1. **Design with AI.** Use [Codex](codex.md) to draft architecture, run the compiler and present changes for the architect to review.
2. **Maintain one source of truth across applications.** Keep the editable design in `.arq` and exchange reviewed models and drawings through the [CAD and BIM workflow](cad.md).
3. **Support everyday decisions.** Generate a [bill of quantities](users.md), check the [client’s brief](briefing.md) and review [licensing requirements](licenciamento-pt.md) and [municipal rules](pdm.md) from the same revision.
4. **Reduce AI credit use across the project.** Let the compiler perform routine calculations and checks. Reopen an existing study locally and [ask for a focused change](assistente-arquitetura.md#poupar-créditos-de-ia) when a new design decision is needed.

## Supporting goals

Use [images](generative.md), [sun and shadow studies](studies.md), [waterproofing](waterproofing.md) and [drainage](drainage.md) to investigate design choices. Detailed lighting calculations and sound insulation assessments remain specialist work. The architect decides how each study informs the design.

## Main problem

A studio has no single, named, checkable description of the building that people, AI assistants, quantities and downstream tools can all trust.

The project usually lives in drawings, BIM files and meshes. Those artefacts mix design intent with geometry. Each application keeps its own copy. A change in one place does not automatically become the project.

Working across those applications through AI is hard today. An assistant that opens an Archicad, Revit, SketchUp or ZWCAD file has to interpret proprietary geometry, layers and object models. The same request in another tool needs a different reading. Bridging the tools is also hard: each export is a snapshot, identities drift, and a later edit in one application does not return cleanly to the others.

## Why an AI-oriented language

Arqon makes the building something an assistant can write, check and propose against.

- The source is plain text with one small grammar, stable names such as `Ground.East`, and units on every length.
- The compiler returns a line, a code and often a repair hint, so an assistant can correct its own draft.
- One statement can declare a room, a circuit or a heating loop. The compiler derives walls, areas and lengths.
- MCP tools return structured rooms, walls, slabs, materials, services, clashes, findings and a rendering brief. They do not ask the assistant to read a screenshot.
- `renderBrief(source, model)` is an additive SDK export. Existing callers keep the same compile, query and IFC contracts.
- A proposal is bound to one source revision. A person compares Original and Proposed in Studio before anything is saved.

The language stays readable for architects. The same names, units and diagnostics serve people and assistants.

Because every tool exchange starts from that approved source, Arqon is also the bridge. IFC4, drawings, DXF and native pilots carry a checked snapshot out. Incoming IFC or DXF stays a reference until a person converts selected hosts. The `.arq` file remains the editable project.

## How the primary goals guide design decisions

| Problem | Why it appears | What Arqon does |
| --- | --- | --- |
| Assistants cannot author a building safely | Drawings, meshes and native BIM files are difficult for AI to edit | Named elements, units, diagnostics and revision-bound proposals |
| Repeated AI requests consume the architect’s credits | The same plans, measurements and comparisons are requested again as a design evolves | Studio reuses verified proposals, computes changes locally and asks for edits to a selected version |
| A person must stay responsible | An assistant can draft, and issue stays with a named professional | Studio preview of Original and Proposed. MCP tools are read-only |
| Work across architecture software through AI is unreliable | Each tool has its own files, APIs and object model | One `.arq` language that assistants can read, then snapshots for each tool |
| Bridging CAD and BIM tools is fragile | Exports lose names, units and later edits | IFC4, drawings, DXF, Bridge review and native pilots, with `.arq` as the source |
| Disciplines work apart and then collide | Architecture, structure and services live in separate files | Sibling `.arq` parts, `import`, clashes and recorded responsibilities |
| Quantities are remeasured by hand | Areas and lengths are taken from drawings or IFC | Takeoff and bill derived from the compiled model |
| Licensing packs are assembled from incomplete evidence | Checks need declared facts | `@pt`, parcel, survey and field records. Missing evidence stays missing |
| Incoming IFC or DXF is treated as the project | Measured files are useful context | Reference overlay and reviewed conversion of selected hosts |
| Review needs more than a 3D view | Coordination needs names, quantities, sun and clashes | Explorer, studies, measurements, plan, 3D and findings |

## Features

Features sit under the problem they serve.

### Language and compiler

- Edition 1 `.arq` source, with a published grammar and typed IR
- Named floors and elements, explicit units, whole-millimetre lengths
- Automatic floors, or `construction explicit` when spaces and construction are independent
- Materials, assemblies, openings, stairs, roofs, slabs, shutters, sills and slat screens
- Structure, service networks, points, circuits, suspended ceilings and underfloor heating
- Diagnostics with a line, a code and often a hint

### Studio

- Plan, 3D, explorer, properties and source editing
- Rendering brief and a PNG of the current view
- Hide slabs and suspended ceilings to read room divisions
- Takeoff, quantities, bill, networks, points and circuits
- Studies for responsibilities, measurements, north, sun and shadows
- English and Portuguese interface
- Local compile. No account is required

### AI

- Draft a complete `.arq` from a brief
- Read the compiled model through MCP or a Studio prompt
- Validate a candidate with the compiler
- Propose a revision-bound change
- A person approves, saves and issues

### Team

- Sibling `.arq` files for architecture, structure, services and reusable components
- `import` joins those parts for compile, 3D, quantities and export
- `@study` records a responsible person for an area, file or element
- A combined copy is a snapshot. Carry approved changes back into the part that owns the element

### Quantities and licensing

- Quantity maps from the compiled model
- Bill of quantities for devices, fixtures, floors, tiles, tubes and cables
- Portuguese dwelling and accessibility screens from declared evidence
- Parcel, survey and field records for site review
- Reports for a professional to review and submit

### Exchange

- IFC4 snapshots of authored geometry
- Local metric IFC as a measured reference, with selective conversion
- Architectural drawings, DXF plans and survey-boundary import
- SketchUp, ZWCAD, Archicad, Revit and Blender extensions at the status listed on the [downloads catalogue](https://arqon.areabranca.pt/#extensions)
- Bridge review of scoped revisions across applications

## What Arqon does not decide

A valid compile means the language and geometry checks passed. Structure, fire safety, licensing, quantities for contract use and professional issue stay with a named person. Portuguese and municipal screens are review aids. Native CAD or BIM files stay outside Arqon until a reviewed change is written back to `.arq`.

## Related guides

- [Studio specification](studio.md)
- [Project team guide](users.md)
- [Codex and AI](codex.md)
- [CAD and BIM exchange](cad.md)
- [Team projects and studies](studies.md)
- [Language edition 1](../rfcs/0021-language.md)
