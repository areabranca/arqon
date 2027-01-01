# Arqon for project teams

[Documentation](README.md) · [Examples](examples.md) · [Studio project links](studio-links.md) · [PDM](pdm.md) · [Structural changes](estruturas.md)

Arqon by Areabranca is a language for architecture projects, oriented toward AI. You describe the building as text, an assistant such as Codex helps to write and check it, and you approve the result. Architects, specialty consultants, engineers and Codex work from `.arq` source. Studio compiles that source locally, shows the rooms in 3D and plan, and derives quantity maps, licensing packs and IFC4 snapshots for Archicad and other tools that import IFC. The compiler stays on your machine. No account is required.

The language exists because it is hard today for AI to work across architecture software, and hard to bridge those tools. One named source lets an assistant propose a change, and lets each application receive a checked snapshot. Read [what Arqon is for](overview.md) for the problem and the features. Read the [studio specification](studio.md) for roles and tool boundaries. This guide is the day-to-day path. Language details live in the [language reference](../rfcs/0021-language.md). Developer setup lives in the [README](../README.md).

## Open Studio

Use the hosted demo at [https://arqon-studio.areabranca.pt/](https://arqon-studio.areabranca.pt/), or run it locally:

1. Install Node 22.12 or newer.
2. In a checkout, run `npm run setup`, then `npm run studio`.
3. Open the local URL printed in the terminal. Use a browser with WebGL 2.

You can also open the offline `Arqon-Studio.html` build after `npm run build:studio`. Keep the `.arq` file as the source of truth.

Switch the interface with **EN** and **PT**. On a narrow screen, switch between **Code**, **View** and **Inspect**.

## First project

1. Choose **Studios.arq**.
2. Click the larger room or select **East** in Explorer.
3. In Properties, set Width to `6` and press Enter. Combined area changes from 31.5 m² to 35 m². The north window grows with the room.
4. Undo once to restore the original size.
5. Choose **Save .arq** or press Ctrl/Cmd+S.

## Fifteen-minute path

1. Open **Interiors.arq**.
2. Turn on **Ceilings**. The suspended panels hide the room divisions.
3. In Explorer, hide **Slabs** and **Suspended ceilings**. The rooms stay readable without a cutaway.
4. Open **Takeoff** or **Bill of quantities** and check the compiled totals.
5. Choose **Brief** to download a rendering brief and a PNG of the current view.
6. Export **IFC** after the source is valid.

The brief lists named rooms, finishes, materials, and any declared `@study` north and time. Keep the `.arq` file as the source. A render is a view of that model.

Open **Quinta.arq** for a three-storey example. Open **Courtyard.arq** for a small set of named rooms. Open **Physical.arq** to see explicit walls and a slab. Open **Envelope.arq** for the quantity schedule. Open **Networks.arq** for water, drainage, gas, electricity and air conditioning. Open **Points.arq** for sockets, lights, KNX, fixtures and irrigation. Open **Systems.arq** for alarms, data, sound, solar, hot water, heating and air conditioning. Open **Interiors.arq** for suspended ceilings and underfloor heating. Open **Shutters.arq** for shutters, boxes and motors. Open **Sills.arq** for window and door sills. Open **Slats.arq** for slat screens. Open **Team.arq** for architecture, structure, services and studies.

Studio stores the current draft in this browser when local storage is available. Save the file before switching projects or clearing browser data.

## Read the model

| Control | Use |
| --- | --- |
| View / Floor plan | Orbit the 3D model or inspect one storey from above |
| Floor list | Isolate one level |
| Takeoff | Review areas, materials, openings and CSV export |
| Quantities | Review slabs, envelopes and opening schedules when every floor is explicit and no IFC reference is attached |
| Networks | On projects with typed services, review pipes, ducts and boxes by system and export CSV |
| Bill of quantities | Count devices, fixtures and machines, measure floors, tiles, tubes and cables, and export CSV |
| Circuits | Compare electrical circuits with the Portuguese rules for dwellings and separate them by use |
| Tubes shown | Show or hide pipes, conduits and estimated runs. Takeoff always counts them and their cables |
| All services | On projects with several disciplines, show only one in plan and 3D |
| Ceilings and floors | Review suspended ceilings, what they hide or cut, and underfloor loops by manifold, and export CSV |
| Explorer slabs | Select a slab, or hide slabs and suspended ceilings, to see room divisions without a cutaway |
| Points | Review points and equipment by discipline, with circuits and missing connections, and export CSV |
| Project files | Assemble sibling `.arq` parts and review team impact |
| Studies | Responsibilities, measure, north, sun and column compression |
| Check source | See edition, size and repair hints |
| IFC | Download the approved authored building as IFC4 |
| Brief | Download a rendering brief and a PNG of the current view |

Invalid source keeps the last valid preview on screen. Save, Takeoff and IFC wait until the file compiles again.

Coordinates start at the south-west corner. X points east, Y north, Z up. Lengths in the compiled model are metres. Room areas follow the declared boundary.

## Edit safely

- Use Properties or **Edit room** for rectangular rooms. Shared definitions, polygons and most openings stay in the source editor.
- A padlock marks values tied to expressions or relative placement. Edit those in source.
- On an explicit floor, moving a room leaves walls and slabs in place. Check the enclosure after a space change.
- After a resize, check neighbouring rooms, openings and takeoff totals.
- Keep explicit floor and element names if later drawings or IFC files must keep the same references.

## Use a local IFC

1. Choose **Open .arq / IFC** and select a metric `.ifc`.
2. Create a draft from its storeys, or attach it to matching explicit floors.
3. Align the reference, then convert selected walls in **Author IFC** or one storey with **Reconcile storey**.
4. Keep the original IFC beside the `.arq` file. Reconnect it after reload before comparing a revision.

Unsupported reference products stay visible. Quantities and IFC export use authored geometry only. See the [studio specification](studio.md) for the review steps.

## Review an AI proposal

1. Open **AI**.
2. Try the local example, or write a request and choose **Copy AI prompt**.
3. Paste the prompt into Codex or another assistant you trust. The prompt contains the whole project.
4. Paste the returned JSON into Studio and choose **Preview changes**.
5. Compare **Original** and **Proposed**. Approve only if the geometry and quantities match the intent.

Studio never sends the project to an AI provider. The assistant you choose might. Ask Codex to keep `Floor.Element` names, use the current revision, and return proposal JSON. Point MCP at a complete compilable `.arq` file. See the [Codex guide](codex.md).

## Take the model to CAD or BIM

Export **IFC** after the source is valid and no proposal is pending. Keep the `.arq` file for later edits. Open that IFC in Archicad for documentation, or in SketchUp for 3D visualisation when the edition can import IFC. Studio can also open a local metric IFC as a reference and convert selected hosts. Native SketchUp, Archicad and ZWCAD files stay outside the project.

See [CAD and BIM exchange](cad.md) for Archicad, SketchUp and ZWCAD.

## What Arqon does not decide

Compilation checks syntax, dimensions and geometry. Structure, fire safety, licensing and construction quantities for contract use stay with the responsible professional. Portuguese and municipal screens are review aids. A professional remains responsible for the issued project.

## Limits that affect daily work

- Expanded source is at most 256 KiB of UTF-8 text. Team projects assemble sibling files into that limit.
- Rectangular rooms can be edited in the inspector. Other geometry is edited as source.
- MCP reads one complete compilable `.arq` file. Assemble team imports in Studio first, and carry changes approved on the combined copy back into the original part.
- IFC conversion is selective. Unsupported shapes stay as reference.
- IFC export contains authored coordination geometry. Wall corners, frames and swings remain simplified where the source does not declare more.
- Survey DXF import accepts one closed boundary, not a full CAD drawing.
- Browser drafts are local and can be lost if storage is unavailable.
