# Arqon 1.0.0-rc.1 · evaluation guide

This release candidate preserves edition 1, model format 4, proposal format 1 and MCP protocol 2025-06-18. Existing .arq projects can stay unmarked. See the [language reference](0021-language.md) and [migration guide](0022-migration.md). No field approval or stable npm publication is implied.

## Try a design change

Open Arqon Studio locally and select Studios.arq. The East studio is 5 m wide, with 17.5 m² of floor area. Select AI and enter a request to widen Ground.East to 6 m. Use the prompt with a trusted AI client only if you can share the project. The prompt contains the entire source. For local testing, use the JSON fixture below instead.

From a checkout with Node 22.12+, Rust 1.85.0 and wasm32-unknown-unknown, run the following commands.

```sh
npm run setup
npm run build
node tools/example-review.mjs review-demo
```

Open review-demo/Studios.arq in Studio, paste review-demo/proposal.json into the AI panel and select **Preview changes**. Compare Original and Proposed. Total area increases from 31.5 to 35 m². Inspect the window and walls. Reject keeps the original file. Repeat and approve to save the edited source. Compare it with Preview.arq and export IFC4. The IFC header includes a timestamp. Reusing the request on the changed source must fail because its revision is stale.

For an MCP client, configure an executable of `node` with the absolute paths of dist/sdk/mcp.js and the project as its two arguments. Call read_project with an empty object, then propose_changes with the current revision and operations. Keep human approval in Studio. The server offers no write tool. See [AI review](0009-review.md).

## Contract freeze

The fixture fixtures/compatibility/edition-1.json was captured from 9413af2 with the locked TypeScript compiler. It covers the export map, runtime names of 13 modules, 25 reachable TypeScript declaration files, 7 commands, 3 schemas, version constants and EBNF. The checker normalizes line endings. Declaration formatting and internal types can still trigger a review. The separate model and ID replay checks behavior on the shipped corpus.

Run `npm run check:contracts` after building. To investigate a mismatch, save `node tools/contracts.mjs --print` to a separate file and diff it against the fixture. Document the compatibility impact and add migration tests before consciously revising any baseline. Do not refresh it in CI.

## Browser evaluation

After building Studio, use a Python environment with Playwright and its Chromium browser installed. Run `python tools/browser-check.py` or set CHROMIUM to a compatible executable. Three fresh browser contexts load the offline HTML, import generated grids, isolate the top floor and check the source. Times include automation overhead, two animation frames and WebGL finish after the expected room count appears.

| Operation | Median ms |
| --- | ---: |
| Open Studio with two rooms | 830.7 |
| Load 100 rooms on four floors | 681.2 |
| Load 1,000 rooms on twenty floors | 2853.8 |
| Isolate 50 rooms on the top floor | 259.7 |

Local Chromium 158, 1440 × 930, headless with software graphics enabled. These synthetic grids do not represent complex project geometry or establish interactive frame rates on client hardware.

## Release procedure

1. Use a clean checkout and run `npm run setup` then `npm run release:bundle`. The latter runs release verification and retains the exact tarball tested by the isolated consumer. Inspect the results under dist/release/1.0.0-rc.1. Verify with `sha256sum --check SHA256SUMS` from that directory.
2. Alternatively run **Prepare release candidate** manually in GitHub Actions. It builds an artifact with read-only repository permissions. Browser measurement is a separate manual check. The workflow never publishes.
3. Review the tarball contents and run `npm publish ./areabranca-arqon-1.0.0-rc.1.tgz --access public --tag rc --dry-run` from the artifact directory. Keep the candidate off the latest tag. Public release and tagging require a separate maintainer decision.
4. Before stable release, test an authorized external project with independent architecture and engineering review. Check quantities, drawings and imported IFC against the source. Resolve discrepancies and repeat [field readiness](0020-readiness.md) with an authorized survey, current matching municipal evidence and professional declarations. The public simulation must remain blocked.
