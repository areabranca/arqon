# Arqon for project teams

Arqon is the studio bridge language. Architects, specialty consultants, engineers and AI assistants work from one `.arq` source. Studio compiles that file locally, shows the rooms in 3D and plan, and derives quantity maps, licensing packs and IFC4 snapshots. The compiler stays on your machine. No account is required.

Read the [studio specification](studio.md) for roles and tool boundaries. This guide is the day-to-day path. Language details live in the [language reference](../rfcs/0021-language.md). Developer setup lives in the [README](../README.md).

## Open Studio

1. Install Node 22.12 or newer.
2. In a checkout, run `npm run setup`, then `npm run studio`.
3. Open the local URL printed in the terminal. Use a browser with WebGL 2.

You can also open the offline `Arqon-Studio.html` build after `npm run build:studio`. Keep the `.arq` file as the source of truth.

On a narrow screen, switch between **Code**, **View** and **Inspect**.

## First project

1. Choose **Studios.arq**.
2. Click the larger room or select **East** in Explorer.
3. In Properties, set Width to `6` and press Enter. Combined area changes from 31.5 m² to 35 m². The north window grows with the room.
4. Undo once to restore the original size.
5. Choose **Save .arq** or press Ctrl/Cmd+S.

Open **Quinta.arq** for a three-storey example. Open **Courtyard.arq** for a small set of named rooms.

Studio stores the current draft in this browser when local storage is available. Save the file before switching projects or clearing browser data.

## Read the model

| Control | Use |
| --- | --- |
| View / Floor plan | Orbit the 3D model or inspect one storey from above |
| Floor list | Isolate one level |
| Takeoff | Review areas, materials, openings and CSV export |
| Check source | See edition, size and repair hints |
| IFC | Download the approved building as IFC4 |

Invalid source keeps the last valid preview on screen. Save, Takeoff and IFC wait until the file compiles again.

Coordinates start at the south-west corner. X points east, Y north, Z up. Lengths in the compiled model are metres. Areas follow the room boundary and do not deduct walls or stairs.

## Edit safely

- Use Properties or **Edit room** for rectangular rooms. Shared definitions, polygons and most openings stay in the source editor.
- A padlock marks values tied to expressions or relative placement. Edit those in source.
- After a resize, check neighbouring rooms, openings and takeoff totals.
- Keep explicit floor and element names if later drawings or IFC files must keep the same references.

## Review an AI proposal

1. Open **AI**.
2. Try the local example, or write a request and choose **Copy AI prompt**.
3. Paste the prompt into Codex or another assistant you trust. The prompt contains the whole project.
4. Paste the returned JSON into Studio and choose **Preview changes**.
5. Compare **Original** and **Proposed**. Approve only if the geometry and quantities match the intent.

Studio never sends the project to an AI provider. The assistant you choose might. See the [Codex guide](codex.md).

## Take the model to CAD or BIM

Export **IFC** after the source is valid and no proposal is pending. Keep the `.arq` file for later edits. Arqon does not import IFC, SketchUp, Archicad or ZWCAD files back into the project.

See [CAD and BIM exchange](cad.md) for Archicad, SketchUp and ZWCAD.

## What Arqon does not decide

Compilation checks syntax, dimensions and geometry. It does not certify structure, fire safety, licensing or construction quantities for contract use. Portuguese and municipal screens are review aids. A professional remains responsible for the issued project.

## Limits that affect daily work

- One project file, at most 64 KiB of UTF-8 text.
- Rectangular rooms can be edited in the inspector. Other geometry is edited as source.
- IFC export is one-way coordination geometry. Wall corners can overlap. Frames and swings are simplified.
- Survey DXF import accepts one closed boundary, not a full CAD drawing.
- Browser drafts are local and can be lost if storage is unavailable.
