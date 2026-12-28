# Arqon Studio by Areabranca

by [Areabranca](https://areabranca.pt)

Open the hosted demo at [https://arqon-studio.areabranca.pt/](https://arqon-studio.areabranca.pt/), or run `npm run setup` then `npm run studio` at the repository root. Open the Vite URL printed in your terminal. Node 22.12+ and a browser with WebGL 2 are required. The core npm package remains usable without React, Monaco or a browser.

Switch the interface with **EN** and **PT**. Arqon by Areabranca is a language for architecture projects, oriented toward AI, and Studio is where a person reviews it. A studio needs one named, checkable description that people, assistants, quantities and CAD or BIM tools can trust. Start with [what Arqon is for](../docs/overview.md), the [studio specification](../docs/studio.md) and the [project team guide](../docs/users.md). For Codex, follow [the MCP and prompt workflow](../docs/codex.md). For Archicad, SketchUp or ZWCAD, use [CAD and BIM exchange](../docs/cad.md).

## Fifteen-minute path

Choose **Interiors.arq**. Turn on **Ceilings**, then hide **Slabs** and **Suspended ceilings** in Explorer so the rooms stay visible without a cutaway. Review **Takeoff**, download **Brief** for a rendering brief and a PNG of the current view, then export **IFC**. See the [project team guide](../docs/users.md).

## Workspace

Use the left and right panel buttons to hide source or inspector. The centre button switches between model only and all panels. Layout is saved locally when storage is available. Narrow screens use Code, View and Inspect. Use the magnifier or **Alt+K** for Quick actions. Search in English or Portuguese, use the arrows and Enter to run a command, or Escape to cancel. The footer shows the package version.

For hosting use [the cPanel deployment guide](../docs/studio-deploy.md). The hosted index and offline download share the same bytes.

## Team projects and studies

Open **Team.arq**, or **Project files** with the five files in [examples/team](../examples/team). Architecture, structure, services and a reusable bay stay in sibling `.arq` files. **Studies** records responsibilities, measurements, north, sun and column compression. See [team projects](../docs/studies.md), [team review](../docs/team-review.md) and [measurements](../docs/dimensions.md).

## Explicit construction and quantities

Open **Physical.arq** for layered walls, hosted openings and a slab. Open **Envelope.arq** and choose **Quantities** to review floor outlines, slabs, voids and the opening schedule. On an explicit floor, a room edit leaves walls and slabs in place. See [construction](../rfcs/0025-construction.md) and [envelope](../rfcs/0026-envelope.md).

## Local IFC references

Choose **Open .arq / IFC** and select a metric `.ifc`. Create a draft from the storeys, or attach the file to matching explicit floors. Align with a quarter-turn and whole-millimetre offsets. Convert one host in **Author IFC**, a batch of up to 20 walls, or one storey with **Reconcile storey**. Keep the original IFC and reconnect it after reload. Quantities and IFC export use authored geometry only. See [user IFC](../rfcs/0029-user-ifc.md), [alignment](../rfcs/0030-alignment.md) and [storey reconciliation](../rfcs/0031-storey.md).

**Schependomlaan.arq** includes a bundled residential reference. Toggle **IFC reference** in the status bar, then use **Author IFC** to convert selected hosts. See [opening conventions](../rfcs/0027-openings.md) and [selective authoring](../rfcs/0028-selective.md).

## Geographic studies

Open **Cadastro.arq → Site**. View the offline parcel outline or select a municipal sheet. Use **Edit georeference and layers** to preview a new reference frame, parcel or restriction. The orange example is synthetic. Read [the measurement basis and map limitations](../rfcs/0016-geography.md) before sharing results.

## Santa Maria da Feira

Choose **Feira.arq → Site → Editar enquadramento**. The example is a simulation. Confirm the legal regime, official map sheet, frontage, threshold and exclusions before using project data. Compare **Feira-B.arq** to see how reducing the upper floor changes the floor area ratio. See [the municipal guide](../rfcs/0015-feira.md).

## Field readiness

Open **Field.arq → Site → Check public case**. The demo remains blocked. For an authorized study use **Verify original files** with the boundary, controls, zoning and completed assessment. Recheck after each saved decision. [Review protocol and privacy](../rfcs/0020-readiness.md).

## Independent comparison

Choose **Field.arq → Site → Run independent GIS checks**. Inspect the agreement count and returned review separately. For other studies export a blank template under **External assessment**. [Comparison contract and examples](../rfcs/0019-validation.md).

## Field review

Open **Field.arq → Site** to inspect the returned case. **Fetch DGT CRUS** sends the bounding box to DGT only on request. For local use, select an archived GeoJSON alongside the DXF. [Formats, privacy and approval sequence](../rfcs/0018-field.md).

## Survey studies

Open **Survey.arq** or **Survey-B.arq** and inspect **Site**. Use **Import survey GeoJSON** on a georeferenced parcel, preview the differences and apply to save separate evidence. Simulations stay labelled in reports. [Examples and file formats](../rfcs/0017-survey.md).

## Site studies

Choose **Parcel.arq** or **Parcel-B.arq**. In **Site → Parcel and limits**, enter the vertices, per-edge setbacks and surface assumptions. Save the parcel, then save the .arq document. Compare floor plan and 3D, and export the Portuguese sheet or JSON. Review [the measurement basis](../rfcs/0014-planning.md) before using the results.

## Portuguese pre-checks

Open **Accessibility.arq** for a two-storey study. In **PT**, inspect the kitchen gap and upper landing. Use **Element evidence** to record field measurements. See [the accessibility guide](../rfcs/0013-accessibility.md).

Open **Portugal.arq** and choose **PT**. Use **Element evidence** to record deductions and a detail reference. Select a finding, preview a correction and verify the resulting geometry. **Relatório PT** downloads a printable Portuguese HTML sheet. The JSON export includes the source revision. See [the PT guide](../rfcs/0012-portugal.md) for limitations.

## Coordinate disciplines

Select **Coordination.arq**. The AI tab has architecture, structure and service layers. Click the clash badge to reopen the panel. Try **Preview route** and compare the vertical shift. Inspect headroom and connections separately. See [the coordination guide](../rfcs/0011-coordination.md) for IFC export and BCF assignment.

Select **Networks.arq** to see pipes, ducts and boxes coloured by system. Hide the architecture layer in the AI tab to inspect buried drains and risers. **Networks** lists sizes, counts and lengths. See [service networks](../rfcs/0032-services.md).

Select **Points.arq** and switch to plan to see the map of sockets, switches, lights, KNX devices, fixtures and irrigation. **Points** lists circuits, commands, connected pipes and anything still missing. See [points](../rfcs/0033-points.md).

Select **Systems.arq** for alarms, data, sound, solar panels, hot water, heating and air conditioning. Use **All services** in the status bar to show one discipline in plan and 3D. **Points** has its own filter for the list and the CSV. See [building systems](../rfcs/0034-building-systems.md).

Select **Interiors.arq** for suspended ceilings and underfloor heating. Turn on **Ceilings** to see the panels, their heights and the lights. **Ceilings and floors** lists voids, items to review and pipe lengths by manifold. In Explorer, select a slab or hide **Slabs** and **Suspended ceilings** to read the room layout without a cutaway. **Brief** downloads the rendering brief and a PNG of the current view. See [interiors](../rfcs/0035-interiors.md).

**Tubes shown** in the status bar shows or hides pipes, conduits and estimated runs. **Takeoff** always counts them, with their cables. See [tubes and cables](../rfcs/0036-installation.md).

**Bill of quantities** counts every device, fixture and machine, and measures floors, wall tiles, tubes and cables. Filter it by floor or chapter. See [quantities](../rfcs/0037-quantities.md).

Select **Circuits.arq** and open **Circuits**. The list compares each circuit with the Portuguese rules. **Apply to the source** separates the circuits by use, and Undo reverses it. See [circuits](../rfcs/0038-circuits.md).

Select **Shutters.arq** for shutters and blinds with boxes in the wall, inside or outside. See [shutters](../rfcs/0039-shutters.md). Select **Sills.arq** for window and door sills. See [sills](../rfcs/0040-sills.md). Select **Slats.arq** for slat screens. See [slats](../rfcs/0046-slats.md).

## Export IFC4

Click **IFC** to download every storey, including hidden levels. The file contains authored geometry. Reference IFC products stay out. IFC export pauses on invalid source or when showing proposed geometry. Approve or discard the proposal before exporting. Use **Save .arq** to retain the editable source. See [IFC exchange](../rfcs/0010-ifc.md).

## Review an AI change

Choose **AI** and preview the sample. Use **Original** and **Proposed** to compare in 3D or plan. Inspect the quantities and source edits before approving. See [the workflow and MCP configuration](../rfcs/0009-review.md) for using an external assistant.

## Resize and move a room

Select **East** in Explorer or click its floor. Under Properties, set Width to 6 and Depth to 4, then choose **Apply** or press Enter. The combined area changes from 31.5 to 38 m². Undo once to restore both dimensions. Position fields use the south-west corner in metres. Commas and decimal points are accepted.

Choose **Edit room** in 3D or Floor plan. The outline shows the proposed footprint. Drag the side handles to resize, or the centre handle to move. Changes use 10 cm steps relative to the starting dimensions. Hold Shift for 1 cm steps. You can also focus a handle and press an arrow key. Use Properties for millimetre precision. Turn off Roof to expose the room, or select its floor for a clearer view.

Release to commit one edit. Escape cancels a drag. A red outline indicates that the compiler rejected the candidate. Correct it or release to keep the original source. After applying, check dependent rooms and takeoff quantities. A room anchored to the edited room may also move.

A padlock marks values linked to expressions or relative placements. Edit those in source. Instances inherit width and depth until an edit adds a local override. Polygon boundaries and shared component definitions are still edited in source.

## Try a source edit

1. Open Studios.arq. Click the rear window in the larger room or select East_View in Explorer. The window is 3.8 m wide.
2. Choose **Shared definition** to see how the margin determines glazing. Choose **Go to instance** to change only East.
3. Replace East’s width of 5 m with 6 m. The window grows to 4.8 m, West stays at 14 m² and total room area becomes 35 m². Check the result in **Floor plan** and **Takeoff**.
4. Undo, redo, then choose **Save .arq** or press Ctrl/Cmd+S. Use **Open .arq / IFC** to load the downloaded file. Select **Quinta.arq** for a multi-floor example.
5. In **Library**, pick a floor and place an instance. Studio inserts a new declaration to the east of the existing rooms. If the project has no components, this also adds a starter room definition. Review the coordinates and use Undo to remove the edit.

On narrow screens switch between Code, View and Inspect.

## Local data and diagnostics

The current draft and its last successful source are stored in browser local storage when available. They stay on this device. Switching projects preserves other drafts in memory for the current page session. Reloading restores only the active draft. Undo history is scoped to the current editing session. Save files before switching projects or clearing browser data. Browser restrictions can prevent persistence for local HTML files.

Studio accepts valid UTF-8 .arq files up to 256 KiB, and local metric IFC files within the reader limits in [RFC 0029](../rfcs/0029-user-ifc.md). Invalid edits show a diagnostic and leave the last valid preview visible. Save and Takeoff are disabled until the source compiles again. Unresolved geometry can point to its owning room. Shared components link to the instance and definition separately. The source index works on validated text and does not change IR 4.

## Distribution

`npm run build:studio` audits the lockfile, typechecks the app and creates a static build in `studio/dist`. Serve that directory with its assets and NOTICES.txt, or open Arqon-Studio.html directly. The latter embeds the editor, worker, WASM, examples, renderer and notices. No CDN is required. The production bundle is deliberately large to support a single offline file.

The existing playground is still available through `npm start` or `npm run standalone`. Keep the Studio and playground builds separate when testing them.


## Language check

Choose **Check source** in the status bar to see the edition, source size and repair hints. On a valid unmarked project without a review journal, choose **Pin language edition** and save a copy. Undo reverts the marker. [Review the migration rules](../rfcs/0022-migration.md) before reusing proposals or assessments.
