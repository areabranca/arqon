# Arqon implementation plan

The [roadmap](ROADMAP.md) covers the longer term. This plan tracks one working milestone and its successor. At each handoff, record what passed, move incomplete work forward explicitly and update both files.

## v0.4.7 · Reusable components

**Implemented in alpha.1.** See [RFC 0007](rfcs/0007-components.md), the [Studios example](examples/components.arq) and [component tests](tests/components.test.ts).

- West and East use one definition. Changing East’s width leaves West’s geometry, IDs, schedule and material quantities unchanged.
- Common expressions use the placed room’s dimensions. Changes to shared defaults reach instances without an override.
- Rust expands the rooms and validates their host walls and openings. Native, WASM and Vite consumers use the same IR 4.
- The playground keeps separate drafts of Studios and Quinta. Vite generates IDs from the two compiled fixtures.

## v0.5 · Arqon Studio

**Proposed next milestone.** Edit the building source and inspect the resulting geometry in a React application.

1. Keep React outside the core package. Add a Studio fixture and smoke-test its lifecycle, including disposal of WebGL resources.
2. Associate selections with source ranges. For components, distinguish the instance declaration from its shared definition.
3. Add source navigation, undo and redo. Mark the last good preview as stale on errors and disable stale exports.
4. Save and reopen a project locally. Test with both Studios and Quinta.

**Exit gate.** Select East’s window, navigate to the correct declaration, resize one instance, undo, redo, save and reopen. Preserve the other instance and camera throughout the edit.

## Release checklist

- Run the [development commands](README.md#develop) from a clean install. Check generated contracts, native Rust tests, strict types, the WASM build and runtime tests.
- Install the packed module outside the repository. Verify declarations and runtime behavior together.
- Smoke-test the served 3D viewer and offline HTML. Check floor selection, an invalid edit, quantities and CSV output.
- Verify the upgrade patch against the preceding source archive. Compare the patched tree with the new archive.
- Review the diff, update the roadmap status and release notes, then tag and publish only after maintainer approval.
