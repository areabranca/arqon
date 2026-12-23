# Arqon implementation plan

The [roadmap](ROADMAP.md) covers the longer term. This plan tracks one working milestone and its successor. At each handoff, record what passed, move incomplete work forward explicitly and update both files.

## v0.4.4 · Project SDK and units

**Implemented locally for alpha.1.** A developer or an AI tool can answer “Which rooms share this wall, and how much floor area does this building contain?” from one compilation. The existing IR 4 and .arq syntax stay compatible.

| Acceptance check | Evidence |
| --- | --- |
| Resolve floor-qualified elements, including generated wall IDs | [Project tests](tests/project.test.ts) exercise Basement.Garage.west:1 and missing IDs |
| Trace adjacency and openings | Ground.Link connects Living and Kitchen and hosts D2 in [Courtyard](examples/courtyard.arq) |
| Count only indoor room boundaries | Courtyard totals 68 m². [Quinta](examples/materials.arq) totals 394 m² including the basement and 154 m² on Ground |
| Keep invalid models out of measurements | Diagnostics survive validation and queries fail with ProjectError |
| Normalize lengths and enforce dimensions | 5 m × 4000 mm yields 20 m². Area × area fails in [TypeScript](tests/public.types.ts) and at runtime |
| Verify public imports | [Package check](tools/check-package.ts) installs a tarball in a temporary project and runs a strict consumer |

Direct relationships come from the compiled model. Tracking which expression moved a room requires source references from the compiler and is deferred.

## v0.4.5 · Typed .arq imports

**Proposed next milestone.** A developer imports Courtyard in a Vite application, gets completion for Ground.Living and sees the 3D model update after editing the source.

1. Specify the module shape in an RFC. Keep the plugin optional. Use explicit floor and element names for stable typed IDs. Keep generated wall segments available through runtime lookup.
2. Build a minimal Vite fixture. Load .arq text with the existing compiler and report the file, diagnostic code and line on error. Test dev and production builds.
3. Generate per-file declarations from the same successful compilation. Add a CLI check for stale declarations. Verify that renaming Living invalidates the old lookup under tsc.
4. In development, invalidate the module on edits. Keep the last valid preview visibly marked as stale during errors. Recover on correction without losing the camera. Fail production builds on invalid input.
5. Test a clean install in CI. Edit the fixture, break it deliberately, fix it, then rename and delete the source. Check for stale declarations and duplicate viewers.

**Exit gate.** The fixture passes all five steps with no changes required for existing core-only consumers. Resolve the tradeoff between checked-in declarations and a pre-typecheck generation step in the RFC.

## Release checklist

- Run the [development commands](README.md#develop) from a clean install. Check generated contracts, native Rust tests, strict types, the WASM build and runtime tests.
- Install the packed module outside the repository. Verify declarations and runtime behavior together.
- Smoke-test the served 3D viewer and offline HTML. Check floor selection, an invalid edit, quantities and CSV output.
- Verify the upgrade patch against the preceding source archive. Compare the patched tree with the new archive.
- Review the diff, update the roadmap status and release notes, then tag and publish only after maintainer approval.
