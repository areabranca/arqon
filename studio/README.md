# Arqon Studio

Run `npm run setup` then `npm run studio` at the repository root. Open the Vite URL printed in your terminal. Node 22.12+ and a browser with WebGL 2 are required. The core npm package remains usable without React, Monaco or a browser.

## Try an edit

1. Open Studios.arq. Click the rear window in the larger room or select East_View in Explorer. The window is 3.8 m wide.
2. Choose **Shared definition** to see how the margin determines glazing. Choose **Go to instance** to change only East.
3. Replace East’s width of 5 m with 6 m. The window grows to 4.8 m, West stays at 14 m² and total room area becomes 35 m². Check the result in **Floor plan** and **Takeoff**.
4. Undo, redo, then choose **Save .arq** or press Ctrl/Cmd+S. Use **Open** to load the downloaded file. Select **Quinta.arq** for a multi-floor example.
5. In **Library**, pick a floor and place an instance. Studio inserts a new declaration to the east of the existing rooms. If the project has no components, this also adds a starter room definition. Review the coordinates and use Undo to remove the edit.

On narrow screens switch between Code, View and Inspect. The properties panel is read-only. Edit the source to change values.

## Local data and diagnostics

The current draft and its last successful source are stored in browser local storage when available. They stay on this device. Switching projects preserves other drafts in memory for the current page session. Reloading restores only the active draft. Undo history is scoped to the current editing session. Save files before switching projects or clearing browser data. Browser restrictions can prevent persistence for local HTML files.

Studio accepts valid UTF-8 .arq files up to 64 KiB. Invalid edits show a diagnostic and leave the last valid preview visible. Save and Takeoff are disabled until the source compiles again. Unresolved geometry can point to its owning room. Shared components link to the instance and definition separately. The source index works on validated text and does not change IR 4.

## Distribution

`npm run build:studio` audits the lockfile, typechecks the app and creates a static build in `studio/dist`. Serve that directory with its assets and NOTICES.txt, or open Arqon-Studio.html directly. The latter embeds the editor, worker, WASM, examples, renderer and notices. No CDN is required. The production bundle is deliberately large to support a single offline file.

The existing playground is still available through `npm start` or `npm run standalone`. Keep the Studio and playground builds separate when testing them.
