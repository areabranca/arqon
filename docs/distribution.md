# Arqon distribution

## Public core and separate viewer candidate

Use Node 24, npm 11.15.0 or later and tar. The SDK supports Node 22.12 and newer. This release has one public target, @areabranca/arqon under the rc tag. @areabranca/arqon-viewer is a separate experimental candidate. The two example browser integrations use the viewer tarball. No standalone @areabranca/arqon-react package is required.

## Stage core and approve it on npm

Configure [Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) for areabranca/arqon, workflow filename `publish.yml`, environment `npm`, with permission for `npm stage publish`. Direct publishing is unnecessary. Keep the GitHub repository variable `ARQON_NPM_PUBLISH=true`. No npm token is needed in GitHub.

1. Merge the changes into main. Once CI passes, publish a GitHub **prerelease** with tag `v1.0.0-rc.18.3` on that commit. Pushing a tag alone does not trigger staging.
2. Wait for verify and stage. The first job audits, builds, tests, checks the packed READMEs and uploads the release kit. The second uses OIDC and submits only the verified core archive under rc. Approve the GitHub environment if prompted. Copy the run ID from the workflow summary.
3. Review the exact version and source in npm account settings under **Staged Packages**. Approve with 2FA. A successful stage means approval is pending. Check for an existing submission before retrying.
4. After npm approval, open [Verify approved npm release](https://github.com/areabranca/arqon/actions/workflows/registry.yml), choose Run workflow on main and paste the original run ID. Run while the artifact is retained. The check downloads the exact public version, compares it byte for byte with the original archive and reports README or tag differences separately.
5. If the version is unavailable, check approval and registry propagation. Rerun only the read-only verification. If the bytes differ, stop and investigate. A later RC may have moved the rc tag. This process leaves latest unchanged.

```sh
npm view @areabranca/arqon@1.0.0-rc.18.3 version dist-tags dist.attestations
npm view @areabranca/arqon@1.0.0-rc.18.3 readme
```

The kit builder copies the npm file list into temporary directories and sets readme and readmeFilename in each distribution manifest. Use these tested archives for staging. The website can render differently from the registry metadata. Check the version page separately.

## Check the kit locally

Extract the complete kit. In its directory run `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum --check SHA256SUMS` on Linux. Use Node 24 and npm 11.15+ for the following commands.

```sh
node publish-rc.mjs --dry-run
node publish-rc.mjs --viewer --dry-run
```

The default is simulation. A maintainer can explicitly use `--stage` for manual submission if automation is unavailable and no submission exists. A manual submission does not provide GitHub OIDC provenance.

## Using the SDK

After publication install with `npm install --save-exact @areabranca/arqon@rc`. For repeatable builds pin the resolved version in a lockfile. Before publication use the supplied core tarball. Node reads the bundled WASM compiler locally.

```js
import { compile } from '@areabranca/arqon'
import { readFileSync } from 'node:fs'

const result = compile(readFileSync('project.arq', 'utf8'))
if (result.success) console.log(result.model.quantities)
else console.error(result.diagnostics)
```

- `compile(source)` returns a discriminated Result. Check success before accessing model. The types Model, Result and Diagnostic are exported at the root.
- `compileProject({ entry, files })` works with a project and local parts. See the project module guide for ownership.
- `await exportIFC(model)` produces the IFC4 STEP text.
- The Vite plugin `arqon()` from @areabranca/arqon/vite compiles imports of .arq files on the development server and at build time. Read the model export in browser code. Avoid importing the Node compiler into a browser bundle.
- The local viewer uses `createViewer(host, model, options)` with mode plan or 3d and optional onPick. Use show(model), fit(), setMode(mode) and dispose(). Use a sized host and WebGL 2. See integrations/react for effect cleanup.

## Run the examples locally

Keep integrations next to both tarballs. In a source checkout run `npm run setup` then `npm run release:bundle` and use the generated distribution directory. In the kit run the commands below. The included lockfile pins the dependencies tested with these archives. A high or critical finding must be resolved before continuing.

```sh
cd integrations
npm audit --include=dev --audit-level=high && npm ci --ignore-scripts
npm run node
npm run build
npm run dev
```

Visit /vite/ and /react/ on the local Vite server. The examples share example.arq. The Node example prints the building and floor names.

## Separate viewer release

The experimental viewer requires its exact public core peer. Review the browser API and scope permissions first. Only after a separate release decision, use `node publish-rc.mjs --viewer --stage` from the kit. The launcher checks the peer and registry before submission. Review and approve it separately on npm. The core workflow never submits the viewer.

## Future candidates

Update both versions, peer, tarball paths, Rust metadata, UI labels, lockfiles, plan and roadmap together. Include the roadmap row used by the release notes generator. Run `npm run release:bundle` before tagging.
