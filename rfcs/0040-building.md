# Whole-building coordination · RC.11

For the current Studio controls and whole-building trial see [RC.12](0041-visual.md).

## Wall reconciliation

Open a local IFC, create a draft, then choose **Reconcile storey → Review range → Whole building**. Studio includes every model level in elevation order, including empty reference storeys. Check provisional floor height adjustments before applying. These are opt-in changes to accommodate negative wall bases. The preview can change several lower floors. Exclude individual candidates to compare alternatives. Apply once to the working draft and undo as one edit. Use IFC export to exchange the authored model. The original reference remains separate.

The SDK entry point is `reconcileBuilding(source, { floors, priority }, compile)`. Supply one StoreyRequest per explicit level with its complete displayed wall inventory. Whole-building generation uses compact local labels with full-label fallback on collision and retains each complete IFC identity. Global IDs must be unique across floors and fills. The default compares two greedy passes, bottom up and top down, maximising verified volume and then proposed count. Select lower or upper for a manual override. Both orders recompile the full result and verify covered wall geometry, net volume and hosted cuts. No global optimum is guaranteed. Coverage counts matched and proposed walls over all displayed reference walls, including unsupported ones. Never add overlapping pair totals.

## Coordination

Open **Issue register** in the status bar for the current model or inside a reconciliation preview for that proposal and its unresolved IFC rows. Review wall offsets, structural clashes, ceiling, routing and circuit findings. Assign a reviewer, add notes and mark decisions. Local browser storage is scoped to the exact draft and review inventory. Changing revisions starts a separate register. Export JSON for the complete register and vertical comparisons or BCF 2.1 for topics with assignments and status. BCF contains no camera viewpoints or snapshots. There is no shared server, import or automated approval.

`verticalContinuity(model)` compares consecutive levels. It checks column and vertical service footprints, service systems, stair rectangles and explicit floor void edges as possible shaft traces, rounded to millimetres. Segments identify both endpoints so a reviewer can trace them through levels. Gaps are signed physical distances. An end, start or offset can be intentional. The checks cover authored elements only. They do not verify load paths, stair safety, penetrations or connected networks.

## Visibility

In Systems.arq choose **Visibility** in the bottom bar. Toggle architecture and structure separately. Deselect any combination of services. A shared point remains visible while any of its disciplines is visible. **Points only** keeps selected points and suppresses ducts, boxes, pipework, underfloor loops, estimated tubes, cable links and switch commands. **Hide all** hides all services. **Show all** restores all services. **Reset visibility** also restores architecture and structure. Unclassified IFC flow segments are suppressed when a discipline is hidden. Filters affect plan and 3D only. Schedules, issue checks, source and exports still cover the whole model.

## Reproduce the public case

After building the package, run these commands with an empty output directory and the Schependomlaan IFC used for the previous pilot.

```sh
node --experimental-strip-types exchange/reconcile-building.mjs Schependomlaan.ifc trial
python exchange/check_storeys.py Schependomlaan.ifc trial
```

With provisional height changes enabled, 459 of 879 displayed walls were proposed over six storeys. The remainder comprised 371 unsupported and 49 blocked walls. L0 included 37 converted walls. The selected top-down pass produced 162.160382432 m³. All 459 exported walls matched on reimport. IfcOpenShell found zero schema issues and zero intersecting solid boxes in this rectangular subset. Maximum bound deviation was 0.869697 mm. These pilot results cover these solids only. Independent professional review is pending.
