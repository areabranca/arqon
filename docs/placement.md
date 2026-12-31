# Façade openings and frame placement

Open Placement.arq in Studio. Select Construction → Frame junctions and openings → Frame placement (Construção → Encontros e vãos → Posição da caixilharia). The diagram reads from exterior to interior. Changing the reference face preserves the physical position. Preview dimensions, apply and inspect the sill and jamb sections. Undo restores the previous source. The preview shows the proposed dimensions. The viewport and drawings follow the applied source.

For the 300 mm façade, a 75 mm frame set 100 mm in from the exterior has 125 mm left inside. Choose Interior and confirm 125 mm. Change it to 85 mm to move the frame 40 mm further into the building. Frame depth is measured across the wall. The opening's frame attribute sets the visible profile width. The opening offset along the wall is unchanged.

## Source

Use one single-line comment per opening in the main file. This TypeScript annotation extends [mapped masonry walls](masonry.md). Keep the original .arq for recompilation. Unannotated openings retain their previous position.

```arq
// @placement {"target":"Ground/Front/Light","face":"exterior","setbackMm":100,"depthMm":75,"subframeMm":18,"sealMm":5,"flashingMm":2,"projectionMm":55,"dripMm":18}
```

- Use exterior or interior. Setback is measured from the selected wall face to the nearest frame face. All dimensions use whole millimetres. The opening and wall must already exist. F055 reports a malformed, duplicate or out-of-wall placement.
- Optional subframeMm and sealMm are depths in front of the frame. The rectangular subframe and seal use the frame sightline. Windows have four edges and doors have three. Authored insulation returns stop at their outer surface. A placement must leave enough space for each return.
- For a window with an embedded sill, set the sheet gauge, projection beyond the exterior wall face, and vertical drip together. The inside of the drip must clear the stone nose. The folded tray lifts the sill return by its gauge. The default sill is flat. See [shutter boxes and sill drainage](sill-drainage.md) for a sloped stone and folded end dams. Proprietary profiles and fixings require separate review.
- Shutter review compares projected depths of the box and full curtain travel to the frame, accessories and sill projection. A warning calls for checking the actual section. The check does not simulate movement or automatically resize a shutter.

## Exchange

Read thermal.frameJunctions[].openings[].placement via MCP read_project with thermal enabled. Piece coordinates are local millimetres from the opening start, exterior face and opening base. F001.csv records dimensions for each placed opening on the first mapped wall. The manifest contains the individual solids. IFC keeps the rough void and opening identity, offsets the fill, and exports separate accessory proxies. The profile perimeter follows the outside edges before cutting and waste.

```sh
node tools/exchange.mjs examples/placement.arq /tmp/placement-study
node tools/section-gallery.mjs /tmp/placement-study /tmp/placement-study/sections.html
python tools/validate-exchange.py /tmp/placement-study
```

Use a new output directory. The validator uses IfcOpenShell and ezdxf to inspect actual IFC extents, accessory volumes and section profiles. The dimensions are synthetic test values. Office detail comparison and professional review of drainage, fixing, thermal and air/water performance remain pending.
