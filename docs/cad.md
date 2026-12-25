# Exchange with Archicad, SketchUp and ZWCAD

Arqon is the studio bridge language. Archicad, SketchUp and ZWCAD receive snapshots of an approved `.arq` model. They stay useful for BIM documentation, visualisation and 2D production. They do not replace the Arqon source.

There is no live plugin for those tools, and Arqon does not import their native files. Keep the `.arq` project for every later change. Re-export after an approved edit. See the [studio specification](studio.md).

## What you can export today

| Output | From | Use |
| --- | --- | --- |
| IFC4 | Studio **IFC**, `arqon-ifc`, or `exportIFC` | Coordination model for BIM and IFC-capable viewers |
| Takeoff CSV | Studio **Takeoff** | Areas, materials and opening schedules |
| Details CSV | Takeoff details | Frames, swings and roof measurements |
| Portuguese HTML / JSON | PT, Site and field reports | Review sheets, not CAD geometry |

IFC export uses metres, local coordinates, Z up. Approve or discard any AI preview first. Hidden floors and cutaways do not change the file.

```sh
npm run setup
npm run build:ts
node dist/sdk/ifc-cli.js examples/components.arq Studios.ifc
```

The output path must not already exist.

## Shared checks after import

In the receiving tool, confirm:

1. Units are metres.
2. Storeys stack in the same order as the `.arq` floors.
3. A known room, such as `Ground.East` in Studios, has the expected width and area.
4. Doors and windows sit on the intended walls.
5. The Arqon source IDs in `Arqon_Identity` match the `.arq` names you care about.

Expect coordination geometry, not native parametric objects. Wall corners are independent extrusions and can overlap. Frames, swings, slabs and roofs are simplified. Terraces and pools arrive as labelled spaces. Survey coordinates are not written into the IFC site placement.

Arqon does not read the edited IFC, SKP or DWG back into the `.arq` file. If the design changes in the other tool, update the Arqon source and export again.

## Archicad

Archicad is the BIM target for the current IFC4 export.

1. In Arqon Studio, open the approved project and choose **IFC**.
2. In Archicad, use the IFC open or merge command for IFC4.
3. Place the model in the local origin unless your office has a separate survey transform.
4. Check storeys, spaces, walls, openings and stairs against Studio.
5. Use Archicad for documentation, schedules and coordination. Keep design edits in Arqon if the `.arq` file remains the source.

The Schependomlaan study compared Arqon room outlines with a schedule taken from an Archicad IFC. That comparison checks space footprints. It does not prove a full native Archicad round trip. See [RFC 0024](../rfcs/0024-residential.md) and [RFC 0010](../rfcs/0010-ifc.md).

## SketchUp

Arqon does not write `.skp` files.

1. Export IFC4 from Studio.
2. Import that IFC with the IFC importer available in your SketchUp edition.
3. Confirm units, storey heights and one known room.
4. Use the imported model as a reference for visualisation or coordination.

If your SketchUp edition cannot import IFC, use the Studio plan and takeoff as a measured reference. Do not treat a screenshot as a coordinated model.

## ZWCAD

ZWCAD is a DWG/DXF CAD tool. Arqon does not export building drawings as DWG or DXF.

Two workflows are supported today.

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
3. Keep the `.arq` file as the editable source. A ZWCAD drawing is not an Arqon project.

## Suggested office sequence

1. Author or edit the building in Arqon Studio.
2. Review any Codex proposal in Studio before approval.
3. Save the `.arq` file.
4. Export IFC4 for Archicad, and for SketchUp or ZWCAD when those tools can read IFC.
5. Prepare survey DXF in ZWCAD only for the Site boundary import.
6. Record any mismatch as a source correction in Arqon, then export again.

Independent professional review is still required before issue.
