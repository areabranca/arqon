# Arqon implementation plan

The [roadmap](ROADMAP.md) covers the longer term. This plan tracks one working milestone and its successor. At each handoff, record what passed, move incomplete work forward explicitly and update both files.

## v0.4.5 · Typed .arq imports

**Implemented locally for alpha.1.** A developer imports Courtyard in a Vite application, gets completion for Ground.Living and sees the 3D model update after editing the source. The existing IR 4, .arq syntax and core-only SDK stay compatible.

| Acceptance check                      | Evidence                                                                                                          |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Optional plugin compiles .arq modules | [RFC 0005](rfcs/0005-vite.md) keeps Vite optional. [Fixture](fixtures/vite) imports Courtyard                     |
| Typed IDs follow explicit names       | `Ground.Living` completes in [lookup.ts](fixtures/vite/lookup.ts). Renaming Living fails the old lookup under tsc |
| Browser queries without the compiler  | Generated modules import `@arqon/core/project` and embed the compiled model                                       |
| Invalid edits stay visible and stale  | Dev transforms keep the last valid model. Production builds fail with file, code and line                         |
| Live preview survives edits           | The fixture accepts HMR updates, preserves the camera and disposes the previous viewer                            |

Declarations for the fixture are checked in. `npm run generate:arq` writes them from the same compilation as the module. `npm run check:arq` detects drift. Typecheck does not start Vite.

## v0.4.6 · Architectural detailing

**Proposed next milestone.** Door swings, window frames and a simple roof appear consistently in plan, 3D and takeoff.

1. Specify the detailing contract in an RFC, including which quantities change.
2. Extend the compiler and IR only after the RFC records migration for IR 4 consumers.
3. Show swings, frames and the roof in the playground and the Vite fixture.
4. Add regression examples and keep existing Courtyard and Quinta results stable unless the RFC says otherwise.

**Exit gate.** A reviewer can inspect the same opening in plan, 3D and takeoff, and the previous SDK imports still typecheck.

## Release checklist

- Run the [development commands](README.md#develop) from a clean install. Check generated contracts, native Rust tests, strict types, the WASM build and runtime tests.
- Install the packed module outside the repository. Verify declarations and runtime behavior together.
- Smoke-test the served 3D viewer and offline HTML. Check floor selection, an invalid edit, quantities and CSV output.
- Verify the upgrade patch against the preceding source archive. Compare the patched tree with the new archive.
- Review the diff, update the roadmap status and release notes, then tag and publish only after maintainer approval.
