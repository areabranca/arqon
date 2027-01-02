# Arqon for Archicad 30 · Windows x64

Development source preview for 1.0.0-rc.18.84. The offline converter is usable with Node 22.12+ on its own. The APX requires a separate native build and desktop acceptance. The public source kit excludes the APX.

## Leg-Up and Areabranca templates

Run `node simulate-project.mjs .` inside the extracted kit with Node 22.12+. The simulator uses a temporary folder, synthetic bytes in place of a PLN and a loopback mock. It exercises two revisions, a 2.4 m window in r2, five walls, four deferred openings, project checks and both MCP tools. It cannot certify an APX or a real template.

### Leg-Up export adapter

Run the following command inside the kit. The example uses synthetic fields and lists r2 first. Row order never selects the revision.

~~~powershell
node legup.mjs legup-export.example.json DEMO legup-map.json normalized.json
~~~

Copy legup-map.json privately to adapt another authorized local JSON export. The project, latest and rows fields are dot-separated paths from the document root. The revision, source and optional checksum fields are relative to each row. Omit the checksum key only if the exporter supplies none. In that case the adapter computes a digest without verifying the original. Each source must be a complete standalone program. Paths never load linked files or execute code. Identifiers can be ASCII codes or nonnegative safe integers. Preserve leading zeros as strings.

The adapter compiles every revision, checks configured checksums and rejects duplicates, missing latest, mismatched projects and existing output files. It retains only project and revision IDs, source and its digest. Both files are limited to 4 MiB and the input to 100 revisions. Keep the output private because comments in source may identify clients. The example map still needs comparison with a real export.

### Local input contract

Use legup-demo.json as an example of the **proposed local interchange format**. There is no remote Leg-Up endpoint, login or write-back. Export one project with an explicit latest ID and unique revision IDs. Each source is a complete standalone .arq string with its lowercase SHA-256 over exact UTF-8 bytes including line endings. Pass the desired ID explicitly even when choosing latest. The preview reports both IDs. Export again to see newer revisions. Only use trusted files. Hashes detect drift and do not authenticate the exporter.

### Prepare a private office profile once

1. On Windows in Archicad 30 choose New from your approved Areabranca .tpl. Set the active plan, linked libraries, single-leaf door and window defaults, surfaces and building materials. Save an empty local project without walls as Base.pln. Close it and keep this master read-only. Check external library paths remain valid in a copy. Do not rename a .tpl to .pln.
2. On a disposable copy use **Arqon → Capture door and window defaults**. Copy door.uid and window.uid from the resulting JSON into the library fields in a private copy of areabranca.example.json named office.json. Set the template version, source floor, Archicad storey index, exact surface names and assembly mapping. Surface checks verify availability only. Check material appearance in Archicad. The example expects a 3 m storey at 0 m.
3. Set seedSha256 to the approved digest from PowerShell `(Get-FileHash .\Base.pln -Algorithm SHA256).Hash.ToLowerInvariant()`. Keep private profiles, seeds and client exports outside the repository and public site. Change profile version when the office standard changes.

### Run a disposable pilot

In PowerShell from the kit, use separate private paths for actual customer files.

~~~powershell
$job = @("normalized.json","DEMO","r2","office.json","Base.pln")
$review = node project.mjs preview @job | ConvertFrom-Json
$review
~~~

Check the project, revision, building, template, floor and counts before creating a new directory. Creation copies the approved PLN and saves source.arq and binding.json. It never switches the active project. Discard incomplete directories after a failed copy.

~~~powershell
node project.mjs create @job Pilot $review.token
~~~

Open the indicated PLN in Pilot with the matching APX. Do not save or edit it yet. Select the intended plan and check it is empty. Replace 19723 with the instance port.

~~~powershell
node project.mjs check @job Pilot 19723
node mcp.mjs 19723 --project @job Pilot
~~~

The optional stdio server offers **archicad_project_preview** and **archicad_project_check** without path arguments or write access. Stop it before resuming the shell. The check compares the exact local path and saved bytes, APX release, active index and levels, zero existing walls, loaded default part UIDs and surface names. It cannot rule out other unsaved elements or validate every library. Try a second copy, a wrong storey and a missing surface first.

~~~powershell
node project.mjs walls @job Pilot 19723
~~~

This repeats checks before writing a fresh Pilot/walls.json for **Arqon → Import composite walls from assembly plan**. Keep the active project unchanged and recheck the path manually before importing. The standard assembly plan is portable and cannot enforce the project binding after export. Attribute creation may persist after Undo. Keep the receipt and follow the hosted opening procedure with Pilot/source.arq and the same mapping. This handoff covers one floor of straight assembly walls. Openings are deferred and other geometry is excluded.

### Desktop validation

For this test stop after generating walls.json and before importing anything. Use a disposable saved local PLN with no existing walls, the same port and the matching APX. Do not save the project between observations. Close any earlier MCP process. If using the Windows pilot artifact, check its build manifest first with `node verify-apx.mjs Arqon.apx build.json`.

1. Open a different copy and confirm that the first command below rejects it. Restore the correct copy and run the command again. Confirm the floor and template manually. Keep the reports in Pilot.
2. Import Pilot/walls.json via **Arqon → Import composite walls from assembly plan** and choose Pilot/walls-created.json for the receipt. Before further edits run the second command. It compares all wall GUIDs with the receipt and verifies the mapped building materials and composites exist by name. Check geometry, layer order, materials and UI responsiveness visually.
3. Use Archicad Undo once for the wall operation. Run the third command before making any more changes. Confirm that walls disappeared and review retained attributes. Do not use this test to remove attributes in a production file.

~~~powershell
node desktop.mjs before @job Pilot 19723
node desktop.mjs imported @job Pilot 19723
node desktop.mjs undone @job Pilot 19723
~~~

Each successful step creates a new desktop-PHASE.json, bound to the workspace, revision, port and host build. Use a fresh copy for a repeat. The present array follows materials then assemblies in walls.json. retainedAfterUndo counts new attribute names still present. Unrelated elements, material settings and the operator's actual Undo gesture cannot be inferred. The three observations are unsigned. They exclude raw paths, source, GUIDs and names, but include linkable hashes. Desktop acceptance remains pending until a reviewer checks the trial. A failed check after import does not roll back Archicad. Inspect the project before retrying.

## Bidirectional opening synchronization

This pilot covers one selected native door or window created with the hosted opening workflow. It compares its GUID and host GUID with the opening receipt, the current Arqon source and a fresh Archicad reading. It never replaces an element. It does not synchronize entire projects, materials, library parameters, swings, object families, walls or GDL objects.

### Start in a disposable copy

1. Use the matching Windows APX on a saved local project. Follow the [opening pilot](#native-doors-and-windows) to place the openings once. Keep the final opening receipt as created.json. The wall receipt alone is insufficient. Verify the active project and plan manually. A copy with the same project name and GUIDs cannot be distinguished.
2. Select exactly one imported opening, for example Ground.View on North. Use the correct port for that Archicad instance. In the extracted kit run the preview. It reads a complete compiled .arq and the receipt on each call.
3. For the demo, change the width of View from 2 m to 2.4 m in your working source. Preview again and check base, source and native values in millimetres. Copy the new revision into REV below. Keep the offset at 1000 mm. The target centre along the reversed host should move from 2000 to 2200 mm.
4. Only use the output command appropriate for the direction under review. Each output must be a new file.

```sh
node sync.mjs 19723 openings.arq created.json
node sync.mjs 19723 openings.arq created.json to_archicad REV change.json
```

Choose **Arqon → Review opening synchronization** with the same opening selected. Review the project, host and opening GUIDs and the before/after fields. Decline first. Try again and confirm. The add-on rechecks selection and native state, masks only changed fields in one Undo command and reads back the result. Proposals are unsigned. The add-on cannot see changes to your source after export. Regenerate the file after any edit.

For the reverse test change a dimension in Archicad, preview again, then use the current revision.

```sh
node sync.mjs 19723 openings.arq created.json to_source REV candidate.arq
```

Review candidate.arq in Studio. Only explicit, editable opening literals are supported. The compiler verifies the candidate before export. After accepting the changes in the working source, preview again. When both sides agree, use the new revision to save a separate checkpoint.

```sh
node sync.mjs 19723 openings.arq created.json checkpoint REV next.json
```

Use next.json in place of created.json for later reviews. Only the selected row advances. Undo in Archicad does not rewind files. Preview again after Undo. Keep project files, receipts and proposals private.

### RC.18.61 round-trip pilot

Use one disposable saved local PLN, the matching Windows APX and this kit. Use an empty evidence directory for each series. The APX binds new opening receipts to a SHA-256 digest of Archicad's exact UTF-8 project path, the floor index and opening orientation. A rename, path alias or Save As may block a matching file. This is a path check, not a persistent project identifier. A replacement at the same path with copied GUIDs is indistinguishable by path alone. Back up the PLN, source and previous receipts and never switch copies mid-series.

An older opening receipt starts as `unbound`. Confirm the correct document and original host in person. With the original dimensions unchanged on both sides, use `node sync.mjs 19723 current.arq old.json bind REV bound.json` after preview. Repeat for each intended opening, using the last bound file. Bind all intended rows before the first checkpoint. The CLI has exclusive creation semantics. This operation only writes a new local receipt. MCP cannot bind or edit a PLN.

Use the final creation or bound receipt as `evidence/initial.json`. Use the real port instead of 19723 if different. For the first cycle, start with the window selected, edit its width in current.arq and run the following from the kit in PowerShell.

```powershell
$base = 'evidence/initial.json'
$preview = node sync.mjs 19723 current.arq $base | ConvertFrom-Json
$preview
node sync.mjs 19723 current.arq $base to_archicad $preview.revision change1.json
```

Open the proposal through the local review menu. Confirm only the intended changes. If disconnected, preview again before retrying. An already applied change will be converged. Save, close and reopen the same PLN and select the original GUID. If the menu was cancelled, no checkpoint is due. After acceptance use a new preview.

```powershell
$agreed = node sync.mjs 19723 current.arq $base | ConvertFrom-Json
if ($agreed.status -ne 'converged') { throw 'Investigate before continuing' }
node sync.mjs 19723 current.arq $base checkpoint $agreed.revision evidence/step1.json
$repeat = node sync.mjs 19723 current.arq evidence/step1.json | ConvertFrom-Json
if (!$repeat.readyForReadback) { throw 'Keep the earlier receipt and investigate' }
node sync.mjs 19723 current.arq evidence/step1.json verify $repeat.revision evidence/proof1.json
node roundtrip.mjs evidence
```

Keep each receipt and proof. For cycle two, use step1.json as the base, edit the window in Archicad, preview, export via to_source and review the candidate in Studio. Accept the candidate as current.arq only after review. Repeat the checkpoint and verify steps with step2.json and proof2.json. Continue numbering through 20, alternating directions for ten changes to the same window and ten to the same door. Never overwrite evidence. Archive each source revision separately. Restart MCP against the new receipt after advancing. The MCP equivalent of verify is archicad_sync_verify with the latest preview revision.

The report checks receipt continuity, target and dimensions, stable document, matching readbacks and product build. A fresh verification rereads the selection and input files. Changed object stamps invalidate old previews. Stamps can change across reopen without invalidating geometry. The sampleComplete flag counts changes. Unsigned local evidence cannot independently prove reopening, the origin of edits, the absence of duplicates or successful Undo.

Record the operator, build, opening and host GUIDs, edit direction, timings, unrelated parameter values and element counts. Test Undo and a conflicting edit on a separate copy or before continuing the series. Check a cancelled menu, stale proposal and interrupted connection. Confirm zero unintended edits or duplicates. Preserve a new checkpoint only after matching readback. A changed parameter outside the captured dimensions, library UID, orientation and host data may need manual review. Keep desktopValidation pending until a professional has reviewed the real PLN and supporting evidence.

### Conflicts and scope

The four fields are width, height, near-jamb offset and sill relative to the wall bottom. A field changed on only one side follows that side. Identical concurrent edits converge. Changes to different fields combine if the result passes validation. When the same field diverges, append source or native to the output command to explicitly resolve conflicting fields. Review the result on both sides, preview between operations and update the checkpoint last. Do not reuse stale revisions. Opening dimensions must resolve to whole millimetres. The selected wall must remain a straight centred composite in the original direction. The native check limits neighboring openings to 64 per type and independent cut checks to 256 per project.

### Codex and MCP

Use absolute paths and bind only the intended project. In PowerShell from the extracted kit:

```powershell
codex mcp add arqon-sync -- node (Resolve-Path .\mcp.mjs).Path 19723 --sync (Resolve-Path .\openings.arq).Path (Resolve-Path .\created.json).Path
```

Ask Codex to call archicad_sync_preview and show the three sets of values. With that revision, archicad_sync_to_archicad prepares a proposal, archicad_sync_to_source prepares a compiler-checked change request and archicad_sync_checkpoint verifies agreement. For conflicts use the optional prefer argument with source or native. These tools do not write files or edit the model. The CLI above exports review copies. Restart with the new receipt after a checkpoint. Selection reads are on demand and scheduled on the Archicad main thread. Measure UI responsiveness on the actual project before expanding the scope.

## Parametric GDL slat screens

This pilot creates one editable Object per Arqon slats declaration. It does not import arbitrary GDL, update existing objects or write through MCP. The add-on contains its own fixed scripts. The source kit exposes copies in Slats-Parameters.gdl, Slats-Plan.gdl and Slats-Model.gdl for inspection. These text files are not installable GSM binaries.

### Convert without Archicad

Use Node 22.12 or later from the extracted kit. Edit slats-map.json with the exact **Surface** names present in the target template. The Oak and Steel names are examples. If a screen has no material, provide a top-level defaultSurface. Missing names stop conversion or native preflight. Existing surfaces are reused without editing them.

```sh
node gdl.mjs slats.arq screens.json Ground slats-map.json
```

Check the output before placement. Lengths in JSON are millimetres. Each row describes an axis-aligned footprint at the minimum X and Y corner. The run is count × slat width + (count − 1) × clear gap. The add-on rotates Y screens 90° and shifts the insertion point by one depth in positive X. Other storeys and non-screen elements are excluded.

### Windows pilot for GDL

1. Use a disposable saved local project in Archicad 30 with an editable embedded library. Load the matching development APX. Select a plan at elevation zero with a 2.7 m storey height for the demo.
2. Run **Arqon → Install Arqon Slats v1** once. The installer requests separate confirmation and refuses to replace an existing part. **Undo does not remove a library installation.** If installation fails, inspect the embedded library for a partial entry before retrying.
3. Choose the installed **Arqon Slats v1** as the default in Object Settings. Verify that you trust this specific part. The add-on checks the selected name, identity and scalar parameter types, not the contents of third-party library scripts.
4. Choose **Arqon → Import parametric slat screens**, pick screens.json and choose a new JSON path for the receipt. Confirm the project, storey, library UID, screen count and surfaces. Import only once. Repeating creates duplicates.
5. Check the two GUIDs against the receipt. In plan and 3D, verify Partition has 25 oak slats running along Y from (2325, 275) mm with a 3650 × 150 mm run and depth. Its top is 2700 mm. Screen has 15 steel slats along X from (6900, 80) mm, starts 450 mm above the storey and ends at 2250 mm.
6. In Object Settings change Partition's clear gap from 100 to 80 mm. Its run should change from 3650 to 3170 mm while preserving count and GUID. Check the stamp-free plan rectangles and 3D blocks. Undo the edit, then undo placement. Both screens should disappear while the library part remains. Discard the stale receipt. Separately test an incorrect default, a missing surface, locked layer and cancellation.

| GDL parameter | Type | Meaning |
| --- | --- | --- |
| arq_count | Integer | 1–256 upright slats |
| arq_width | Length | Width of one slat along the run |
| arq_gap | Length | Clear distance, including zero |
| arq_depth | Length | Thickness across the run |
| arq_height | Length | Height above the insertion level |
| arq_surface | Surface | Existing Archicad surface |

GDL lengths use metres. The parameter script derives A, B and ZZYZX. Position, angle and base level are native element properties. Receipts capture the original plan, library UID and object GUIDs. Edits in Archicad do not propagate to the source file. Verify actual script execution and dimensions on the target installation before production use.

## Native slabs, roofs and zones

This is a create-only pilot. Use a disposable saved local file with editable layers. Run the converter in the extracted kit with Node 22.12 or later.

```sh
node surfaces.mjs surfaces.arq plan.json Ground
```

1. Inspect plan.json. The file contains just one storey. Coordinates, elevations, vertical thickness and rise are in millimetres. Divide area2 by 2,000,000 to obtain projected square metres after deducting holes. Check the building, storey and outlines before continuing.
2. Load the matching development APX. Select a Basic slab, a Basic single-plane roof and a valid zone category as tool defaults. On the active floor plan check the project, layer visibility and storey manually. For this example the storey starts at 0 m and is 3 m high. Matching elevations alone cannot identify a document.
3. Choose **Arqon → Import slabs, roofs and zones**, select plan.json and specify a new receipt file. Review counts and projected areas. Confirm once. Repeat imports create duplicates. The local receipt links source IDs and individual plane IDs to new GUIDs. If receipt writing fails, check the Archicad report before taking further action.
4. Verify the 220 mm slab top at storey level, the 2 × 2 m through-hole and 44 m² net slab area. Check the L-shaped Studio (9 m²) and Office (12 m²) stamps. These are manual zones whose boundaries stay fixed after a wall edit. Zone category rules may change scheduled areas. Confirm the four roof planes meet without gaps, project to 48 m² and rise from 3 to 5 m at the underside. Vertical thickness is 200 mm. The sloped planes use perpendicular thickness and vertical edge trims.
5. Check every receipt GUID and Undo the batch. All seven elements should disappear together. Discard the receipt after Undo. Test cancellation, mismatched levels, invalid rings and locked layers. Confirm no partial batch survives a failed creation. Record desktop observations separately from converter tests.

### Scope

- Explicit floor slabs include additional plates and internal voids. Automatic floors use one slab per space, including stair wells and the pool level adjustment. Only rooms produce manual zones. Tool defaults supply materials and zone category.
- Flat room roofs, horizontal XY roof profiles, constant-thickness XZ/YZ folded sections, hip and cross forms convert to independent single-plane roofs. Shared external IDs group planes in the receipt. Each plane has its own # suffix. No associative multi-plane roof or automatic junction editing is implied.
- Unsupported roof cuts, shifts, drainage details, tapered profiles and non-integral millimetre vertices stop conversion. Check the exported plan before import. Native limits include 1,024 points per ring, 2,048 vertices per element, 32,768 per batch, 4,096 elements and 1 km per footprint axis. Plans over 4 MiB are rejected.
- Other elements use separate workflows. This command does not create walls, openings, stairs or GDL objects. There is no automatic update or write through MCP.

## Native doors and windows

This is a two-step, create-only desktop pilot. Work in a **saved local copy** with editable layers. A wall receipt and opening receipt are local records, not synchronized project state. The existing MCP tools do not write openings.

1. Match mapping.json to the template as described below. From the extracted kit run the first command. Check the five directed wall axes and four deferred openings.
2. On the active 0 m plan (3 m storey height), run **Arqon → Import composite walls from assembly plan** with hosts.json. Save the new wall receipt as walls-created.json. Reuse an existing matching RC.18.25 receipt if those walls were already created. Do not import walls twice.
3. Set the Archicad Door and Window tool defaults to loaded single-leaf parts, for example via Favorites. Choose a left-hand door as the baseline. Use **Arqon → Capture door and window defaults** and save defaults.json. This records the local project name, library part names, IDs and reflection. Keep it private. Capture again if you change the project or settings.
4. Run the second command and inspect openings.json before importing. Distances are millimetres. Offset starts at the wall's directed start and ends at the near jamb. Native centre distance is offset plus half the width. The sill is relative to the wall bottom. Left uses the chosen hand, right mirrors it. Frames are recorded for review. Actual frame, reveal, marker and other parameters use the current Archicad defaults. Verify them manually. Double-leaf families are excluded.
5. Choose **Arqon → Import hosted doors and windows** with openings.json, choose a fresh receipt path and confirm. Check the active document yourself. The add-on compares the project name and the target wall GUIDs and geometry. Copies with identical names and GUIDs cannot be distinguished. Hosts with existing doors, windows or standalone cuts are refused.

```sh
node assemblies.mjs openings.arq hosts.json Ground mapping.json --defer-openings
node openings.mjs openings.arq walls-created.json mapping.json defaults.json openings.json
```

### Desktop acceptance

Check Entry and Link on South and Divider, View on reversed North (centre x=6 m, y=5 m) and Garden on East. Both windows have 800 mm sills and 1500 mm height. Compare GUIDs and dimensions against the receipt. Test duplicate import, changed host, wrong project, changed default, locked layer, cancellation and incompatible library dimensions. Verify a failed batch leaves no partial openings. One Undo should remove all four openings while retaining the five host GUIDs. Discard the obsolete opening receipt after Undo. If saving the receipt fails after placement, use the Archicad report instead of repeating the import.

The Windows workflow exercises a synthetic 35-wall, 26-opening plan through the portable C++ validator. This does not test the Archicad user interface, GDL behavior or an actual customer model.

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

## Office reconciliation

Run the three desktop checks above in a private copy with up to 512 straight composite walls before creating openings. Use a matching APX. The imported step matches each GUID to its receipt row, checks storey, directed start and end, base, height, thickness, centred reference, orientation, profile and assigned composite. It compares each layer in order by mapped building material index, thickness and core flag. The 0.000001 mm allowance handles floating-point roundoff only. The pilot expects exact model dimensions.

On mismatch no successful imported report is written. For example, 3.layer2.material refers to the third wall in walls-created.json and its second layer. Compare the mapping and active template before retrying. Do not repeat import into an occupied file. The report counts layer instances across walls. Checks do not cover the properties behind a material name, junction cleanup, finishes, structural performance or automatic repairs. Record observed desktop results and visual discrepancies separately.
