# Architectural intersections and detailing · RC.14

## Try the workshop

Choose **Detailing.arq** in Studio. Leave the roof off to see the masonry, cork and finishes. Select Return to inspect the material volumes. Enable the roof, then choose **Visibility → Section axis → Y**. Move the cut near the entrance to see the opening heads below the gable. Use **Section SVG** for measured linework. Edit the canopy ridge and inspect the resulting wall quantities.

## Model a run

On an explicit floor a detailed wall is a form. Give the run a centre line, a building assembly and the available stock height. The example below uses the Shell assembly and Canopy roof declared in the workshop.

```arq
form Entrance {
  wall path [(0 m,0 m),(8 m,0 m)] assembly Shell height 5 m trim Canopy
  opening Window at 800 mm width 2 m sill 850 mm height 1.5 m
  opening Entry at 3.4 m width 1.2 m sill 0 mm height 2.4 m
}
```

- **Mitres.** List 2–128 points in order. Layers run from right to left when walking the path. Each internal corner intersects the adjacent offset lines for every layer. Ends are square. Use a single run to join corners. The compiler rejects collapsed layers, crossing outlines and mitres extending beyond four times their offset. Separate runs and T junctions remain independent.
- **Curves.** Replace the path with `curve center (4 m,3 m) radius 1.7 m start 10 sweep 160 segments 32`. The radius refers to the centre line. Angles increase counterclockwise in degrees from +X. Use 2–127 chords, each spanning up to 90°, and a sweep strictly between 0° and 360°.
- **Roof trim.** Declare a roof form first. A straight X or Y run follows the underside of an XZ or YZ roof parallel to the run. The roof must cover the width and length of the wall, have no cuts or shifts and present a single continuous section. A low stock height is an error. Trim follows every profile breakpoint. No automatic roof union or hip and valley generation is performed.
- **Openings.** Each name is local to the run. Offsets measure from its start along the centre line, using each chord length rounded to millimetres. Width continues along that line. Sill zero cuts to the floor. Keep all heads below the lowest top of the run. Up to 32 openings must be separate, with positive jamb clearance at both ends. The floor budget is 100,000 layer × station × vertical interval combinations. Apertures cut all layers of a curved or gable wall. They carry no independent IFC door, window or hardware object.
- **Quantities.** The compiler integrates station triangles after head and sill deductions. Layer area is equivalent net volume divided by nominal thickness. Material cost and mass follow the existing catalogue. The bill's profile volume and its material breakdown describe the same wall. Never add them together.
- **Exchange.** `formMesh(form)` removes internal layer faces. Pass a zero-based layer index for one band. Studio renders the bands in catalogue colours. IFC4 exports one tessellated IfcWall per run, with an ordered material layer set. Native authoring constraints stay in the source.

## Review intersections

The SDK function `wallIntersections(model)` in `@areabranca/arqon/envelope` tests pairs involving at least one profile across storeys. Plan intersection must exceed 0.000001 m² and elevation overlap must exceed 0.000001 m. For uncut vertical prisms the pair carries the common volume. For angled, trimmed or cut geometry a null volume indicates a possible conflict based on bounds. An intersection can be intentional. Selection facts and the IFC profiles dialog expose these pairs. Review them before accepting. Only joins within a path, roof trim and declared cuts change measured quantities. Independent runs are never silently merged or deducted.

## Replay the trials

From a built checkout, supply the public Schependomlaan IFC used in [the building pilot](0040-building.md). The Python checks require IfcOpenShell.

```sh
node --experimental-strip-types exchange/reconcile-building.mjs model.ifc trial
node --experimental-strip-types exchange/profiles.mjs model.ifc trial/Building.arq trial --below
node exchange/detailing.mjs trial
python -B exchange/check_profiles.py model.ifc trial
python -B exchange/check_detailing.py trial
```

The default profile proposal remains within its assigned storey. The fifth argument to proposeProfiles, the Studio checkbox and the runner flag opt into downward extensions of up to 1 m, bounded by the previous floor elevation. A wall must still extend above its own floor. This limit is a conservative pilot choice. It does not grant professional approval.

The six-storey model contains 879 walls. The baseline recovered 504, the standard profile pass added 49, and the optional pass added 63. All 616 reimported with their IDs. The other 263 remain outside the conversion. The 112 profiles had a maximum measured bounds deviation of 0.500 mm and a maximum volume difference below 0.000782 m³. Nine overlap volumes ranged from about 4 to 6 cm³ and may reflect rounding. Four further pairs need visual inspection. These counts describe the converted model. Confirm junctions against the source before relying on its quantities.

The illustrative workshop has three detailed runs, five openings and 22.10819445 m³ of wall material. Independent checks compare each body volume, material order and layer thickness against the compiled schedule. The evaluation archive also contains the original RC.13 pavilion regression and three workshop SVG cuts.
