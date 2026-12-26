# Advanced architectural geometry · RC.13

## Explore the pavilion

Open **Advanced.arq** in Studio. Select Entrance to inspect its volume, turn on the roof and choose **Visibility → Section axis → Y → Section SVG**. In Portuguese use **Visibilidade → Eixo de corte → Y → Corte SVG**. At 50% the pavilion spans 8,700 mm by 4,960 mm including the slab and canopy. Flip to see the opposite direction. SVG traces intersect the active display meshes with the chosen plane and dimension the overall extents in whole millimetres. Use normal 3D without exploded storeys or low wall cuts for architectural sections. The drawing omits annotations, hidden-line projections and finish details. Review cuts through coincident faces separately.

## Author a profile

On a floor with `construction explicit`, put forms after interior elements and before a flat roof. Each form has a unique local ID. Coordinates use the floor origin. XY extrudes towards +Z, XZ towards +Y, YZ towards +X. The offset `at` sets the starting coordinate on the remaining axis. Positive depth measures the perpendicular distance. An optional shift translates the far end in the two profile axes, interpolating linearly through the depth.

```arq
form Gable {
  wall xz at 0 m depth 240 mm
  boundary [(0 m,0 m),(6 m,0 m),(6 m,3 m),(3 m,4 m),(0 m,3 m)]
  recess 80 mm boundary [(1 m,1 m),(2 m,1 m),(2 m,2 m),(1 m,2 m)]
}
```

- Choose wall, roof or slab. For a gable, draw the varying heights directly. For adjoining pitches use a single folded outline as in Canopy. Separate forms are independent solids. Their intersections, mitres, overlaps and load paths need manual review.
- Use simple polygons. A void penetrates the entire depth. A recess starts at the near face and stops strictly inside. Cuts must stay separate and strictly inside the outer contour. Draw edge openings as notches in the contour. The limit is 32 cuts per form and 512 forms per floor.
- Use `arc center (4 m,2.5 m) radius 1.3 m thickness 150 mm start 15 sweep 150 segments 36` for a faceted annular sector. Radius is internal. Angles run in degrees from the first axis towards the second. Sweep must be positive and below 360°, with 2–127 equal segments of at most 90° each. Vertices round to millimetres.
- The compiler measures the resulting polygons and subtracts each cut area times its depth. The SDK exposes formSchedule, formMesh and proposeProfiles. The bill counts each solid independently. IFC4 uses tessellated IfcWall, IfcSlab or IfcRoof geometry. Embedded cuts have no separate opening or fill identity. Form walls do not host the conventional door, shutter or sill declarations. These solids do not extend room, licensing, clash or structural calculations.

## Recover additional IFC walls

Run the [whole-building workflow](0040-building.md) with the RC.12 footprint option first. Keep the same IFC connected. Choose **IFC profiles / Perfis IFC**, inspect the storeys and GlobalIds, deselect unwanted items, review the source preview and apply. Undo reverts the entire selection. The SDK expects groups mapped into project axes and floor indices. A changed reference digest requires reconnection. The profile pass is separate from the rectangular reconciliation report.

Only unclaimed wall candidates failing the rectangular volume check without hosted voids are considered. For a principal-axis extrusion, both end caps must yield the same single polygon and the side triangles must cover its perimeter. The proposal checks local height, recompiles all edits and compares the resulting quantities. No arbitrary mesh tracing or automatic verification of junctions is implied.

From a built checkout, using the same public Schependomlaan IFC as the building pilot and IfcOpenShell, run

```sh
node --experimental-strip-types exchange/reconcile-building.mjs model.ifc trial
node --experimental-strip-types exchange/profiles.mjs model.ifc trial/Building.arq trial
python -B exchange/check_profiles.py model.ifc trial
```

The six-storey pilot recovered 49 additional walls (2.72870134 m³) alongside 504 conventional walls. All 553 reimported, leaving 326 of 879 outside this conversion. IfcOpenShell checked both IFC schemas and all six pavilion form volumes. For the 49 added walls the largest bounds deviation was 0.456 mm and the largest volume change was 0.000284 m³, rounded up. These checks cover one public case. Independent professional review remains open.
