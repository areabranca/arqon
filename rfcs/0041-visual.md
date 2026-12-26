# Large projects and visual coordination · RC.12

## Viewport

Choose **Visibility** or **Visibilidade** beside the floor selector. On compact screens use the layers icon. The panel stays open while you orbit or zoom. Try Systems.arq.

- **Solo** isolates one layer. **Fade** makes its geometry translucent. Shared services appear when any participating discipline is enabled.
- **Points only** keeps the selected disciplines. **Hide all** removes services. **Reset visibility** restores the whole layer set and clears the section.
- Select an X, Y or Z section. Slide from the minimum to the maximum of the displayed model along that project axis. Flip reverses the retained half. This is a visual clipping plane, without solid cut faces. Measurements are suspended while sectioning.
- Save a named preset to reuse its visibility, fades and relative section on this browser. Saving under the same name replaces that preset. The camera and floor are independent. Local data may be unavailable in private browsing.

## Issues and BCF

Choose **Issue register → Focus & capture** to frame the affected geometry. This resets the visibility layers and section, returns to 3D and captures a PNG and an orthographic camera. Open the register again to review or remove the image before export. Inside whole-building reconciliation the preview register stays open for review. Reference issues need the original IFC connected and visible. Some checks concern logical relationships without drawable targets.

BCF 2.1 exports all topics with viewpoints and snapshots for captured items. IFC GlobalIds are selected when available. Model-local camera coordinates are in metres with Z up. Open the matching IFC in the receiving application. No BCF import or hosted synchronization is included. Export the register before clearing browser data. Snapshots can exhaust browser storage and may contain information about the project.

## Source and geometry

The expanded UTF-8 limit is 262,144 bytes, including whitespace, headers and comments. The old 65,536-byte limit still applies in RC.11. Limits for file count, import depth, IFC file size and candidate count remain unchanged.

**Reconcile storey → Whole building → Check overlapping storey ranges by wall footprint** opts into a conservative test on wall-only reference floors. The SDK equivalent sets `interleaved: true` on each StoreyRequest. A generated upper floor may now declare `construction explicit reference interleaved`. The compiler rechecks the geometry on every edit. Existing reference floors without this modifier retain the preceding-storey check.

A wall may extend down into the immediately preceding wall-only reference floor when it starts at or above that floor's elevation. For overlapping height intervals, require separate axis-aligned, untrimmed IFC envelopes in plan. Use doubled integer millimetres for half-thickness edges. Face contact is allowed. Openings provide no exemption. The check is conservative and does not establish structural performance.

Run the commands in [the building pilot](0040-building.md) with the RC.12 runner. On the six-storey Schependomlaan case the generated draft is 70,903 bytes. All original floor heights were retained. 504 of 508 candidates converted, 4 were blocked and 371 additional walls remain reference-only. All 504 reimported with matching IDs. IfcOpenShell found zero overlapping rectangular wall solids and no schema issues. Maximum boundary deviation was 0.870 mm rounded up. The independent check is specific to these rectangular solids. External BCF client review and professional sign-off are pending.
