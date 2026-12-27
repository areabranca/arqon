# @areabranca/create-arqon

Create a local [Arqon](https://arqon.areabranca.pt/) BIM project with Node.js 22.12+.

```sh
npm create @areabranca/arqon@rc my-house -- --template react
cd my-house
npm run setup
npm run check
npm run dev
```

Choose react, vite (default) or node. Use a new lowercase directory name. The generator writes files only. Setup resolves a lockfile, audits it before installation and rejects high or critical findings. Commit the lockfile. The starters pin the matching published RC.18.4 compiler and viewer.
