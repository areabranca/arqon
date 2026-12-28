# Exchange with Archicad, SketchUp and ZWCAD

Arqon by Areabranca is a language oriented toward AI that maps a building to and from the formats a studio already uses. Assistants work on named text. Architects and Codex work on `.arq`. After a person approves that source, Studio exports IFC4 for Archicad and SketchUp. ZWCAD can prepare a survey DXF boundary and keep 2D production drawings. A local IFC can also come back into Studio as a measured reference. The `.arq` file remains the editable source. The language is the bridge: AI works on one checkable description, and each architecture application receives or supplies a reviewed snapshot. See [what Arqon is for](overview.md).

The [SketchUp extension](https://github.com/areabranca/arqon/tree/main/extensions/sketchup) imports complete .arq files as editable snapshots. Native SKP, Archicad and DWG files stay outside Arqon. Keep the `.arq` project for every later change. Re-export after an approved edit. See the [studio specification](studio.md) and the [Codex guide](codex.md).

## How elements map

The mapping uses open formats. IFC4 carries the model out. IFC and DXF bring selected data in.

### From `.arq` to IFC4

| `.arq` | IFC4 | In the receiving tool |
| --- | --- | --- |
| `floor` | IfcBuildingStorey | Storey with its elevation |
| `room`, `terrace`, `pool` | IfcSpace | Zone or space with its area |
| `wall` | IfcWall with material layers | Wall with openings |
| `door`, `window` | IfcDoor, IfcWindow and IfcOpeningElement | Hosted opening |
| `slab`, `roof flat` | IfcSlab | Slab or roof |
| `stair` | IfcStairFlight | Stair |
| `sill` | IfcCovering, with an opening for a window sill in the wall | Window or door sill |
| `slats` | IfcMember with one solid for each piece | Slat screen or ripado |
| `shutter` | IfcShadingDevice, with an opening for a box in the wall | Shutter or blind |
| `beam`, `column`, `deck` | IfcBeam, IfcColumn, IfcSlab | Structure |
| `ceiling` | IfcCovering | Suspended ceiling of its space |
| `pipe`, `duct`, `box` | Pipe, duct, cable carrier, chamber, board and similar classes | Services, grouped by system |
| `point` | Sanitary, electrical, alarm, solar and heating classes | Equipment, grouped by circuit |
| `underfloor` | IfcPipeSegment | Heating loop |

Each product keeps its `.arq` name in the `Arqon_Identity` property set. An assistant or a person can trace an object in Archicad or SketchUp to one line of source. The [IFC contract](../rfcs/0010-ifc.md) has the details.

### Into `.arq`

| From | Format | What becomes `.arq` | What stays outside |
| --- | --- | --- | --- |
| Archicad, SketchUp or another BIM tool | Metric IFC | Storeys, and selected rectangular walls with their doors and windows, after review | Other products stay visible as a reference |
| Studio DXF | Text DXF | Independent 2D linework | BIM classification, inserts, labels and dimensions |
| ZWCAD or another CAD tool | ASCII DXF | One closed boundary for the Site study | Building drawings, blocks and text |
| A brief, room list or schedule | Text given to an assistant | A complete draft that the compiler checks | Anything the text does not state |

An assistant can also read an IFC or DXF text file that a person supplies and write a new `.arq` draft from it. Treat that result as a redraw, not as a conversion. Compare rooms, levels and openings with the original before you accept it.

DWG, SKP and Archicad project files need an IFC or DXF export first.

## What you can export today

| Output | From | Use |
| --- | --- | --- |
| DXF | Studio **DXF** or `exportDXF` | Visible model-space geometry |
| IFC4 | Studio **IFC**, `arqon-ifc`, or `exportIFC` | Coordination model of authored geometry |
| Takeoff CSV | Studio **Takeoff** | Areas, materials and opening schedules |
| Quantity report | Studio **Quantities** | Slabs, envelopes and opening families on explicit projects |
| Details CSV | Takeoff details | Frames, swings and roof measurements |
| Portuguese HTML / JSON | PT, Site and field reports | Review sheets, not CAD geometry |

IFC export uses metres, local coordinates, Z up. Approve or discard any AI preview first. Hidden floors and cutaways do not change the file. Reference IFC products are excluded.

```sh
npm run setup
npm run build:ts
node dist/sdk/ifc-cli.js examples/components.arq Studios.ifc
```

The output path must not already exist.

## Open a local IFC in Studio

Studio can open a metric `.ifc` as a reference:

1. Choose **Open .arq / IFC**.
2. Create a draft from the storeys, or attach the file to matching explicit floors.
3. Align with a quarter-turn and whole-millimetre offsets.
4. Convert selected walls and hosted openings into `.arq`.
5. Keep the original IFC. Reconnect it after reload to compare a later revision.

Conversion is selective. Axis-aligned rectangular walls and supported hosted openings can become authored geometry. Other products stay as reference. See [RFC 0029](../rfcs/0029-user-ifc.md), [RFC 0030](../rfcs/0030-alignment.md) and [RFC 0031](../rfcs/0031-storey.md).

## Shared checks after import

In the receiving tool, confirm:

1. Units are metres.
2. Storeys stack in the same order as the `.arq` floors.
3. A known room, such as `Ground.East` in Studios, has the expected width and area.
4. Doors and windows sit on the intended walls.
5. The Arqon source IDs in `Arqon_Identity` match the `.arq` names you care about.
6. Converted products keep the original IFC GlobalId when that identity was stored on the wall or opening.

Expect coordination geometry. Automatic floors still export independent wall extrusions that can overlap at corners. Explicit construction uses the authored wall solids. Frames, swings, slabs and roofs follow the declared source. Terraces and pools arrive as labelled spaces. Survey coordinates are not written into the IFC site placement.

If the design changes in the other tool, either update the Arqon source or open the revised IFC in Studio and review each converted host. A CAD edit is issued only after it is written back to `.arq` and approved.

## Archicad

Archicad is the BIM target for the current IFC4 export.

1. In Arqon Studio, open the approved project and choose **IFC**.
2. In Archicad, use the IFC open or merge command for IFC4.
3. Place the model in the local origin unless your office has a separate survey transform.
4. Check storeys, spaces, walls, openings and stairs against Studio.
5. Use Archicad for documentation, schedules and coordination. Keep design edits in Arqon while the `.arq` file remains the source.

The Schependomlaan study compared Arqon room outlines with a schedule taken from an Archicad IFC. Later releases can open that IFC as a reference and convert selected walls. That is a reviewed conversion, not a native Archicad round trip. See [RFC 0024](../rfcs/0024-residential.md), [RFC 0010](../rfcs/0010-ifc.md) and [RFC 0029](../rfcs/0029-user-ifc.md).

## SketchUp

For native import, install the RBZ and choose **Extensions → Arqon → Import .arq…**. Review the report before adding geometry. Import creates a new group at the model origin each time. Use Classify selection and Export classified .arq for supported native geometry. Live synchronisation remains future work. The IFC workflow below remains available.

Arqon does not write `.skp` files.

1. Export IFC4 from Studio.
2. Import that IFC with the IFC importer available in your SketchUp edition.
3. Confirm units, storey heights and one known room.
4. Use the imported model as a reference for visualisation or coordination.

If your SketchUp edition cannot import IFC, use the Studio plan and takeoff as a measured reference. A screenshot is a picture of the model, not a coordinated file.

## ZWCAD

### ZWCAD MCP

Use the [local setup and test guide](../extensions/zwcad/README.md) to register the kit with Codex. ARQONLIVE pins only selected handles. Start in Manual, run ARQONREFRESH after edits and ARQONSTOP before closing. Optional Auto attempts refresh on command events. Reports refer to the last published selection, which can differ from the live drawing. Preview results are candidates for review.

### ZWCAD 2024 Standard LISP preview

Run `npm run build:zwcad` and open dist/zwcad, or extract the [portal ZIP](https://arqon.areabranca.pt/#extensions/zwcad). Use APPLOAD with Arqon.lsp and test demo.aqp with ARQONTEST. See [the complete workflow](../extensions/zwcad/README.md) before importing. Classify selected rectangles explicitly. Review preserves original handles separately from the DXF. Compiled candidates are new drafts. Windows testing is pending.

### Exchange a schematic plan

Open Connections.arq in Studio. Choose **DXF** or **Alt+K → CAD 2D**. Pick a storey, inspect the omission list and hide unwanted layers. Choose the output units and export. The CAD dialog has its own layer visibility. It starts with all supported layers visible, independent of the 3D view. Open the exported file in a clean CAD drawing and check units, extents and at least one known span.

**Open DXF** replaces the preview with a local reference. Change the storey to return to the project. Original project data stays unchanged. Export writes a new geometry-only DXF of checked layers. Keep the original file. DXF objects are never interpreted as walls or survey evidence automatically.

| Layer | Contents |
| --- | --- |
| A-SPACE, A-SLAB, A-VOID | Room boundaries, explicit slab outlines and voids |
| A-WALL, A-DOOR, A-WINDOW, A-OPENING | Nominal wall and opening footprints, including sampled wall paths |
| S-* | Structural member bounds |
| P-*, G-*, E-*, M-*, T-*, F-*, MEP-* | Plumbing, gas, electrical, HVAC, communications, security and untyped points or boxes |

The first system determines a shared service's discipline. This projection combines heights. Joins, trims, door swings, finishes, annotation, roofs, stairs and other details are outside the projection. Openings at different heights can overlap. Member bounds are schematic. Review all dimensions before reuse.

### TypeScript exchange

Use the core package built from RC.18.18 or later. No separate CAD installation is needed.

```ts
import { importDXF, exportDXF, floorPlan } from '@areabranca/arqon/cad'
const drawing = importDXF(text, [1000, 2000])
console.log(drawing.omitted)
const metres = exportDXF(drawing, 'm')
const plan = exportDXF(floorPlan(model.floors[0]), 'mm')
```

Local XY coordinates and radii are metres. The optional origin in metres is subtracted on read and restored on write. This is a translation, not a CRS transformation. Arc angles are counterclockwise degrees from positive X. Supported text entities are LINE, straight LWPOLYLINE (open or closed), ARC and CIRCLE in the XY model plane. Use UTF-8 text with explicit $INSUNITS (1 inches, 2 feet, 4 mm, 5 cm, 6 m). Output is AC1021 text DXF. Layer names are retained, appearance and display flags are discarded. Preview colours are for review only.

Unsupported types, paper space, elevated geometry, nonstandard normals, widths and bulges are counted in omitted. Only ENTITIES is read for geometry. Block definitions, layouts, metadata, style, text and dependencies are not reconstructed. Malformed supported records can reject the file. Limits are 8 MiB, 400,000 pairs, 25,000 entity records, 50,000 vertices per polyline and 100,000 vertices total. Use the independent Site importer below for cadastral work. Direct DWG parsing is outside this module.

### Bring a survey boundary from ZWCAD into Arqon

Studio can import one parcel or survey outline from DXF:

1. In ZWCAD, draw one closed 2D polyline on a dedicated layer.
2. Use metres. For Portuguese cadastral work, use absolute EPSG:3763 eastings and northings.
3. Save an ASCII DXF. Binary DXF, blocks, bulges, widths and tilted work planes are rejected.
4. In Studio, open the project **Site** panel and import that DXF with the matching layer name.

See [RFC 0018](../rfcs/0018-field.md) for the exact DXF limits.

### Take the building toward ZWCAD

1. Export IFC4 if your ZWCAD edition or add-on can import IFC.
2. Otherwise use the Studio floor plan and Takeoff CSV as a measured reference and redraw in ZWCAD.
3. Keep the `.arq` file as the editable source. A ZWCAD drawing is a drawing of the project.

## How Codex fits the exchange

Codex can read the approved `.arq` model and list storeys, a known room size and opening hosts that Archicad or SketchUp should show. It can also draft a source correction after a mismatch is found. Export, import and visual check stay with a person. Codex should not treat an SKP, DWG or Archicad file as the project source.

## Suggested office sequence

1. Author or edit the building in `.arq`, in Studio or with a Codex draft that a person compiles.
2. Review any Codex proposal, IFC conversion or storey reconciliation in Studio before approval.
3. Save the `.arq` file. Keep the original IFC if a reference is attached.
4. Export IFC4 for Archicad documentation and for SketchUp visualisation when those tools can read IFC.
5. Prepare survey DXF in ZWCAD only for the Site boundary import.
6. Record any mismatch as a source correction in Arqon, then export again.

Independent professional review is still required before issue.

## Review a 2D plan

1. Open [conversion.dxf](../examples/conversion.dxf) from Studio's DXF dialog. Check units, layers and omissions. Hide unrelated layers before choosing **2D → BIM**. Visibility changes the input and candidate IDs.
2. Expect four 200 mm walls, one 1000 mm door, one 2000 mm window and one 5800 × 3800 mm room. The circle stays unresolved. Check each layer, source number, host and offset. Studio numbers visible entities from one. SDK indices start at zero.
3. Check wall, door and window heights and sill in mm. Defaults are 2700, 2100, 1200 and 900. These are assumptions. Select the seven elements and preview in 3D. A new selection or height invalidates the preview.
4. Inspect the openings and 22.04 m² room. Open the new draft only after review. Save separately. This single-storey proposal uses local coordinates and zero elevation. Verify origin and level manually.

The SDK exports `inferPlan(drawing)`, `planDefaults` and `planSource(drawing, acceptedIds, heights)` from `@areabranca/arqon/cad`. Retain the same drawing throughout review. Compile the returned text and check success before use. Source names derive from indices. Confidence is a rule-based indication of evidence strength, never a measured probability.

- Up to 512 visible entities and 512 block hints. Coordinates round to mm. Horizontal or vertical line pairs need matching extents, a shared layer and a unique partner. Wall strips need 60–600 mm thickness and whole-mm centre lines.
- Closed rectangular footprints support English and Portuguese layer tokens such as WALL, PAREDE, SPACE, SALA, DOOR, PORTA, WINDOW and JANELA. Four complete centre lines can imply a clear rectangular room without a separate outline. Check for missing partitions.
- An opening must match the full strip thickness inside one wall or connect alternating touching strips. Joined walls require their connecting openings. No empty gaps are bridged. A named planar single INSERT may classify a footprint at its insertion point. Block geometry is omitted, with no width inferred from names.
- Check every unresolved group and omission. Rotated geometry, curves, arbitrary polygons, door arcs, assemblies and vertical details need manual modelling. Overlapping inputs and furniture can give false positives. Evaluate real plans against manually measured references before relying on quantities.

## Architectural drawings

Open the compiled project in Studio and choose **DXF → Drawings** (Portuguese **Peças desenhadas**). This command uses the model independently of the 3D camera or visible disciplines. Close an external DXF reference or open its converted draft first. Choose one view per file.

- **Plan** uses a floor-local horizontal cut, initially 1.2 m. Confirm that hosted windows cross the chosen plane. Room names and net model areas remain visible as references. Dimension chains combine projected opening endpoints of regular axis-aligned walls. Narrow intervals below 9 mm on paper are omitted to reduce collisions.
- **X / Y** use absolute project coordinates in metres and show the actual intersection through all storeys. X projects onto Y/Z, Y onto X/Z. Section through x = 1.5 m in physical.arq to find the entrance head at 2.2 m.
- **Elevations** look from +Y (north), −Y (south), +X (east) or −X (west) in model axes. No geographic rotation. Heights above project zero are in metres. Complex forms use mesh crease visibility. Overlapping conventional walls use depth ordering. Verify diagonals, reveals, intersecting forms and hidden edges independently.
- **PDF / SVG** include the frame, 1 m control bar and editable project, author, number and revision fields. Use Latin-1 text. Other characters become question marks. Use actual size without fit-to-page. Verify the bar measures 20, 10 or 5 mm at 1:50, 1:100 or 1:200. The physical.arq plan measures 8250 × 5250 mm including its slab. At 1:50 expect 165 × 105 mm.
- **DXF** uses millimetres at 1:1 with editable polyline geometry and TEXT. Dimensions are graphic annotations. Sheet furniture, masks and fills stay in the print formats. Check overlapping projection lines and text styles in the target application. Arqon's geometry importer counts TEXT as omitted.

From a checkout built with npm run build:ts, use the compiled model and the package subpath below.

```ts
import { architecturalSheet } from '@areabranca/arqon/drawings'
const sheet = architecturalSheet(model, {
  floor: 'Ground', view: 'plan', cut: 1.2, scale: 50, paper: 'A3',
  author: 'Areabranca', number: 'AR-01', revision: '00'
})
const { svg, warnings } = sheet
const pdfBytes = sheet.pdf()
const dxfText = sheet.dxf()
```

These review drawings focus on rooms, walls, openings, slabs and forms. They exclude service networks, furniture, stairs and construction details. Automatic slabs are approximated from rooms. Confirm cuts, layout, label collisions, paper size, project north and scales before issuing drawings. Very complex views may exceed the geometry budget.
