# Arqon by Areabranca developer tools

[Documentation](README.md) · [Examples](examples.md) · [Studio project links](studio-links.md) · [PDM](pdm.md) · [Structural changes](estruturas.md)

Start in the [playground](https://arqon.areabranca.pt/#play) or read the [guide](https://arqon.areabranca.pt/#docs). The problem, the AI orientation and the bridge between tools are in [what Arqon is for](overview.md). The official website serves [Markdown](https://arqon.areabranca.pt/guide.md) and an [AI index](https://arqon.areabranca.pt/llms.txt).

## Create a project

After the first public release of @areabranca/create-arqon, use Node 22.12+.

```sh
npm create @areabranca/arqon@rc my-house -- --template react
cd my-house
npm run setup
npm run check
npm run dev
```

Templates are react, vite (default), node, team, bridge and codex. Add --bridge or --mcp as needed. For a multidisciplinary project run `npm create @areabranca/arqon@rc studio -- --template team --bridge` after publication. Build the combined team snapshot before starting MCP. The generator creates a new directory without installing packages. Setup resolves a lockfile and audits before installing. The Node example prints model information. Both browser templates compile house.arq with the Vite plugin. Keep the matching RC.18.4 core and viewer until both replacements are public. To try the generator locally before publishing, run the following from the repository root.

```sh
node packages/create-arqon/index.mjs my-house --template vite
```

## Format files

With the RC.18.6 core installed, run `npx arqon-format house.arq` for standard output. Use `npx arqon-format house.arq --check` in CI. Exit codes are 0 for success, 1 for formatting differences and 2 for input errors. Save stdout to a different file to avoid truncating the input. The formatter changes indentation and trailing whitespace while preserving line breaks and comments. Run `npx arqon-check house.arq` separately to validate the model.

## VS Code

Install arqon.vsix from the developer tools artifact using **Extensions → Install from VSIX**. Open a complete .arq model. Try Ctrl+Space, Format Document and the Problems panel. Diagnostic lines come from the bundled compiler. The extension does not follow imports. Check the assembled project in Studio. Extension version 1.0.2204 tracks RC.18.29.

## Share a model

Choose Share and review the warning before copying a link. The fragment contains the whole UTF-8 draft encoded as Base64URL, up to 12 KiB. Anyone with the link can read it. Browser history and messaging tools may retain it. Never share sensitive source. Opening a second snapshot replaces the shared slot, so download edits first. File downloads work for longer sources. Offline copies create links to the official website once the matching site is deployed.

## Build and verify the tools

Run from the repository root using Node 24.

```sh
npm run setup
npm run build:ts
npm --prefix editors/build run setup
npm --prefix editors/build run build
node tools/check-editor.mjs
npm run build:starters
```

The developer workflow builds the VSIX and the separate starter tarball in dist/developer. It never publishes. After checking the tarball, the npm organization owner can stage the new package independently of the core and viewer using a staging-capable npm CLI.

```sh
cd dist/create
node publish-rc.mjs --create --dry-run
node publish-rc.mjs --create --stage
```

Approve the staged version in npm, then verify `npm view @areabranca/create-arqon@rc version` before using the public command.
