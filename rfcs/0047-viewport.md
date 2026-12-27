# Direct viewport editing and geometric precision · RC.18

## Try the edit

Open **Parametric.arq** with Roof off. Choose **Edit in 3D** (Editar em 3D) and Ground.Divider. Drag its free end directly in the model. The live readout shows X, Y and adjacent segment length in millimetres. Orbit or zoom between gestures. Cancel the change. Switch to Floor plan, select Ground.Front and move Light along the wall. The opening readout is the offset to its first jamb. Apply writes one undoable source change. A compiler error blocks Apply.

The working plane is parallel to the floor at the lower of 1.2 m and 70% of storey height. Handles follow the orthographic camera in both views. The diagram and numeric controls remain available for edge-on views and precision work. Each preview edits one literal endpoint or one opening offset. Arc endpoints and expression-driven positions stay in source.

- Endpoint snapping uses a 9 CSS pixel radius, prioritising vertices, projected segments and axis guides on the same floor. Targets include conventional wall axes, detailed runs and horizontal profile boundaries. Snapping does not create persistent constraints.
- Endpoints use a 10 mm grid. Hold Shift for 1 mm and Alt to bypass magnetic targets. Openings slide along their own path in 10 mm steps. Use the numeric fields for 1 mm adjustments.
- Swing warnings now compare the swept quarter sector over the clear leaf height to wall triangles, including conventional solids and low obstructions. The check allows a conservative margin for leaf thickness. The reported height is a contact sample. The host, movable leaves, furniture and hardware need separate review. This is a geometric warning, not a clearance certification.

## IFC junction proposal

After whole-building reconciliation, open **IFC profiles** and enable **Fit rounded junctions**. This defaults off. Inspect each GUID, adjustment and volume delta. Applying a proposal may change an unchanged compact imported wall into a rectangular wall form under the same local ID and IFC GlobalId. Such a wall then uses the form editing workflow. Only plain unjoined, uncut walls matching the measured source prism qualify. The compiler checks the complete proposal before Apply.

The optional sixth parameter of `proposeProfiles` enables this fit. The result adds `adjustments`. The grammar and IR are unchanged. The method is deliberately narrow. It shares a vertex at a nearly coincident diagonal edge or restores exact measured faces around a half-millimetre axis. It rejects new flagged pairs or excessive volume loss. Unresolved intersections remain for review.

## Replay the public pilot

Build the package, use the public Schependomlaan source from RFC 40 and install the exchange requirements plus manifold3d 4.0.0. Use separate output folders.

```sh
node --experimental-strip-types exchange/reconcile-building.mjs model.ifc baseline
node --experimental-strip-types exchange/profiles.mjs model.ifc baseline/Building.arq baseline --below
node exchange/detailing.mjs baseline
node --experimental-strip-types exchange/profiles.mjs model.ifc baseline/Building.arq trial --below --fit
node exchange/detailing.mjs trial
python -B exchange/check_profiles.py model.ifc trial
python -B exchange/check_fit.py model.ifc baseline trial
python -B exchange/check_pairs.py model.ifc trial ../baseline/Intersections.json
```

All 616 exported wall IDs survived. The pilot reader inventoried 879 walls with geometry, while IfcOpenShell enumerated 934 source IfcWall entities. Nine diagonal adjustments reduced total volume by 0.00032054 m³. Four exact face restorations preserved volume. The 112 proposed profiles stayed within 0.500 mm of the original bounds. All 13 previously flagged pairs measured zero intersection to five decimal places in cm³ and zero minimum gap to six decimal places in mm. Minimum distance shows contact somewhere on each pair. It cannot certify continuity over an entire joint. The pilot does not cover every source wall or substitute for independent review in an authoring application.
