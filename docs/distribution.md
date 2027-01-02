# Arqon distribution

[Official documentation](https://arqon.areabranca.pt/#docs) · [Playground](https://arqon.areabranca.pt/#play) · [Developer tools](https://github.com/areabranca/arqon/blob/main/docs/developers.md)

## Core and browser viewer

Use Node 24, npm 11.15.0 or later and tar. The SDK supports Node 22.12 and newer. The core and browser viewer use the rc tag and require matching versions. Each package has its own approval. The two example browser integrations use the viewer tarball. No standalone @areabranca/arqon-react package is required.

## Stage core and approve it on npm

Configure [Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) for areabranca/arqon, workflow filename `publish.yml`, environment `npm`, with permission for `npm stage publish`. Direct publishing is unnecessary. Keep the GitHub repository variable `ARQON_NPM_PUBLISH=true`. No npm token is needed in GitHub.

1. Merge the changes into main. Once CI passes, publish a GitHub **prerelease** with tag `v1.0.0-rc.18.84` on that commit. Pushing a tag alone does not trigger staging.
2. Wait for verify and stage. The first job audits, builds, tests, checks the packed READMEs and uploads the release kit. The second uses OIDC and submits only the verified core archive under rc. Approve the GitHub environment if prompted. Copy the run ID from the workflow summary.
3. Review the exact version and source in npm account settings under **Staged Packages**. Approve with 2FA. A successful stage means approval is pending. Check for an existing submission before retrying.
4. After npm approval, open [Verify approved npm release](https://github.com/areabranca/arqon/actions/workflows/registry.yml), choose Run workflow on main and paste the original run ID. Run while the artifact is retained. The check downloads the exact public version, compares it byte for byte with the original archive and reports README or tag differences separately.
5. If the version is unavailable, check approval and registry propagation. Rerun only the read-only verification. If the bytes differ, stop and investigate. A later RC may have moved the rc tag. This process leaves latest unchanged.

```sh
npm view @areabranca/arqon@1.0.0-rc.18.84 version dist-tags dist.attestations
npm view @areabranca/arqon@1.0.0-rc.18.84 readme
```

The kit builder copies the npm file list into temporary directories and sets readme and readmeFilename in each distribution manifest. Use these tested archives for staging. The website can render differently from the registry metadata. Check the version page separately.

### Diagnose ENEEDAUTH on a GitHub runner

The staging jobs use GitHub Actions OIDC. A local `npm login` only updates the developer's machine. Leave interactive login and long-lived npm tokens out of these workflows.

1. Check the failed job's package, version and timestamp. Look for an existing submission in **Staged Packages** and check the exact public version with `npm view <package>@<version> version`. Skip retries for a pending or published version.
2. In that package's [Trusted Publisher settings](https://docs.npmjs.com/trusted-publishers/), check the GitHub owner `areabranca`, repository `arqon`, environment `npm` and the filename below. Each package needs its own configuration. Allow staged publishing only.

| npm package | Workflow filename | Read-only check from a maintainer's terminal |
| --- | --- | --- |
| `@areabranca/arqon` | `publish.yml` | `npm trust list @areabranca/arqon` |
| `@areabranca/arqon-viewer` | `viewer.yml` | `npm trust list @areabranca/arqon-viewer` |
| `@areabranca/arqon-bridge` | `bridge.yml` | `npm trust list @areabranca/arqon-bridge` |

The [npm trust commands](https://docs.npmjs.com/cli/v11/commands/npm-trust/) may prompt for 2FA. If the settings match, check that the staging job has `id-token: write`, runs on a GitHub-hosted runner and uses a version of npm that supports `npm stage publish`. Confirm the verified archive is still available before retrying only the failed job. For a new viewer submission use the matching core workflow run ID.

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
- The browser viewer uses `createViewer(host, model, options)` with mode plan or 3d and optional onPick. Use show(model), fit(), setMode(mode) and dispose(). Use a sized host and WebGL 2. See integrations/react for effect cleanup.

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

## First viewer publication

1. Confirm core approval first. Run **Verify approved npm release** with the core run ID and leave **Also verify the approved viewer archive** unchecked. Wait for success.
2. Download `verified-rc` from the original **Stage core release candidate** run. Extract it and open the directory containing SHA256SUMS. Check the sums and run the viewer dry run above. Review the browser examples before submission.
3. In a terminal signed in to npm with write access to the areabranca scope, run the following commands. The launcher checks the matching public core version and stages the verified viewer archive under rc.

```sh
npm whoami
node publish-rc.mjs --viewer --stage
npm stage list @areabranca/arqon-viewer
```

4. Review the viewer name, version and shasum in npm Staged Packages. Approve with 2FA. If the command timed out, check the list before another attempt.
5. Run **Verify approved npm release** with the original core run ID again, this time checking **Also verify the approved viewer archive**. Both public downloads must match the original build.

## Subsequent viewer submissions with GitHub Actions

Configure a separate npm trusted publisher on @areabranca/arqon-viewer for areabranca/arqon, workflow filename `viewer.yml`, environment `npm`, stage permission only. Set the repository variable `ARQON_VIEWER_PUBLISH=true` when ready for the first automated viewer submission. After core approval, dispatch **Stage viewer release candidate** on main with the original core run ID. It verifies the public core before staging the original viewer artifact. Approve the viewer separately, then check both packages as described above. Use one submission method per version.

## Install after both approvals

```sh
npm install --save-exact @areabranca/arqon@1.0.0-rc.18.84 @areabranca/arqon-viewer@1.0.0-rc.18.84
```

For browser usage and React cleanup see the [viewer guide](https://github.com/areabranca/arqon/tree/main/packages/viewer).

## Future candidates

Update both versions, peer, tarball paths, Rust metadata, UI labels, lockfiles, plan and roadmap together. Include the roadmap row used by the release notes generator. Run `npm run release:bundle` before tagging.

## Bridge publication

The Bridge package is independent of the core and viewer. From a clean checkout after setup run the commands below. The package check installs the exact tarball offline and exercises the CLI. Keep the staging kit separate from the public offline examples.

```sh
npm run build:bridge
node tools/publish-rc.mjs --bridge --dry-run
```

The authorized owner can run `node tools/publish-rc.mjs --bridge --stage` with an npm CLI supporting staging. Inside the extracted release kit use `node publish-rc.mjs` with the same flags. Approve on npm and verify the rc tag and downloaded archive before announcing availability. For subsequent RCs configure the Bridge package on npm with GitHub Actions, owner areabranca, repository arqon, workflow bridge.yml and environment npm. Leave direct publish and tag management disabled. The release workflow checks a prerelease tag on main and stages the verified artifact in a separate OIDC job. Only that job gets id-token write. A manual run also requires an RC tag. Do not retry an already staged version. After approval check the rc tag and compare the public tarball with the verified-bridge artifact.

## First create-arqon release

Run `npm run build:starters`. In dist/create or the extracted owner kit verify SHA256SUMS, run `node publish-rc.mjs --create --dry-run` and use `node publish-rc.mjs --create --stage` for the authorized submission. Approve on npm before using the public command. The Bridge workflow does not publish this package.

### Recover from E401 during manual staging

A dry run checks the archive and command without authenticating a submission. If npm reports `E401` or `ENEEDAUTH`, sign in from your own terminal and confirm the account has publishing access to the `@areabranca` scope.

```sh
npm login --auth-type=web --registry=https://registry.npmjs.org/
npm whoami --registry=https://registry.npmjs.org/
npm stage list @areabranca/create-arqon --registry=https://registry.npmjs.org/
```

Check **Staged Packages** in your npm account for the exact version before retrying. If it is already pending, review that submission. If it is absent and the version is still unpublished, run `node tools/publish-rc.mjs --create --stage` from the repository root. Keep credentials and verification codes private. GitHub Actions uses its own trusted publisher configuration.

## Viewer and Bridge owner setup

Before the next release, run the [read-only checks](#diagnose-eneedauth-on-a-github-runner) as a package owner. If a package has no trusted publisher, run only its corresponding command below. Review the proposed staging permission and complete 2FA locally. If a publisher already exists, compare its settings with the table before making any changes.

```sh
npm trust github @areabranca/arqon-viewer --file=viewer.yml --repo=areabranca/arqon --env=npm --allow-stage-publish --no-allow-publish
npm trust github @areabranca/arqon-bridge --file=bridge.yml --repo=areabranca/arqon --env=npm --allow-stage-publish --no-allow-publish
```
