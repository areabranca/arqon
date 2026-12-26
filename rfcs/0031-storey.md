# RC.9 · Whole-storey wall reconciliation

## From IFC to an editable storey

Open a local metric IFC and [check alignment](0030-alignment.md). Start a new IFC draft or attach to a matching explicit project. Select **Reconcile storey** in the status bar and choose a floor. This workflow needs the local IFC reference. The bundled space study uses a separate curated catalog.

1. Review the counts. The inventory includes every displayed reference wall on this floor. Candidates are rectangular walls that passed the reader's screen. Remaining unsupported walls stay visible as reference only. Products without usable meshes never enter this inventory.
2. Check any blocked rows. The compiler tests candidates together in descending net volume, with GlobalId breaking ties. A blocked candidate leaves the previous successful draft unchanged. Nearby IDs are geometric hints. Exclude a proposed neighbour to test a different combination. This greedy order does not guarantee a maximum set.
3. For bases below their storey, optionally preview a reduction to the preceding provisional reference floor height. Review the original and proposed values. Existing geometry, floor dependencies and the compiler constrain this change. A reduced height may preclude other walls later. Never infer adequate headroom from a successful compile.
4. Save the JSON report and inspect the proposed .arq. Matched and proposed rows contribute to the displayed comparison. Divergent authored walls, excluded rows and unresolved reference products stay outside that subtotal. Candidate volume includes blocked and excluded candidates where measured. The report compares millimetre geometry. Independently measured source volumes can differ slightly.
5. Apply the proposal as one undoable edit. This includes any displayed height change and supported fills. The editor rejects a stale source. Reopen the analysis to check matched rows. Show all unresolved walls in orange or isolate a single row in 3D. Exit review restores ordinary reference visibility. Export includes authored geometry only.

The Rust compiler now tests the vertical extent of explicit walls before linking and trimming footprints. Walls meeting vertically at one face can have identical axes. A positive common height still requires valid plan geometry. The IFC reader preserves paired half-millimetre faces on odd-width walls around an integer axis within 0.001 mm of the half step.

## Reproduce the public pilot

From the repository after setup and build, use the [public Schependomlaan design IFC](0024-residential.md) and an empty output directory. Install the independent verifier dependencies from exchange/requirements.txt.

```sh
node --experimental-strip-types exchange/reconcile-storeys.mjs schep.ifc Storeys
python exchange/check_storeys.py schep.ifc Storeys > Independent.json
```

The first command starts each floor from the same empty draft, permits provisional height adjustments, exports IFC4, then checks the imported GlobalIds, wall dimensions, cut identities and volume against that floor's authored model. The second uses IfcOpenShell for schema, containment, world bounds and volume checks. Its overlap test is specific to these axis-aligned solid segments without cuts.

| Draft floor | Displayed walls | Candidates | Converted | Blocked | Reference only | Exported m³ |
|---|---:|---:|---:|---:|---:|---:|
| L0 | 50 | 38 | 37 | 1 | 12 | 4.16769 |
| L1 | 303 | 175 | 174 | 1 | 128 | 60.83536 |
| L2 | 252 | 133 | 131 | 2 | 119 | 50.21285 |
| L3 | 158 | 116 | 116 | 0 | 42 | 38.74912 |
| L4 | 98 | 30 | 30 | 0 | 68 | 11.73692 |
| L5 | 18 | 16 | 16 | 0 | 2 | 3.19394 |
| Total | 879 | 508 | 504 | 4 | 371 | 168.89587 |

All 504 reimported with matching dimensions and identity. The independent measurement of those original products was 168.89536 m³. Maximum absolute bound difference was 0.870 mm rounded up, with no overlapping pairs within any one export. Four candidates remained blocked by solid overlap. The original source includes additional wall records without usable displayed meshes.

Each row represents an independent trial. The total is a sum of the selected subsets across trials. Combining them in one .arq can create new constraints, including competing height requirements. This workflow handles displayed walls and supported hosted openings only. Slabs, structure and services remain outside the reconciliation scope.

## SDK

Call `reconcileStorey(source, { floor, wallIds, catalog, allowClearance, exclude }, compile)` with all displayed wall IDs for one level and its mapped candidates. Clearance is off by default. The return value contains the original source, proposed next source and report. Apply only after review against the same source. The existing 256 KiB source cap applies. The worker limits each analysis to 500 candidates and two minutes. The earlier 20-wall manual batch workflow remains available.
