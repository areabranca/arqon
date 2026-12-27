# Arqon for SketchUp Desktop

Import a complete UTF-8 .arq project as native SketchUp objects. The bundled compiler runs offline in the review dialog. No npm, Ruby installation, server or credentials are required by the end user.

## First import

1. Use a disposable SketchUp Desktop model. The intended test matrix is SketchUp 2024–2026 on Windows and macOS. This preview is unsigned. Respect your organisation’s extension policy.
2. Open **Extensions → Extension Manager → Install Extension** and select the .rbz directly. If using the test kit, unzip only its outer ZIP.
3. Exit group edit mode. Choose **Extensions → Arqon → Import .arq…** and select examples/courtyard.arq.
4. Review the storeys, plans and omissions. The storey menu changes the preview. **Import model** adds all storeys as a new group at the origin. Close the window to cancel.
5. Enter the building and floor groups. Select a wall or opening and choose **Extensions → Arqon → Inspect selection**. The inspector shows the original source properties in metres and the source SHA-256. Properties stay at their imported values after manual edits.
6. Toggle the Arqon tags to isolate roofs, slabs, openings, structure and ceilings. Space outlines are hidden by default. Space-only storeys use the visible Footprints tag. The importer respects existing tag visibility.

## Mapping and limits

- Edit geometry inside named building, floor and element groups. Doors and windows become unique component instances with schematic frames and panels. Wall layers and pieces are nested groups. Separate touching parts are not boolean-unioned.
- The converter uses the same profile meshes as IFC export. It supports explicit slab voids, pitched roofs, trimmed walls, hosted fills, stairs, beams, columns and decks. SketchUp uses inches internally. The converter scales geometry without changing model unit settings.
- Material colours and nominal glass transparency transfer. Textures, Enscape settings, swing animations, quantities and constraints stay outside this snapshot. Review skipped installation elements, interior details and networks in the report.
- No .skp parsing, live link, export or automatic replacement. Importing again creates another group. Keep the original .arq and use a separate SketchUp copy for evaluation.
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
npm run build:sketchup
node extensions/sketchup/tests/review.mjs
ruby extensions/sketchup/tests/builder.rb
```

The RBZ is written to dist/sketchup. CI checks the packaged compiler, geometry and a recording Ruby test double. Desktop acceptance and extension signing are separate release steps.
