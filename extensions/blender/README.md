# Arqon for Blender · RC.18.11

Experimental extension for Blender 4.3+. Blender package version 1.0.1911. Tested on Linux in Blender 4.3.2 background mode. The Python add-on ships the Bridge and Arqon WASM compiler. Install Node.js 22.12 or later separately. No network service, npm install or remote conversion is required.

## Try Pavilion

1. In Edit → Preferences → Add-ons choose Install from Disk from the menu. Select the original extension ZIP and enable Arqon for Blender.
2. If Node is unavailable to Blender, expand the extension preferences and set the absolute path to the node executable. On macOS use the path printed by command -v node in Terminal. Restart Blender after updating PATH.
3. Start with an empty scene. Use File → Import → Arqon to open the Pavilion example from the website or demo.arq inside the ZIP. Each import adds a separate collection. Frame All to locate the model.
4. In the Outliner toggle Upper to inspect the space under the slab. Floor collections contain Architecture and Structure as applicable. Select a mesh, then open the 3D View sidebar with N → Arqon. Inspect the kind, floor, host and external ID. Material Preview or Rendered mode displays the assigned finishes.
5. In Object Mode select Terrace and move 100 mm along X. Use File → Export → Arqon to create a fresh .arq file, or Arqon Bridge for .json. The active object's entire imported project is exported. Inspect the new source in Studio. Keep the original file for future edits.

## What survives exchange

- Rectangular room surfaces, explicit rectangular slabs, axis-aligned basic walls, hosted rectangular doors and windows, columns, beams and decks. The demo has two storeys. Source projection omits implicit floor slabs and excludes other disciplines, annotations, materials and parametric constraints. Forms, stairs, extra slabs, non-orthogonal walls and layered wall assemblies are unsupported.
- Bridge v1 IDs remain attached to objects and are independent of Blender object names. A project UUID separates imports. Project world coordinates use positive Z up and the scene unit scale. Keep that scale fixed. Whole millimetres are required. No adjustment of georeferenced coordinates.
- Wall openings are real cutouts. Frames, panels, glass and the 1 mm surface lift for rooms are visual details. Export uses nominal dimensions and the source identity. The Principled materials are a preview palette. Shaders and visual edits are not serialized into the source.
- Only object transforms preserving Z and orthogonal axes are supported. Move inserts and their wall together. Export checks geometry, object count, host alignment, identities and compiler validity. Do not edit the custom identity fields or use this as a general mesh converter. Unsupported joins may be viewable without an exportable projection. The converter refuses existing destinations.
- Generated source is an explicit geometry projection. It is not a lossless update to the original project. Do not replace the source with the projection.

## Build and test

From the repository root run npm run setup, npm run build:blender and bash extensions/blender/test.sh. The test requires Blender 4.3.2 in PATH. It uses a temporary preferences directory. The web bundle is assembled by npm run portal.
