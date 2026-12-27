# Arqon documentation, extensions and interactive playground

For the deployable website with a local installer mirror, follow [the portal build](../docs/portal.md). The lightweight commands below use the public GitHub release feed without a local mirror.

Use Node 24 from the repository root. The site has its own lockfile and uses the checked-in WebAssembly compiler. A Rust build is optional.

```sh
cd site
npm run setup
npm run dev
```

Open the URL Vite prints. Try changing a room width, then switch between **Plan** and **3D view**. Select a diagnostic to jump to the line. The viewer keeps the last successful model visible while you fix errors. Drafts stay in memory while switching examples. Download the edited .arq before reloading or closing the page.

Use #docs, #language, #api, #integrations, #agents, #examples and #play/house as URL fragments. Share creates a public-readable snapshot of up to 12 KiB in the URL fragment. Example links open the built-in source on a new visit. The editor supports one file at a time. Use [Studio](https://arqon-studio.areabranca.pt/) for multi-file projects. Compilation happens in the browser. A successful build does not certify a design or establish regulatory compliance.

## Build and distribute

- Run `npm run build` for the static website, then `npm run preview` to test it over HTTP. Serve the contents of dist/ at the root or a subdirectory. Preserve the assets folder and serve .wasm as application/wasm.
- Run `npm run offline` to also generate dist/Arqon-Playground.html. Open that file directly in a modern browser with WebGL enabled. External reference links require internet access.
- The portal workflow produces separate website, download and standalone artifacts. Publish the contents of the website artifact to your static host.

Setup and builds stop on high or critical npm audit findings. The build checks TypeScript, all nine sample projects, full Arqon snippets, quantities, change review and IFC export. The browser uses this checkout's compiler and runtime. The viewer and SDK checks pin the published RC.18.4 pair so the site can build before the current candidate reaches npm. Update both dependencies together.

## Edit documentation

Edit guide.md and preserve the five chapter boundaries (a line containing three hyphens). Only trusted repository Markdown is rendered as HTML. Update public/llms.txt when adding reference links. Keep examples.json and the example imports in main.ts in sync.
