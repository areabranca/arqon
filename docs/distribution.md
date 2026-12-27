# Arqon distribution

## Public core and separate viewer candidate

Use Node 24, npm 11.5.1 or later and tar. The SDK supports Node 22.12 and newer. This release has one public target, @areabranca/arqon under the rc tag. @areabranca/arqon-viewer is a separate experimental candidate. The two example browser integrations use the viewer tarball. No standalone @areabranca/arqon-react package is required.

## Manual core fallback for the maintainer

Unzip the publication kit and open a terminal in the folder containing SHA256SUMS. Check that you control the **areabranca** organisation or user scope at [npm](https://www.npmjs.com/). Obtain write access before proceeding. A registry 404 does not establish ownership. Authenticate only in your own terminal and approve the npm prompt. Keep tokens out of source control and chat.

```sh
npm login --registry=https://registry.npmjs.org/
npm whoami --registry=https://registry.npmjs.org/
node publish-rc.mjs --dry-run
```

Check the proposed package name, version and public file list. The launcher checks the core archive against SHA256SUMS and reads its internal manifest. Verify the SHA256SUMS file against the original build artifact when transferring it between machines. Use `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum --check SHA256SUMS` on Linux. Only run the following command when ready for a public and immutable release.

```sh
node publish-rc.mjs --publish
npm view @areabranca/arqon@rc version dist-tags --registry=https://registry.npmjs.org/
```

The launcher publishes the tested core tarball with public access and the rc tag. It does not publish the viewer. If the version already exists or a newer RC is live, stop and prepare a new version. Do not retry an uncertain upload until checking the registry.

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

## Subsequent GitHub prereleases

Configure the [npm trusted publisher](https://docs.npmjs.com/trusted-publishers/) for areabranca/arqon, workflow filename publish.yml, environment npm. Allow direct npm publish for this workflow. Create that GitHub environment with required reviewers. Set the repository variable ARQON_NPM_PUBLISH to true only when ready to enable publication. The manual candidate workflow remains read-only. Publish a GitHub **prerelease** with a new tag matching the version prefixed by v. Use a commit already on main. The release workflow checks out the tag, runs tests, verifies tarballs and checksums, and passes the artifact to a separate GitHub-hosted job with OIDC permission. Only that job publishes core. No npm token is stored. The public GitHub/npm combination supports automatic provenance on trusted releases. The first manual upload has no CI provenance.

Update the root and viewer versions, core peer, local tarball paths, Rust metadata, UI labels, lockfiles, plan and roadmap together. Include the roadmap row so the release notes generator can build CHANGELOG.md. Run the entire bundle check before tagging. A stable release needs a separate maintainer decision.

## RC.18.2 release checklist

1. Merge the changes into main and confirm CI passes. The packed consumer test compares both READMEs with their sources, checks repository links, type-checks both examples and runs the SDK example in isolation.
2. Check the npm environment reviewers and the repository variable before publishing a GitHub prerelease tagged `v1.0.0-rc.18.2`. A tag push alone does not trigger publication. Approve the deployment if prompted.
3. Inspect the verify, publish and registry jobs. The final job downloads the public rc tag and compares its bytes with the verified core archive. If this job fails, inspect the published version before doing anything else. A successful upload is immutable.
4. Run `npm view @areabranca/arqon@rc version dist-tags dist.attestations` and inspect provenance on npm. This release intentionally leaves latest unchanged. Open the version-specific npm page to check rendering. Registry metadata and website rendering can differ.

## Viewer candidate

The viewer manifest targets a public experimental RC with an exact core peer. The core workflow and launcher never publish it. Review browser compatibility and the public API separately. From the verified kit directory, after validating SHA256SUMS, inspect the proposed publication without uploading anything.

```sh
npm publish ./areabranca-arqon-viewer-1.0.0-rc.18.2.tgz --ignore-scripts --dry-run --access public --tag rc --registry=https://registry.npmjs.org/
```

Before a separate first release confirm the matching core is public, verify scope permissions and review the packed files. Configure a separate trusted publisher for the viewer before automating later versions.
