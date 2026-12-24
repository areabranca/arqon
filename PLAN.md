# Arqon implementation plan

The [roadmap](ROADMAP.md) covers the longer term. This plan tracks one working milestone and its successor. At each handoff, record what passed, move incomplete work forward explicitly and update both files.

## v0.4.6 · Architectural detailing

**Implemented in alpha.1.** See [RFC 0006](rfcs/0006-details.md) for syntax and migration. Both the Vite fixture and playground use the same opening geometry and takeoff calculations.

- Inspect Entry in Courtyard, then switch to plan. The leaf and swing arc use the clear width between jambs.
- Select the roof from Takeoff. Courtyard has 68 m² of roof and Quinta has 120 m². Both use a 200 mm thickness.
- Export Details CSV. Check glass area and frame length against the schedule. Verify that priced quantities stay unchanged.
- Keep the existing IR 4 and Vite compatibility tests. Reject invalid frames, swing directions and roofs with diagnostics D001–D004.

## v0.4.7 · Reusable components

**Proposed next milestone.** Place a parameterized room twice in one building and update a single instance.

1. Specify typed parameters, defaults, local coordinates and instance names in an RFC. Decide how names map to the existing floor-qualified IDs.
2. Expand instances in Rust before geometry validation. Reject cycles, duplicate IDs and invalid dimensions with source diagnostics.
3. Expose stable IDs to the SDK, Vite declarations and viewer. Preserve standalone files and current project queries.
4. Test two instances with different widths. Edit one and compare wall lengths, finish areas and opening schedules.

**Exit gate.** Updating one instance leaves the other instance's IDs, geometry and quantities unchanged. The shared definition can still update both.

## Release checklist

- Run the [development commands](README.md#develop) from a clean install. Check generated contracts, native Rust tests, strict types, the WASM build and runtime tests.
- Install the packed module outside the repository. Verify declarations and runtime behavior together.
- Smoke-test the served 3D viewer and offline HTML. Check floor selection, an invalid edit, quantities and CSV output.
- Verify the upgrade patch against the preceding source archive. Compare the patched tree with the new archive.
- Review the diff, update the roadmap status and release notes, then tag and publish only after maintainer approval.
