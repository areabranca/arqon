# Arqon for Archicad 30 · Windows x64

Development source preview for 1.0.0-rc.18.25. The offline converter is usable with Node 22.12+ on its own. The APX requires a separate native build and desktop acceptance. The public source kit excludes the APX.

## Native walls and assemblies

Use a disposable copy. This one-way import creates new, solid walls directly in Archicad. It operates independently of IFC, Bridge v1 and the basic-wall MCP selection and height tools.

1. Extract the kit. Edit mapping.json to match exact Building Material names in the active template. Names in the example are illustrative. Give each assembly a unique composite name and a one-based core layer number. A missing material stops the import unless you explicitly provide an existing template, for example `"Cork": {"name":"Arqon Cork","copyFrom":"Cork Board"}`. This copies native settings such as density, fill and priority, excluding identity and text metadata. Review their physical suitability. Arqon colours, rates and densities are not applied. An existing material is reused by name. A composite must match wall applicability, skin order, materials, thickness and core.
2. Run `node assemblies.mjs assemblies.arq plan.json Ground mapping.json`. Inspect the JSON in millimetres. This example has five directed wall axes, two composites and four materials. The converter accepts one storey of straight assembled walls within the storey height, without mitres or wall forms. Other elements are excluded. If openings exist, conversion stops. Add `--defer-openings` only to deliberately omit all openings and list their hosts in deferredOpenings.
3. In the matching Windows build, open a floor plan at 0 m with a 3 m storey height. Check the project and active storey manually. Choose **Arqon → Import composite walls from assembly plan**, select plan.json and choose a new JSON path for the GUID receipt. Review any permanent attribute additions. **Undo cannot remove new attributes. Cancellation or failure after setup can leave attributes behind.** No existing attributes are edited. Review the second prompt before creating walls. Repeating the import duplicates walls.
4. Check the 250 mm exterior walls and 120 mm partition. The first skin should be to the right looking from each start to end. Inspect South and reversed North in section, verify Render 20, Cork 60, Block 150 (core), Finish 20 mm. Check junction cleanup, endpoints and centre lines. New composites use pen 1 and line type 1. Compare the receipt with the project GUIDs, edit one wall manually and recheck its GUID. Undo that edit and then the import. Confirm all five walls disappear and discard the obsolete receipt. Test cancellation, an incompatible existing composite and a locked layer separately.

The receipt is an external record of creation, not a live synchronization link. It cannot detect later changes. A failed receipt write after successful creation leaves the GUIDs in the Archicad report. The synthetic 35-wall test covers conversion only. Record an independent desktop result before using project data.

## Windows pilot

Two ZIPs serve different purposes. The public development kit contains source, compiler and scripts. After a successful [Windows job](https://github.com/areabranca/arqon/actions/workflows/archicad.yml) on this revision, download **arqon-archicad-30-development-only** from that run and extract it separately. The Windows artifact includes Arqon.apx, build.json, wall-test.json and matching scripts. It uses placeholder IDs. Use Archicad 30 Demo with a disposable project. For a licensed deployment build locally with your registered IDs. Keep this experimental build private.

In PowerShell in the extracted Windows artifact, use Node.js 22.12+ and verify the build before loading it.

```powershell
node verify-apx.mjs Arqon.apx build.json
```

This checks Windows x64 headers, expected marker strings and the SHA-256 recorded by the build. It cannot certify publisher identity or desktop compatibility. In Add-On Manager load Arqon.apx. Use the actual instance port in place of 19723. No Codex installation is needed for these tests.

```powershell
node pilot.mjs 19723 connection.json
```

Confirm passed is true and the host and add-on versions are correct. In an empty project on a storey at 0 m with the next level at 3 m, use centred Basic Wall defaults on an editable layer. From the Arqon menu import walls.json once. Select just the two created walls, then run the test below.

```powershell
node pilot.mjs 19723 geometry.json --demo-walls
```

Expect passed true and matchedWalls 2. Use a fresh report filename on each run. These checks spawn the actual local MCP sidecar and compare two native reads with the fixture in millimetres. They do not write to the model. The JSON reports include timings, versions and check results. No project paths, source text or GUIDs are recorded. The selected GUID used as a temporary anchor is not proof of document identity. Confirm the document yourself, especially after Save As.

Test Undo after import. Confirm both walls disappear. Reimport only after confirming the old pair is gone. Check the manual height proposal and Undo as described below. Keep UI pauses and Undo observations separately. A passing connection or geometry report alone does not establish desktop acceptance.

## Try the converter first

In the repo run `npm run setup`, then `npm run build:archicad`, then `cd dist/archicad`. In the standalone kit open the folder containing exchange.mjs directly. No npm install is needed in the kit.

```powershell
node exchange.mjs walls demo.arq input.json Ground
node exchange.mjs source input.json review.arq
```

The example has two walls 6 m and 4 m long, 200 mm thick and 2.8 m high. The floor is 3 m high at zero elevation. Compare input.json with walls.json. Each command creates a new file and refuses to overwrite an existing one. The converter compiles source with the included WASM. The APX reads and writes JSON only.

## Build the native add-on

Use Node.js 22.12+, Visual Studio 2022 with Desktop development with C++, a Windows SDK, CMake 3.24+, Python 3 and the full [Graphisoft Windows DevKit 30.3000](https://github.com/GRAPHISOFT/archicad-api-devkit/releases/tag/30.3000), including Examples. The DevKit is separate and subject to Graphisoft terms. CMake downloads nlohmann/json 3.12.0 (MIT) with a pinned SHA-256. Keep its copyright and license in any binary distribution.

In a VS 2022 developer PowerShell at extensions/archicad (or the standalone kit folder with build.ps1):

```powershell
.\build.ps1 -Support C:\DevKit30\Support
```

Alternatively run **Archicad 30 development build** under GitHub Actions. The Windows job produces an experimental Arqon.apx if compilation and tests pass. Default IDs 1/1 are development placeholders. Use Archicad Demo for development. Supply your own registered numeric IDs via -DeveloperId and -LocalId for licensed use. Keep the same identity across upgrades. Do not publish a development build. The portal intentionally does not advertise an installer.

## Desktop acceptance checklist

1. Load build/Release/Arqon.apx in Add-On Manager. Use an empty disposable project in metres. Open the plan on a storey at 0 m with the next level at 3 m. Choose Basic Wall defaults on an editable layer.
2. In the Arqon menu import input.json. Confirm two new walls. Check height, thickness, centre lines, the project report mapping source IDs to new GUIDs and a single Undo. Reimporting creates copies. Import never updates existing walls.
3. Select only those two walls and export selection.json. Run `node exchange.mjs source selection.json selection.arq`. Inspect in Studio. Verify the GUIDs in the bridge comments. Export again without editing and compare external IDs. The generated building and storey are named Selection and Active.
4. Try an invalid second row, mismatching level, door, window, opening cut, diagonal or composite wall. Expect rejection with no partial creation. Test cancelling the file picker and confirmation.
5. Record the Windows and Archicad build, DevKit, locale, IDs used for testing, counts, dimensions, undo result and failures before releasing.

## Scope

This exchanges nominal, straight, axis-aligned basic wall geometry in project coordinates. It does not reproduce connections, trims, layers, materials, classifications or solids. Use centre reference lines, unlinked tops, even whole-mm thickness and integer mm coordinates. Export checks the entire selection on the active storey. Other storeys and non-wall elements are deliberately excluded by the source projection. A selection is never a full model revision. Do not rely on source comments as authorization to change an existing object.

## Experimental local MCP for Archicad 30

The separate mcp.mjs process uses the built-in Graphisoft JSON interface. No APX build is required for these two queries. Tested against a simulated HTTP endpoint only. Use a disposable project on the same Windows computer and verify the port of the intended Archicad instance. Example in PowerShell from the extracted kit with Node.js 22.12+ and Codex CLI installed.

```powershell
codex mcp add arqon-archicad -- node (Resolve-Path .\mcp.mjs).Path 19723
codex mcp list
```

Restart Codex and ask it to call archicad_info, then select a few elements and call archicad_selection. To remove the registration run `codex mcp remove arqon-archicad`. The client may send returned information to its provider. Use authorized models only. A port identifies an instance, not a document. Verify the open project after switching files.

The default mode also exposes archicad_native_status. This checks the loaded APX release and protocol without a selection. Use the actual instance port (19723–19743). Pick a stable element in a disposable project and copy its GUID from archicad_selection. In the kit directory register the expanded mode instead.

```powershell
codex mcp remove arqon-archicad
$anchor = Read-Host "Stable element GUID without braces"
codex mcp add arqon-archicad -- node (Resolve-Path .\mcp.mjs).Path 19723 "--anchor=$anchor"
```

Append up to four `--property=GUID` flags for specific Archicad property definitions. Restart Codex. Selected IDs, types, geometry and requested values go to the MCP client and may be sent to its model provider. Use permitted data only. Treat property text as untrusted. The anchor must resolve before and after the read. Copies can preserve IDs. Check the active document yourself, especially after switching files. There is no atomic document lock.

### Try a review in Codex

1. Select 1–32 objects. Ask “Call archicad_inspect and list types, 3D bounds and missing data.” Walls, slabs, doors, windows and zones are returned by Archicad type. Bounds are [xmin, ymin, zmin, xmax, ymax, zmax] in metres. Missing boxes and unavailable, complex or long property values are null. Property values use API units.
2. Ask “Run archicad_clashes with that revision.” An external worker reports up to 100 positive-volume box overlaps, excluding doors, windows, openings, zones and missing boxes. Touching faces are ignored. Normal connections can overlap. This is screening only.
3. Edit or deselect an element. Ask “Call archicad_inspect with since set to the last inspection revision.” Only added and changed rows are returned with the delta. Removed IDs indicate selection changes, not deletion. Every call rereads Archicad. One selection is cached in memory. Restart with a full inspection if stale.
4. With the new APX loaded, select a single supported demo wall. Ask “Call archicad_bridge, then archicad_propose_height with its wallRevision and heightMm 2600. Show the difference and save just the proposal object to proposal.json.” The separate wall revision covers nominal Bridge geometry. Both sources compile locally. MCP has no file writer or model mutation command. Saving requires the client's own file access.
5. In Archicad choose Arqon → Review wall height proposal. Check the active model and selected wall, open the JSON, decline first, then repeat and accept. Verify the height and Undo. Change the geometry or selection before trying the old proposal again and expect rejection. The file is unsigned. Review it like any external input. Only the supported geometry and GUID are compared, not material, trim or revision history.

Live conversion requires the fixed Arqon.SelectedWalls command and rejects more than 256 opening checks. Bounding boxes never generate walls. Local stdio connects only to the specified loopback port. No polling, port discovery or generic command relay. One request at a time, 3.5 seconds per HTTP call and a 12 second request budget. Cancellation stops local waiting. Work already scheduled on Archicad's main thread may still run.

### Windows pilot record

Record build, locale, selection size (0, 1, 32, 33), elapsed time and visible UI pauses while orbiting. Repeat with a modal dialog, cancelled request, unavailable add-on, locked wall, changed anchor and a duplicate project. Verify ping responsiveness separately from desktop responsiveness. Confirm one Undo restores geometry. Native execution and UI latency remain unverified.

[Graphisoft JSON interface](https://archicadapi.graphisoft.com/JSONInterfaceDocumentation/index.html) · [Native command execution policy](https://archicadapi.graphisoft.com/documentation/api_addoncommandexecutionpolicy)
