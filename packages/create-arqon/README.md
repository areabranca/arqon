# @areabranca/create-arqon

Create a local [Arqon](https://arqon.areabranca.pt/) BIM project with Node.js 22.12+. Once the rc tag is public run the following.

```sh
npm create @areabranca/arqon@rc my-house -- --template team --bridge
cd my-house
npm run setup
npm run build
npm run dev
```

Before publication install the included tarball in a clean directory with `npm install --ignore-scripts ./areabranca-create-arqon-1.0.0-rc.18.84.tgz` then run `npx --no-install create-arqon my-house --template team --bridge`.

| Template | What to edit |
| --- | --- |
| vite (default) | house.arq and main.js for a browser viewer |
| react | house.arq and main.jsx for React |
| node | house.arq and check.mjs for compiler checks |
| team | team/Main.arq and its four sibling files, with a combined MCP snapshot after build |
| bridge | bridge.json for a separate validated .arq candidate |
| codex | house.arq with local MCP and assistant instructions |

Use --list to list templates. Add --bridge or --mcp to any template. Choose a new lowercase directory name. Generation only writes files. Setup resolves a lockfile, audits before installation and rejects high or critical findings. Commit the lockfile. The starters pin the matching public RC.18.4 core and viewer and RC.18.14 Bridge.

For team projects rebuild before each review. Run npm run --silent mcp from the project directory for stdio clients. The published core provides read_project and propose_changes. Review proposals manually. A Codex client may send data to its provider.
