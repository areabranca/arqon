# Arqon roadmap

Arqon aims to let architects, engineers and AI tools work on the same reviewable building description. The browser should show how a proposed change affects geometry, quantities and other disciplines before anyone accepts it.

See the [implementation plan](PLAN.md) for the next tasks and checks. Versions after v0.4.5 are proposals. Sequence depends on the evidence at each milestone.

## Implemented in the source tree

| Version     | Capability                                                                               |
| ----------- | ---------------------------------------------------------------------------------------- |
| 0.1–0.2     | Compile text into spaces, walls and openings. Inspect the result in 3D                   |
| 0.3         | Use expressions, storeys, slabs and stairs                                               |
| 0.4.0–0.4.1 | Model polygons and independent walls. Assign materials and export quantities and costs   |
| 0.4.2–0.4.3 | Use strict TypeScript and generate IR contracts and JSON validation from Rust            |
| 0.4.4 alpha | Query a compiled project, inspect direct relationships and calculate with typed SI units |
| 0.4.5 alpha | Import typed .arq modules in Vite and refresh the 3D preview after source edits          |

## Proposed milestones

| Version | Outcome                 | Demonstration required                                                                                                                                  |
| ------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.4.6   | Architectural detailing | Show door swings, window frames and a simple roof consistently in plan, 3D and takeoff                                                                  |
| 0.4.7   | Reusable components     | Instantiate a parameterized room twice, change one instance and verify independent IDs and quantities                                                   |
| 0.5     | Arqon Studio            | Select geometry in a React editor, navigate to the source, edit, undo and reopen the saved project                                                      |
| 0.6     | Reviewable AI changes   | Through an SDK and MCP tools, propose a partition move, preview the diff and area changes, reject stale edits and require approval before writing       |
| 0.7     | BIM exchange            | Export a reference building to IFC, check storeys, units and openings in an independent viewer, validate a small IDS and link a BCF issue to an element |
| 0.8     | Discipline coordination | Overlay structure and services in 3D, detect a beam and duct intersection and route the issue to the responsible discipline                             |
| 0.9     | Licensing support       | Pilot a Portuguese rule set with dated sources, jurisdiction, inputs, exceptions and a professional review step. Report missing evidence explicitly     |
| 1.0     | Stable public contracts | Publish compatibility guarantees for syntax, IDs, IR and SDK. Run migration fixtures and reproduce a reviewed project from a clean checkout             |

## How to evaluate progress

Use [Courtyard](examples/courtyard.arq) for small regression cases and [Quinta](examples/materials.arq) for cross-storey coordination. Before 1.0, pilot an anonymized real project with an architect and an engineer. Record discrepancies between the source, drawings, quantities and exchanged model. Turn each confirmed discrepancy into a reproducible test.

Preserve the Rust compiler as the authority for language semantics. Keep the core usable without a browser, cloud account or AI provider. Document breaking changes and migrations in [RFCs](rfcs/). Treat regulatory checks and engineering proposals as inputs to professional review.
