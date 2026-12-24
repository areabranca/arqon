# Arqon implementation plan

The [roadmap](ROADMAP.md) covers the longer term. This plan tracks one working milestone and its successor. At each handoff, record what passed, move incomplete work forward explicitly and update both files.

## v0.5.1 · Direct room editing

**Implemented in alpha.1.** See the [edit contract](rfcs/0008-room-edits.md) and [tests](tests/room-edit.test.ts).

- Set metre values in the inspector or manipulate the projected room footprint in plan and 3D.
- Compile a source proposal before applying it as one undoable edit. Preserve literal units, expressions, comments and other instances.
- Verify that moving East into West rejects the edit and leaves the saved source unchanged. Check cancellation, undo, redo and reopening.
- Keep shared definitions, polygon geometry and opening parameters in the source editor for now.

## v0.5.0 · Arqon Studio

**Implemented in alpha.1.** See the [Studio guide](studio/README.md) and [navigation and placement tests](tests/studio.test.ts).

- React and Monaco live in the Studio app. The core runtime retains its existing public API and IR 4.
- The editor links a selected opening to its instance or shared definition. Generated walls fall back to their owning room where possible.
- Valid edits update the original viewer. Invalid edits retain the last good model and pause exports.
- The library inserts an undoable placement. Save and reopen the .arq source to transfer a project. Browser storage restores the active draft.
- Check keyboard navigation, the local HTML build and the responsive layout alongside the automated checks.

## v0.6 · Reviewable AI changes

**Proposed next milestone.** Allow a tool to propose a change to an identified element, preview its effects and request human approval.

1. Extend the room edit API with typed opening operations and a base revision for each explicit target.
2. Compile candidate source separately and return diagnostics, changed elements and quantity deltas. Keep the original file untouched.
3. Compare the original and proposed models in Studio. Allow acceptance, rejection and undo. Reject proposals against stale revisions.
4. Expose read and proposal methods through an optional MCP adapter. Keep approval in Studio and avoid adding provider dependencies to the core.

**Exit gate.** Propose widening East from 5 to 6 m. Show the area change and window change, preserve West, reject an obsolete proposal and undo an approved one.

## Release checklist

- Run the [development commands](README.md#develop) from a clean install. Check generated contracts, native Rust tests, strict types, the WASM build and runtime tests.
- Install the packed module outside the repository. Verify declarations and runtime behavior together.
- Smoke-test the served 3D viewer and offline HTML. Check floor selection, an invalid edit, quantities and CSV output.
- Verify the upgrade patch against the preceding source archive. Compare the patched tree with the new archive.
- Review the diff, update the roadmap status and release notes, then tag and publish only after maintainer approval.
