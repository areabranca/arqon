# Arqon for Archicad 30 · Windows x64

Development source preview for RC.18.9. The offline converter is usable with Node 22.12+ on its own. The APX requires a separate native build and desktop acceptance. No precompiled or signed add-on is included.

## Try the converter first

In the repo run `npm run setup`, then `npm run build:archicad`, then `cd dist/archicad`. In the standalone kit open the folder containing exchange.mjs directly. No npm install is needed in the kit.

```powershell
node exchange.mjs walls demo.arq input.json Ground
node exchange.mjs source input.json review.arq
```

The example has two walls 6 m and 4 m long, 200 mm thick and 2.8 m high. The floor is 3 m high at zero elevation. Compare input.json with walls.json. Each command creates a new file and refuses to overwrite an existing one. The converter compiles source with the included WASM. The APX reads and writes JSON only.

## Build the native add-on

Use Visual Studio 2022 with Desktop development with C++, a Windows SDK, CMake 3.24+, Python 3 and the full [Graphisoft Windows DevKit 30.3000](https://github.com/GRAPHISOFT/archicad-api-devkit/releases/tag/30.3000), including Examples. The DevKit is separate and subject to Graphisoft terms. CMake downloads nlohmann/json 3.12.0 (MIT) with a pinned SHA-256. Keep its copyright and license in any binary distribution.

In a VS 2022 developer PowerShell at extensions/archicad (or the standalone kit folder with build.ps1):

```powershell
.\build.ps1 -Support C:\DevKit30\Support
```

Alternatively run **Archicad 30 development build** under GitHub Actions. The Windows job produces an experimental Arqon.apx if compilation and tests pass. Default IDs 1/1 are development placeholders. Use Archicad Demo for development. Supply your own registered numeric IDs via -DeveloperId and -LocalId for licensed use. Keep the same identity across upgrades. Do not publish a development build. The portal intentionally does not advertise an installer.

## Desktop acceptance checklist

1. Load build/Release/Arqon.apx in Add-On Manager. Use an empty disposable project in metres. Open the plan on a storey at 0 m with the next level at 3 m. Choose Basic Wall defaults on an editable layer.
2. In the Arqon menu import input.json. Confirm two new walls. Check height, thickness, centre lines, the project report mapping source IDs to new GUIDs and a single Undo. Reimporting creates copies. There is no update or deletion command.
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

Only API.GetProductInfo and API.GetSelectedElements are sent to the configured loopback port (19723–19743). No port scanning, polling, writes or generic command relay. Selection output contains the count and at most 100 GUIDs. A request times out after 3.5 seconds and a second concurrent query is rejected. A local timeout cannot cancel work already executing inside Archicad. Heavy analysis should run on an external snapshot. Measure UI latency on Windows before relying on responsiveness. Future native commands that modify the database must use the main thread with bounded work, human review and undo.

[Graphisoft JSON interface](https://archicadapi.graphisoft.com/JSONInterfaceDocumentation/index.html) · [Native command execution policy](https://archicadapi.graphisoft.com/documentation/api_addoncommandexecutionpolicy)
