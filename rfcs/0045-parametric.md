# Parametric architectural authoring · RC.16

## Try the patio

Select **Parametric.arq** in Studio. Leave Roof off and click the solid front wall between the door and the window, slightly closer to the window. Choose **Edit in 3D → Window** (**Editar em 3D → Janela**). Set the centre to 4,000 mm and width to 800 mm. Studio projects the last click onto the nearest wall segment. You can refine that position numerically. A placement at 3,000 mm would interfere with the partition junction and is rejected.

Check the new aperture in the viewport. The panel reports the selected element's volume change. **Apply** writes one undoable source change. **Cancel** restores the original model. The source remains authoritative throughout preview. For a door, choose left or right to see the leaf and its quarter-circle swing. The hinge is at the lower path offset and left opens towards the left side of the oriented path. The IFC door uses its closed panel geometry and carries the swing as a property.

Select Ground.Cover, turn on Roof, then edit rise from 1,800 to 1,500 mm. Wall volume in the original example falls from 24.84639 to 24.51252 m³, including the untrimmed partition. The roof volume stays constant because the vertical thickness and projected area do not change. The selected roof delta therefore reads zero. Inspect the bill after applying to see dependent changes.

## Authoring API

- `editableDimensions(source, key)` lists literal millimetre, centimetre and metre fields with UTF-16 offsets. Examples include roof size, projection, rise, hosted aperture offsets, heights and sill levels. Use source to edit expressions and path points. Existing parameter expressions are left in place.
- `openingCenter(form, [x, y])` maps project coordinates in metres to a whole-millimetre distance along the original centre line. The compiler records station distances and compensates for a setback at the start.
- `previewAuthoring(source, key, edit, compile)` accepts a dimension edit such as `{field:'Light.width',mm:1700}` or a placement such as `{kind:'door',id:'Side',center:4000,width:900,height:2100,sill:0,swing:'right'}`. It recompiles the complete document, returning the proposed model, volume delta and a text edit against that exact revision. New fills use a 60 mm frame with a depth up to 80 mm. Review these defaults. Invalid joins, IDs, bearings, clearances or overlapping openings block application.
- The panel targets detailed wall forms and hip or cross roof forms. Placement is click-to-position with numeric adjustment. It does not perform clearance checks on the full door sweep. Swing requires a door confined to one straight segment. A segmented window can follow a curve.

## Connections and trim

A branch can approach an earlier straight, axis-aligned host obliquely. The approach along the host is limited to three times the perpendicular travel. The compiler intersects every layer edge with the host face, checks the projected width against the host ends and opening bearings, and records the setback. The receiver's layers stay continuous. Existing paths mitre their internal corners. Freestanding oblique receivers and arbitrary crossing-wall unions remain outside this operation.

Declare a hip or cross roof before a detailed wall and use `trim Cover`. The compiler clips each layer cell against the underside planes, including hips, ridges and valleys. Shared cap triangles drive the measured quantities, 3D mesh and IFC body. The footprint must cover the whole wall and the lowest cut must clear every aperture and lintel. The declared wall height is stock height. A stock height above the roof will not raise a trimmed wall.

## Roof edge and drainage

```arq
form Cover {
  roof hip at (0 m,0 m) size (8 m,6 m)
  eaves 3 m rise 1.8 m depth 180 mm
  overhang 400 mm gutter 140 mm downpipe 90 mm
}
```

Overhang extends the rectangular footprint equally on all sides while keeping the specified eaves and rise. Hip roofs optionally generate four nominal U-section gutters and four circular corner downpipes to the storey datum. The schedule measures outside runs and vertical drops. IFC exports eight IfcPipeSegment bodies. Drainage geometry is schematic. Outlet holes, falls, support details, connections to site drainage and hydraulic sizing require further design. Crossing gables support overhangs only.

## Replay the checks

From a built checkout with IfcOpenShell installed, run

```sh
node exchange/parametric.mjs trial
python -B exchange/check_parametric.py trial
```

The trial compares the base hip, the crossing-gable variant and the revised rise. It checks IFC schemas, host links, body volumes and drainage lengths against the compiler. The base example measures 31.76 m of gutter and 11.44 m of downpipe. The evaluation kit also includes three section drawings and the separate [public-model regression](0043-detailing.md). The 13 previously flagged pairs remain for review.
