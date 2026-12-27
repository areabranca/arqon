# Arqon for SketchUp Desktop

Import a complete UTF-8 .arq project as native SketchUp objects. The bundled compiler runs offline in the review dialog. No npm, Ruby installation, server or credentials are required by the end user.

## First import

1. Use a disposable SketchUp Desktop model. The intended test matrix is SketchUp 2024–2026 on Windows and macOS. This preview is unsigned. Respect your organisation’s extension policy.
2. Open **Extensions → Extension Manager → Install Extension** and select the .rbz directly. If using the test kit, unzip only its outer ZIP.
3. Exit group edit mode. Choose **Extensions → Arqon → Import .arq…** and select examples/courtyard.arq.
4. Review the storeys, plans and omissions. The storey menu changes the preview. **Import model** adds all storeys as a new group at the origin. Close the window to cancel.
5. Enter the building and floor groups. Select a wall or opening and choose **Extensions → Arqon → Inspect selection**. The inspector shows the original source properties in metres and the source SHA-256. Properties stay at their imported values after manual edits.
6. Toggle the Arqon tags to isolate roofs, slabs, openings, structure and ceilings. Space outlines are hidden by default. Space-only storeys use the visible Footprints tag. The importer respects existing tag visibility.

## Classify and export

Try **Extensions → Arqon → Create export example…** in an empty model, confirm, then choose **Export classified .arq…**. The demonstration uses eight boxes and footprints. Save as a new file and import it in a different empty model. The resulting openings cut the exported wall. Original SketchUp boxes remain untouched.

For your own geometry, select a single top-level group or component and choose **Classify selection…**. The geometry is measured after applying its world transform. Set a unique element ID per storey, a storey ID and matching elevation and height in whole millimetres. Use ASCII letters first, then letters, numbers or underscores. Use **Remove classification** to exclude an element. Copies need unique IDs.

| Kind | Geometry |
| --- | --- |
| room | One horizontal rectangular face at the storey elevation |
| slab | Box with top at the storey elevation |
| wall | Uncut box with its long axis along X or Y and even thickness in millimetres |
| door, window | Separate boxes intersecting the named wall. Enter the wall ID without the storey prefix. Doors start at the host base |
| column, beam, deck | Closed rectangular boxes |

Use world-axis-aligned solids with six four-corner faces, twelve edges, no holes and no nested geometry. Coordinates round to the nearest millimetre. Wall offsets run from the smaller X or Y coordinate. Include a room, wall or slab on each storey. The compiler may reject overlaps and invalid floor geometry.

The export includes every classified top-level object, including hidden ones. The review counts excluded top-level objects, shows the compiled plan and source, and writes a new file only after explicit confirmation. Changes to exported geometry or classification during review invalidate the preview. Source ID comments are metadata for inspection on re-import. Materials, custom attributes and arbitrary meshes are excluded. Export is a one-way snapshot.

Imported buildings are excluded from classified export. Tick **Keep original source** during import only if the entire .arq, including comments, may travel with the SKP. Select that root and choose **Recover original .arq…** to save the original bytes with a revision check. Recovery excludes all subsequent edits. Files imported before RC.18.8 lack that copy.

## Mapping and limits

- Edit geometry inside named building, floor and element groups. Doors and windows become unique component instances with schematic frames and panels. Wall layers and pieces are nested groups. Separate touching parts are not boolean-unioned.
- The converter uses the same profile meshes as IFC export. It supports explicit slab voids, pitched roofs, trimmed walls, hosted fills, stairs, beams, columns and decks. SketchUp uses inches internally. The converter scales geometry without changing model unit settings.
- Material colours and nominal glass transparency transfer. Textures, Enscape settings, swing animations, quantities and constraints stay outside this snapshot. Review skipped installation elements, interior details and networks in the report.
- No direct .skp parsing, live link or automatic replacement. Importing again creates another group. Keep the original .arq and use a separate SketchUp copy for evaluation.
- One complete file up to 256 KiB. Assemble modular projects first. The review payload is limited to 16 MiB. SketchUp may reject fine details. Geometry errors abort the transaction.
- Successful compilation verifies syntax and model constraints only. Check dimensions and omissions before using imported geometry.

## Desktop acceptance checklist

- Courtyard has 13 walls and four space outlines. Verify Living measures 6 × 5 m along the authored boundary, not the finished room faces. Inspect Ground.Ensuite and Ground.D4. Check opening width 850 mm. Undo once and confirm all imported geometry disappears.
- Connections has four profiled walls, four windows, two doors, six lintels, a slab and a roof. Hide the roof and inspect the curved Alcove and Entrance.Entry component.
- Materials has three storeys including a basement. Check negative elevation and coloured layers. Save and reopen a copy, then inspect an imported object.
- Coordination reports two omitted service elements. Check both columns and the beam. Schependomlaan contains space footprints only.
- Cancel review, try invalid input and test repeated import in a scratch model. Record SketchUp build, operating system, file and any Ruby Console errors.

## Rebuild and test

Run from the root with Node 24, zip, unzip and Ruby 3.2+ available.

```sh
npm run setup
npm run build:bridge
npm run build:sketchup
ruby extensions/sketchup/tests/exporter.rb
node extensions/sketchup/tests/review.mjs
ruby extensions/sketchup/tests/builder.rb
```

The RBZ is written to dist/sketchup. CI checks the packaged compiler, geometry and a recording Ruby test double. Desktop acceptance and extension signing are separate release steps.
