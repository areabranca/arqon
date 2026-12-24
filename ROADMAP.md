# Arqon roadmap

Arqon aims to let architects, engineers and AI tools work on the same reviewable building description. The browser should show how a proposed change affects geometry, quantities and other disciplines before anyone accepts it.

See the [implementation plan](PLAN.md) for the next tasks and checks. Versions after v0.5.1 are proposals. Sequence depends on the evidence at each milestone.

## Implemented in the source tree

| Version     | Capability                                                                               |
| ----------- | ---------------------------------------------------------------------------------------- |
| 0.1–0.2     | Compile text into spaces, walls and openings. Inspect the result in 3D                   |
| 0.3         | Use expressions, storeys, slabs and stairs                                               |
| 0.4.0–0.4.1 | Model polygons and independent walls. Assign materials and export quantities and costs   |
| 0.4.2–0.4.3 | Use strict TypeScript and generate IR contracts and JSON validation from Rust            |
| 0.4.4 alpha | Query a compiled project, inspect direct relationships and calculate with typed SI units |
| 0.4.5 alpha | Import typed .arq modules in Vite and refresh the 3D preview after source edits          |
| 0.4.6 alpha | Inspect door swings, window frames and flat roofs in plan, 3D and takeoff |
| 0.4.7 alpha | Reuse rectangular rooms with dimension overrides, local openings and typed instance IDs |
| 0.5.0 alpha | Edit local projects in Studio with linked source, 3D geometry, plans, component placement and undo |
| 0.5.1 alpha | Move and resize rectangular rooms through validated source edits in Properties, plan and 3D |

## Proposed milestones

| Version | Outcome                 | Demonstration required                                                                                                                                  |
| ------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.6     | Reviewable AI changes   | Through an SDK and MCP tools, propose a partition move, preview the diff and area changes, reject stale edits and require approval before writing       |
| 0.7     | BIM exchange            | Export a reference building to IFC, check storeys, units and openings in an independent viewer, validate a small IDS and link a BCF issue to an element |
| 0.8     | Discipline coordination | Overlay structure and services in 3D, detect a beam and duct intersection and route the issue to the responsible discipline                             |
| 0.9     | Licensing support       | Pilot a Portuguese rule set with dated sources, jurisdiction, inputs, exceptions and a professional review step. Report missing evidence explicitly     |
| 1.0     | Stable public contracts | Publish compatibility guarantees for syntax, IDs, IR and SDK. Run migration fixtures and reproduce a reviewed project from a clean checkout             |

## How to evaluate progress

Use [Courtyard](examples/courtyard.arq) for small regression cases and [Quinta](examples/materials.arq) for cross-storey coordination. Before 1.0, pilot an anonymized real project with an architect and an engineer. Record discrepancies between the source, drawings, quantities and exchanged model. Turn each confirmed discrepancy into a reproducible test.

Preserve the Rust compiler as the authority for language semantics. Keep the core usable without a browser, cloud account or AI provider. Document breaking changes and migrations in [RFCs](rfcs/). Treat regulatory checks and engineering proposals as inputs to professional review.
