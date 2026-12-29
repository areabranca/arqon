# Arqon for Codex

## Render a single .arq file

Ask Codex to call `render_project` with the complete authorized source and your options. In fixed-file mode omit source. A successful response contains revision metadata and a 1024 × 768 MCP image. Each request covers one floor (default first) of a standalone file up to 256 KiB. No model file is modified.

| Style | Views and use |
| --- | --- |
| technical (default) | Local Node preview with axon or top projection. Roof forms off by default. |
| realistic | Blender Cycles, procedural materials, glass for hosted form windows, grass, trees, sky and sun. |
| clay | Blender Cycles with a neutral surface for checking volumes. |
| depth | Relative camera Z image for visual guidance. Near is light, far is dark, black is background. Use the returned far distance. No terrain or lighting controls. |

Install Blender 4.3 with Cycles for the last three modes. Put blender on PATH or set ARQON_BLENDER in the server environment to the executable, e.g. /Applications/Blender.app/Contents/MacOS/Blender. Restart the MCP server after changing the environment. The local adapter passes numeric geometry and settings to a bundled script with factory settings and auto-execution disabled. The renderer uses temporary files, a four-minute timeout and a 40,000-triangle project limit. Render time depends on hardware. Try draft first.

Blender presets include exterior, south, north, east, west, axon and top. Cardinal names identify the camera side in model coordinates. For a fixed perspective use camera instead of view. Eye and target are local XYZ metres above the chosen floor, with Z up. Lens is 12–150 mm. Optional ortho gives orthographic width in metres. To reuse an exact view, add a single-line camera comment and ask for view Garden.

~~~text
// @camera Garden {"eye":[11,-13,1.7],"target":[4,2,2.1],"lens":42}
~~~

For example, use the following options alongside the source of examples/connections.arq.

~~~json
{"style":"realistic","floor":"Ground","view":"exterior","quality":"final","sky":true,"trees":true,"ground":true,"sunlight":true,"lighting":"afternoon","roof":true}
~~~

Choose morning or afternoon for illustrative light, or study for the daylight sun direction of a declared @study. No solar compliance assessment is performed. Quality draft uses 8 samples and final uses 64. Depth uses 2. Blender includes authored roof forms unless roof is false. Context is procedural, separate from the model and unrelated to the actual site. Default cameras fit the current bounds. Use the same explicit camera, floor, roof setting and lighting for revision comparisons. Disable trees and ground to isolate the building.

For realistic views inside the model bounds the renderer raises exposure. Direct sunlight through hosted glass is approximated. The renderer uses compiled slabs, conventional wall solids, forms and slats. Automatic floors use room footprints. Conventional openings are empty cuts. Blender also includes frames, panels and lintels from detailed form openings. Colours and textures are approximations. Stairs, services, furnishings, adjacent storeys and real site surveys are outside this preview. The geometryHash covers submitted triangle coordinates before scene dressing. Matching hashes do not establish completeness or certify dimensions.

[Visual review](https://arqon.areabranca.pt/render.html) compares saved PNGs locally and exports settings.json. Use the settings as tool arguments or run the following command from a built checkout.

~~~sh
node tools/render.mjs examples/connections.arq facade.png --options examples/views/exterior.json
node tools/render.mjs examples/connections.arq room.png --options examples/views/interior.json
~~~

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
