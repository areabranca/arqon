# RC.10 · Adjacent storeys and coordination

## IFC review

Open a local metric IFC in Studio and create a draft or attach it to mapped explicit floors. Choose **Reconcile storey** and select a lower floor. When the next model floor has displayed IFC walls, choose the pair in **Review range**. The single-floor workflow remains available.

Studio starts both orders from the same source. Each pass applies the first floor's accepted candidates to a draft before checking the second. Each floor uses the existing descending net volume order. The default chooses the larger verified net volume, then more new walls, then lower first. This compares two greedy orders. A different combination may capture more. Choose either priority explicitly or exclude individual candidates. Inspect the provisional heights and the GlobalIds unique to each alternative in the JSON report.

Clearance changes require opt-in. The preceding generated reference level may be outside the chosen pair. For L1 + L2, L0 can also change. The existing clearance guard protects authored walls and dependencies. Each covered host and opening is checked again after the second pass. Diverged, excluded, blocked and unsupported walls stay outside reconciled quantities. Unsupported reasons classify failed wall dimensions, opening relationships and limits, overlapping cuts and net volume mismatches. Products without usable meshes remain outside the displayed inventory.

Apply only after inspecting the draft. The editor records one undoable change. Keep the original IFC to reconnect after reload. Limits include 500 candidates per storey, 256 KiB of source and a two-minute browser worker timeout.

## Public model replay

Use the [Schependomlaan input from RC.9](0031-storey.md) with SHA-256 prefix 2c3565ca1904. Build the package first. Use a new output directory.

```sh
node --experimental-strip-types exchange/reconcile-adjacent.mjs schep.ifc Pairs
python exchange/check_storeys.py schep.ifc Pairs > Independent.json
```

| Pair | Displayed | Reimported | Blocked | Reference only | Order | Net m³ |
|---|---:|---:|---:|---:|---|---:|
| L0 + L1 | 353 | 211 | 2 | 140 | Lower | 65.00305 |
| L1 + L2 | 555 | 278 | 30 | 247 | Upper | 108.22944 |
| L2 + L3 | 410 | 233 | 16 | 161 | Upper | 88.15289 |
| L3 + L4 | 256 | 146 | 0 | 110 | Lower | 50.48604 |
| L4 + L5 | 116 | 38 | 8 | 70 | Lower | 13.91304 |

Each pair is a separate trial. Adjacent trials share floors, so adding them double-counts walls. IfcOpenShell checked containment, schema, identities, volume and world bounds. The largest observed bound difference was 0.870 mm rounded up. No intersecting solid boxes were observed within each paired export. This independent box test covers the rectangular segments without cuts in this sample only.

## Team review

In a fresh Studio tab open **Project files → Adjacent example**. Alternatively, open all six files in examples/adjacent together, then choose **Team & impact**. The example is a fictional workshop with two offset upper wall axes and one duct crossing a beam.

* Choose a discipline to download its issues, contacts, source names and line numbers. All disciplines gives the complete report with floor pairs and revision. Existing checks for ceilings, unrouted points and circuit findings appear separately. Inspect unassigned findings in the complete report.
* Preview the 2.8 m duct elevation. Confirm the affected files and inspect the predicted issue counts. Apply to draft parts only after review. Save each changed part individually. A combined copy does not write back.
* For a multi-file change, use **AI change request** with the existing change request JSON schema and the revision from the current coordination report. Use absolute metre values. Studio uses the existing local reviewer and sends nothing to an AI service. Edits must map to unique unchanged source lines. Repeated or parameter-expanded lines and stale requests are rejected. The complete candidate must reassemble exactly.
* Project ownership is advisory. Revision checks cover assembled source. Inspect the current file paths and assignments before applying when the same assembled text has been reorganised.

Wall screening unions lower centre-line intervals within 1 mm of the upper axis, accounting for reversed directions and split runs. It reports unmatched lengths and actual vertical separations compared with the space between storeys. Offset walls, steps, partial heights, slabs or intentional cantilevers may need no change. This is a geometric review, without load transfer or structural certification. Clash detection covers modelled same-storey structural members against services. Cross-storey service routing and complete building reconciliation remain open.

## SDK

Use reconcileAdjacent(source, { lower, upper, priority }, compile) with two StoreyRequest inventories in elevation order and optional priority volume, lower or upper. Pass reader unsupportedReasons for detailed classification. wallContinuity(model) reports all consecutive pairs. coordinateProject(project) returns the revision and discipline findings. previewProjectChanges(project, request) returns draft files, single-line edits, change impact and fresh coordination results. Neither writes files.
