# Arqon for Codex

## Render a single .arq file

Ask Codex to use `render_project` to show the Ground floor of Connections in axonometric view without its roof. Then request a second frame with the roof on. Check the revision returned with each PNG. For a separate architectural visualization, pair the image with the same revision's `read_project` rendering brief. Review any generated image against the model before presenting it.

The plugin accepts the complete single-file source (up to 256 KiB). A fixed-file MCP server reads the configured file instead. Options are `view` (axon or top), `floor` (exact name, default first floor) and `roof` (boolean, default false). A successful response contains JSON metadata followed by an MCP image block with a 1024 × 768 PNG. The tool writes no files.

The renderer uses compiled wall solids, opening cuts, slabs, forms and slats. Top is an overhead projection, not a cut plan. Only explicit roof forms are toggled. Conventional walls use the first assembly colour. Automatic floors use room footprints. Lighting and shadows are illustrative. No textures, glazing, leaves, furniture, stairs, services, site context or solar study are rendered. Complexity limits include 40,000 triangles and a raster workload cap. Use Studio for detailed review.

## Installation

Extract the entire marketplace ZIP, including the hidden .agents directory. Keep it in a permanent location. Open a terminal in the extracted folder with Node.js 22.12+ on PATH and a Codex CLI supporting plugin marketplaces. If you already registered a standalone arqon MCP server, use a separate Codex profile to avoid a name collision.

```sh
codex plugin marketplace add .
codex plugin add arqon@areabranca
codex mcp list
```

Start a new session. Copy plugins/arqon/components.arq to your working folder. Try this request.

> Inspect components.arq using Arqon. Propose a width of 6 m for Ground.East. Report the area delta and affected openings. Return the Studio request without editing the file.

Expect an increase of 3.5 m² and a 4.8 m East_View. Inspect the proposal in Studio before accepting any edit. To remove the plugin run `codex plugin remove arqon@areabranca`.

## Scope

Nine workflows cover architecture, structure, electrical, plumbing, interiors, planning in Portugal, quantities, coordination and interoperability. The plugin runs a bundled Node and WASM server locally. Codex may transmit the project and results to its provider. Use only authorized project text.

The two original tools require the complete single-file source (up to 262144 UTF-8 bytes). read_project compiles the supplied text. propose_changes also takes the exact revision and operations. Pass the returned request alone to Studio. No filesystem path, native CAD control, professional sign-off or project writes are provided by these tools. For larger workflows with a fixed file see docs/codex.md in the repository.

## Team analysis

Copy plugins/arqon/team to your workspace. Ask Codex to inspect Main.arq with its four sibling files, list conflicts on Ground and compare an alternative using a different beam or service elevation. Use inspect_project, query_elements, get_quantities, check_clashes and compare_projects with explicit project objects containing entry and files. Include the same projectRevision as expectedRevision on follow-up calls. Read-only analysis supports up to 128 sibling files within 256 KiB. Only a separate, complete single-file snapshot can receive a Studio proposal.

## Building from the repository

This directory contains templates. From the repository root run `npm run setup` then `npm run build:codex`. Install from dist/codex-marketplace or use the ZIP in dist/codex. The source template needs the generated server and compiler.
