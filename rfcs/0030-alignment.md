# RC.8 · Aligning IFC models and resolving revisions

## Review the placement

In **Open .arq / IFC**, choose a metric IFC. Rotate counterclockwise about the IFC origin in quarter turns, then enter X, Y and Z translations in whole millimetres. Positive Z raises every level. For example, 90° followed by (15000, 2000, 450) maps (0, 12957, 0) to (2043, 2000, 450). The placement is rigid, so wall lengths, opening offsets and thicknesses stay fixed.

Review the plan overlay. Teal shows incoming candidate axes on all levels. Grey shows the connected reference, existing explicit project walls or the incoming axes before alignment, in that order. This overview excludes unsupported shapes. Check the aligned elevations and destination names. Only distinct explicit floors at matching millimetre elevations can be linked. Z is one common offset. Different storey spacings require manual reconciliation. Draft creation uses the displayed elevations and retains a provisional top height of 3 m.

The link comment stores the original file digest, ordered floor mapping and alignment. RC.7 links default to zero translation and rotation. Keep the original file for reconnection after reload. A changed alignment also triggers comparison when reopening identical bytes. Mesh signatures conservatively flag placement changes even when a new export compensates for them. The file comparison still has the limitations described in [RC.7](0029-user-ifc.md).

## Convert and resolve

- In **Author IFC**, select a convertible wall and choose **Add to batch**. Repeat for up to 20 hosts. Review the declarations and combined net volume. **Convert batch** validates in selection order and applies one undoable edit. A compiler, duplicate identity or measured-volume failure blocks the batch. Try a smaller selection to isolate interactions.
- A wall extending into the preceding floor can trigger **Adjust height and convert**. Studio shows the previous and proposed provisional heights. The proposed top of the lower floor equals the upper wall base in world coordinates. No elevation or wall moves. The lower floor must have the generated reference header and pass dependency and geometry checks. The change can constrain later conversions. Review clear heights and construction details before accepting. A reduction is never part of batch conversion.
- Open an updated IFC while the original is attached. For each affected host, check the local and incoming elevations drawn along the wall axis, centreline coordinates, opening sizes and net volume. A door or window is reviewed together with its host. **Keep local** retains the authored geometry. **Use IFC geometry** replaces compatible generated declarations, including local dimensional edits. It requires the same identities, destination and fill types. Removed products, custom detailing, changed fill sets and unsupported geometry need manual review. No automatic deletions.
- Save the revision JSON to record the comparison and selected choices. Review each host before **Update reference**. Studio compiles the combined result and applies the changes and link in one undo step. Saving a report does not apply the choices. Keep both IFC files for undo after reference eviction.

## Evidence and reproduction

After setup and build, run the screening against the [pinned public design IFC](0024-residential.md).

```sh
node --experimental-strip-types exchange/check-alignment.mjs schep.ifc > Screening.json
python exchange/check_alignment.py path/to/evaluation
```

The public IFC2X3 test displayed 3,491 products across six levels. Of 508 geometric candidates, 253 compiled directly and 255 required separate clearance proposals. Every probe began with a fresh draft. This is a feasibility screen, not proof that all walls can coexist or that the proposed heights are suitable.

For the IFC4 evaluation, align Selective.ifc using the example above. Create a draft, batch both walls and export Aligned.arq and Aligned.ifc. Open Edited.ifc and choose the incoming geometry. Save Resolution.json, apply and export Resolved.arq and Resolved.ifc. Undo and save Undo.arq. Repeat with Keep local and save Kept.arq. Clearance.ifc is a separate public-model conversion of 2SU_$70IL9dP1iVpfoyafy. Install exchange/requirements.txt for the independent check.

IfcOpenShell compared both walls and fills by GlobalId and world vertex sets at six decimal places in metres. The window width increased from 1186 to 1286 mm. Its host changed from 1.3572736 to 1.3176836 m³. The second wall stayed at 0.76693 m³. Undo restored the original source bytes. This exercise covers the supplied examples only. Arbitrary rotation, surveyed control-point fitting, property merging and professional sign-off are outside RC.8.
