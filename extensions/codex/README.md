# Arqon for Codex

## Render a single .arq file

Ask Codex to call `render_project` with the complete authorized source and your options. In fixed-file mode omit source. A successful response contains revision metadata and a PNG. The default covers the first floor of a standalone file up to 256 KiB. No model file is modified.

| Style | Views and use |
| --- | --- |
| technical (default) | Local Node preview with axon or top projection. Roof forms off by default. |
| realistic | Blender Cycles, procedural materials, glass for hosted form windows, grass, trees, sky and sun. |
| clay | Blender Cycles with a neutral surface for checking volumes. |
| depth | Relative camera Z image for visual guidance. Near is light, far is dark, black is background. Use the returned far distance. No terrain or lighting controls. |

Install Blender 4.3 with Cycles for the last three modes. Put blender on PATH or set ARQON_BLENDER in the server environment to the executable, e.g. /Applications/Blender.app/Contents/MacOS/Blender. Restart the MCP server after changing the environment. The local adapter passes numeric geometry and settings to a bundled script with factory settings and auto-execution disabled. The renderer uses temporary files, a four-minute preview timeout (20 minutes for HD and UHD) and a 40,000-triangle project limit. Render time depends on hardware. Try draft first.

Blender presets include exterior, south, north, east, west, axon and top. Cardinal names identify the camera side in model coordinates. For a fixed perspective use camera instead of view. Eye and target use XYZ metres relative to the chosen floor or global coordinates in building mode, with Z up. Lens is 12–150 mm. Optional ortho gives orthographic width in metres. To reuse an exact view, add a single-line camera comment and ask for view Garden.

~~~text
// @camera Garden {"eye":[11,-13,1.7],"target":[4,2,2.1],"lens":42}
~~~

For example, use the following options alongside the source of examples/connections.arq.

~~~json
{"style":"realistic","floor":"Ground","view":"exterior","quality":"final","sky":true,"trees":true,"ground":true,"sunlight":true,"lighting":"afternoon","roof":true}
~~~

Choose morning or afternoon for illustrative light, or study for the daylight sun direction of a declared @study. No solar compliance assessment is performed. Quality draft uses 8 samples and final normally uses 64. Depth uses 2. Blender includes authored roof forms unless roof is false. Context is procedural, separate from the model and unrelated to the actual site. Default cameras fit the current bounds. Use the same explicit camera, floor, roof setting and lighting for revision comparisons. Disable trees and ground to isolate the building.

### Calibrated review and local catalogue

Run the following command after build:ts with Blender 4.3 on PATH. Use a fresh output name.

~~~sh
node tools/render.mjs examples/lounge.arq salon.png --options examples/views/calibrated.json
~~~

The Cycles PNG is the authoritative image. Preserve it together with the review JSON. Verify referenceHash against the PNG bytes before comparing alternatives. The example uses a synthetic calibration and fictional prices.

- Set enhance to true only for realistic renders. The default is off. A second opaque pass in the same scene records normalized camera depth (near white) and classes (red architecture, green assets, black context). The editable mask excludes background, silhouettes, sharp RGB changes and depth breaks. Glass is treated as opaque for guides. Thin features and reflections can still be ambiguous.
- A local single-hidden-layer network fits a linear output to random nonlinear features of neighbouring pixels, class and depth. It learns from up to 40,000 eligible pixels of the reference. The output is a conservative denoising proposal, with changes capped at eight 8-bit values per channel. When fewer than 256 pixels qualify it copies the original. It cannot verify materials or reconstruct unseen geometry. No remote inference or downloaded weights.
- The CLI writes .depth.png, .mask.png, .editable.png and .enhanced.png beside the original. Compare hashes and pixel counts in .review.json. If the optional pass fails and the renderer can return the original, the CLI retains the reference and reports the error. MCP returns metadata, the original, then the four PNGs in that order. Use the CLI for large responses.
- Under Studies in Studio, choose a declared material, a rendered sRGB swatch and a corresponding reference under matched light. The renderer multiplies the base colour by target/observed in linear RGB. It reports gains and clipping and rejects near-black samples and simultaneous external colour maps. Iterate with fixed exposure and camera. This estimates diffuse colour only. Neither an uncalibrated photo nor the demo swatches establish a physical match.

#### Furniture and estimates

Under Studies → Furniture, load a local JSON snapshot matching examples/views/areabranca.json. This proposed Leg-Up exchange format has no live API dependency. In legup.catalogue/1 specify EUR, the demo flag and up to 500 unique products with sku, supplier, name, built-in asset ID, hex color and unitCents (integer or null for unknown). Import clears previous product links. Select the matching product for each piece. Only the linked products travel with exported settings. Keep confidential supplier data local.

The 3D preview uses simplified volumes, only while Studies is open. It does not update BIM quantities. Export the settings and furniture estimate before leaving Studies. Quantities count placements by SKU, including repeated curtains. Missing prices and unmatched items are separate from the subtotal. Prices assume the listed size and do not infer VAT, discounts, delivery or installation. Check supplier dimensions and approve the estimate manually. A complete demo remains fictional.

### Interior rendering and asset library

Open Lounge.arq in Studio → Studies → Rendering. The furniture panel adds, moves, rotates and removes pieces in render settings. The optional 3D preview leaves the .arq unchanged. Save settings before switching projects. The sample uses a 21 mm Salon view and a second Reading camera.

Use the bundled lounge.arq and lounge.json with render_project, or from the repository after build:ts run

~~~sh
node tools/render.mjs examples/lounge.arq salon.png --options examples/views/lounge.json
~~~

For a project-specific request, supply the complete source and adapt these options to its coordinates.

~~~json
{"style":"realistic","profile":"interior","view":"Salon","temperature":5900,"assets":[{"id":"sofa","at":[3.4,4.72,0],"rotation":0,"color":"#b8856a"},{"id":"rug","at":[3.5,3.38,0],"size":[4,3,0.02]}]}
~~~

- Up to 48 pieces. Built-in IDs are sofa, chair, table, rug, curtain, art, pendant, plant and lamp. The table includes styling objects. Lamps contribute light in realistic mode. Use the base centre in metres, rotation about +Z in degrees and optional local XYZ size in metres. The front faces −Y at zero degrees. Colour affects the main finish. Place art at its lower edge and pendants at their lowest point. Check collisions and clearances manually.
- The interior profile defaults to no ground or trees and reduces indirect light noise. Standard and interior final quality target 64 samples. Presentation raises the final limit to 128. Use temperature for camera white balance (2000–10000 K). Area lights support optional target XYZ and size (disk diameter in metres). Oversized images may exceed client time limits.
- Compare a furnished frame with assets set to [] using the same camera. geometryHash covers the architectural triangles. assetHash covers placement settings. Compare libraryHash too for external content. These hashes do not measure photographic fidelity. Furniture stays outside the bill, IFC and building dimensions. Depth and clay retain placed assets. Depth uses the building range and can clip distant props.

#### Local libraries

Only the repository CLI accepts a trusted local manifest. Use Blender 4.3 with its glTF importer enabled. Keep models, maps and panoramas inside the manifest directory. Use self-contained static GLB 2.0 files with embedded buffers, no external URIs, animations, rigs, lights or cameras. Prepare models in metres with the desired origin. Use a single root mesh when overriding size. Keep total referenced files below 256 MiB.

~~~json
{"models":{"AB_Chair":"chair.glb"},"maps":{"Oak":{"color":"oak.jpg","normal":"object-normal.png","roughness":"rough.png","height":"height.png"}},"environment":"studio.hdr"}
~~~

Use asset ID AB_Chair in settings. Maps target a declared material ID. Colour uses sRGB. Other channels use data values. Projection is box mapped, normal maps use object space and height produces bump shading only. Use HDR or EXR for the environment. Disable sunlight when the panorama already includes a strong sun. Use only assets you have rights to use.

Generate the optional portable catalogue in a new directory and replay the same layout.

~~~sh
blender -b --factory-startup --python-exit-code 1 -P tools/export-furniture.py -- furniture
node tools/render.mjs examples/lounge.arq portable.png --options furniture/layout.json --library furniture/library.json
~~~

Portable meshes retain basic materials. Procedural textures, render-only lights and per-instance tinting are specific to the built-in version. This is a local Areabranca example catalogue. It has no live Leg-Up access or verified supplier specifications.

### Whole buildings and finishes

Use `scope: "building"` with Cycles to apply each compiled elevation once, including negative levels. Omit floor. For an isolated floor specify its name with no scope. Technical mode remains single-floor. In Studio open Cedar.arq, then Studies → Rendering to download settings. For the full lighting and landscape recipe use the repository example.

~~~sh
node tools/render.mjs examples/cedar.arq garden.png --options examples/views/garden.json
~~~

Try this with the same source through render_project.

~~~json
{"style":"realistic","scope":"building","view":"Garden","resolution":"1080p","materials":{"Oak":{"texture":"wood","color":"#916440","roughness":0.42,"scale":0.8}}}
~~~

- Choose preview (1024 × 768), 1080p (1920 × 1080) or 4k (3840 × 2160). Wide frames crop a fixed perspective vertically. Use the CLI for large images if your MCP client limits time or response size.
- Materials are keyed by exact declared ID. A render override takes precedence over the compiled appearance. For plain textures the renderer recognizes common names such as Oak and Lime. Explicitly override with plain to suppress inference. Finishes include wood, stone, tile, plaster, concrete, metal and plain. Use roughness and metalness from 0 to 1, hex colour and scale from 0.05 to 20. These procedural approximations leave the source and bill unchanged. Inspect the returned finishes.
- Realistic mode accepts up to 32 aimable disk lights with at (XYZ), watts (1–5000) and color (#RRGGBB). Override automatic exposure with −6 to 6 stops. With trees enabled, treePositions replaces the default layout with up to 12 [x, y, size] triples in metres (size 1–20). Ground defaults just below the lowest solid. Set groundLevel to the site elevation to conceal basements. All landscape is illustrative.
- The model includes slabs, forms, slats, simplified beams, columns, decks, stair treads from the level below, roof forms and flat roofs over the envelope or room footprints. Conventional walls use their first assembly layer. Conventional openings use closed panels with nominal 50 mm frames when unspecified, thin reflective glass and simplified doors. Hosted form fills follow their details. Optional render-only furniture. No MEP, hardware, complete finish build-ups or terrain survey. Explicit slab openings depend on declared voids.
- Inspect storeys and compare geometryHash across passes with identical scope and roof. The hash covers triangle coordinates before scene dressing. Matching hashes do not establish completeness or certify dimensions. Use a fixed camera and resolution to compare revisions.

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

Generative review in the Arqon source checkout
https://github.com/areabranca/arqon/blob/main/docs/generative.md

After a masked Cycles render, use `node tools/generative.mjs prepare salon.png guides`. Obtain permission before sending client images to a provider. Import a PNG with `node tools/generative.mjs apply salon.png variant candidate.png 0.5` and compare with `node tools/visual-review.mjs salon.png review.html variant`. Inspect the raw frame and drift map. Keep Cycles authoritative. Use `node tools/office-pilot.mjs salon.png source.arq catalogue.json estimate.html` for the source-checked draft. Never treat demo prices as supplier quotes.

For architectural exteriors use render_project with style realistic, scope building, profile exterior, roof enabled and a fixed camera. Keep the same view to compare wall systems. In a source checkout, use `node tools/facade.mjs examples/cedar.arq lsf option.arq` for a separate conceptual variant. Choices are masonry, lsf and icf. Verify openings, wall thickness and junctions. See https://github.com/areabranca/arqon/blob/main/docs/facades.md

Use `node tools/junctions.mjs input.arq details.html` in the built source checkout to inspect wall joints, sections and visual frame dimensions. For photorealistic exteriors request profile exterior and enhance true, then prepare the original, depth and segmentation for approved image editing. Use the complete AI candidate for presentation only. Check roof lines, openings and cladding against Cycles. See https://github.com/areabranca/arqon/blob/main/docs/junctions.md
