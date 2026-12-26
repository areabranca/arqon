# Measuring a project in Studio

1. Open Team.arq or assemble the five workshop files. Select **Studies → Measure** in 3D.
2. Hover over the model. The pointer identifies a visible triangle vertex, an edge midpoint or the surface. Snap searches within 13 CSS pixels on the face under the pointer. Hold Shift to bypass snapping or turn Snap off. Drag to orbit. Press Escape to cancel.
3. Pick two distinct points. For the demo, use corresponding top corners of the North beam. Its length is 8.100 m. Enter a note and choose 3D distance or a projected X, Y or vertical Z distance. The line connects the original points even for an axis projection.
4. Choose minimum, maximum or exact. The initial target is the current distance. Enter whole millimetres for target and tolerance. Exact accepts absolute differences up to the tolerance. Minimum accepts distances down to target minus tolerance. Maximum accepts distances up to target plus tolerance. Values are rounded to the nearest millimetre before comparison.
5. Choose **Apply studies to .arq** before editing source. This writes all study settings into the editor as one undoable change. Use **Save .arq** for a persistent file. Reopening restores the annotations. Remove a card and apply again to delete it. Hiding annotations only changes the display.

## Recheck after edits

Set an exact 8100 mm target with 5 mm tolerance. Change the beam width from 8.1 m to 8 m. The dimension should turn orange and read 8.000 m outside the limit. Rename North to South and the annotation should become unavailable. Review or replace affected points after changing topology.

These are advisory checks on rendered authored geometry. They do not drive edits or prevent saving. IFC reference meshes, planning overlays and clash markers are excluded. Switch off cutaway, ceilings, plan and exploded views. Both anchors must be visible in the loaded layers and levels. Hidden or missing elements and incompatible part or vertex counts produce unavailable readings. Stable IDs and the same mesh part and vertex ordering are required. Reordered geometry with identical counts or reused IDs can move a point to a different feature. Check those references manually.

## Data

Up to 100 annotations fit in the optional dimensions array of the existing @study JSON comment, subject to the 256 KiB source cap. Each anchor records an element ID, mesh part, geometry type, vertex counts, three vertex indices and weights. Surface picks use barycentric coordinates. Changes to element positions and dimensions move the anchored points with the vertices. A combined copy has its own study settings.

The SDK exports DimensionAnnotation, Anchor, validateDimensions and checkDimension. Pass checkDimension the annotation and two resolved [X,Y,Z] project points in metres. It returns mm and pass (null for no rule). readStudy validates stored dimensions. The compiler ignores this editor metadata. Notes are plain text. IFC export does not include them.
