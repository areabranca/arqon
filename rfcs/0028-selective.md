# RC.6 · Selective IFC authoring

## Try a conversion

1. Open **Schependomlaan.arq** in Studio. Pick a wall, door or window in 3D. Alternatively, click **Author IFC / Editar IFC** in the status bar and search by GlobalId, storey or opening kind.
2. Search for `2YXmX7u6r4yOOh$kIa$Gd6`. Review the host, opening dimensions, edge difference, wall quantities and proposed source. Click **Convert to .arq / Converter para .arq**. The first example converts a window and its host.
3. Repeat with `1FGAmKk99819cnKcUMT2gL` for the partition with a door. The all-floors reference count drops from 2,024 to 2,020. The four converted products now belong to the authored model. Undo restores the previous source and corresponding reference meshes.
4. Save the draft as Selective.arq and export Selective.ifc. Change the window width from 1186 mm to 1286 mm. Open **Author IFC → Converted walls** to inspect volume changes or **Save comparison** to get JSON. Export a separate edited IFC.

The status count is the number of visible reference products. Hiding the reference leaves the authored spaces, walls and fills visible. The example uses its building name, four L0–L3 explicit levels at 3 m intervals and dataset credit to associate saved derivatives with the bundled reference. Retain those identifiers for the overlay. IFC export works independently of the overlay.

## What conversion means

The original public IFC is credited in THIRD-PARTY-NOTICES.txt. The embedded meshes are quantized to millimetres. Of 859 displayed wall elements, 468 are individually eligible. They include 45 doors and 28 windows. Other products remain reference geometry. This is a pilot for one pinned source. Studio does not ingest arbitrary IFC files.

Candidates have axis-aligned wall faces, constant section volume within the rounded mesh check, adequate end clearances and rectangular through cuts. The extractor computes missing rectangles from projected wall geometry. It searches for one same-level, same-axis fill with positive overall dimensions, within 150 mm of the host depth interval and with projected edge differences no greater than 150 mm. It rejects ambiguous, unmatched and shared fills. These are geometric hypotheses. Review each association before applying it. A fill's new dimensions follow the cut. IFC proxies omit manufacturer detail, materials, swing and hardware.

The compiler checks the complete proposed source before the editor applies a single undoable insertion. A candidate can be blocked by another conversion, for example when a join would change wall quantities. All 468 hosts were tested individually. The project is not a full reconstruction.

## Identity and quantities

```arq
wall Inner {
  from (0 mm,12957 mm) to (3150 mm,12957 mm)
  base -90 mm height 2710 mm thickness 214 mm
  ifc "0UEcPQQZf2ruz21iN4LQvo"
}
window View {
  host Inner offset 1592 mm width 1186 mm height 1850 mm sill 860 mm
  ifc "2YXmX7u6r4yOOh$kIa$Gd6"
}
```

On explicit floors, optional `base` measures wall bottom from the storey datum. The sill is relative to that bottom. The wall top must fit the ceiling and the base cannot extend into the previous storey. The optional `ifc` field uses a quoted 22-character IFC GlobalId. I001 rejects malformed IDs, I002 rejects duplicates across the project and B011 rejects a base below the previous ceiling. IDs remain stable when local names or dimensions change. Keep both host and fill IDs intact. Deleting a declaration or stripping an ID brings the corresponding reference geometry back.

The exporter emits authored products only, preserving the four original product IDs. It generates IDs for spaces, cuts and relationships as usual. The original source IFC remains untouched. Reference triangles are excluded from takeoffs. Comparisons use the rounded reference volume. A 100 mm increase in the sample window width adds 0.185 m² to the opening and subtracts 0.03959 m³ from the 214 mm host.

## SDK and verification

```ts
import { compile, proposeIFC, compareAuthored } from '@areabranca/arqon'

const proposal = proposeIFC(source, candidate, compile)
const report = compareAuthored(proposal.model, catalog)
```

The catalog lives in exchange/authoring.json. Supply a host record as candidate. Show proposal.edit and the report to the user. Apply proposal.next only after review and only if the editor still contains proposal.source. The functions do not persist anything.

Use the [pinned IFC and Python dependencies](0024-residential.md) and a built checkout. These commands regenerate the reference and candidate data and test the saved Studio files in a fresh pilot directory.

```sh
python exchange/reference.py schep.ifc studio/schependomlaan.b64
python exchange/selective.py schep.ifc studio/schependomlaan.b64 exchange/authoring.json
python exchange/check_catalog.py schep.ifc > catalog-check.json
npm run release:bundle
node exchange/edit-selective.mjs pilot
python exchange/check_selective.py schep.ifc pilot
```

The edit script expects Selective.arq and writes new files without overwriting existing results. The IFC check requires Selective.ifc and Edited.ifc. It checks IFC4, EXPRESS, IDS, product counts, GlobalIds, host links, original cut placement and edited volume. The catalog check compares all 468 rounded volumes to source meshes. The largest observed absolute difference was 0.000271 m³. The threshold is 0.0003 m³ for this fixture.

With the [FreeCAD environment](0027-openings.md) run `python exchange/freecad_selective.py pilot` using the interpreter matching FreeCAD. This saves and reopens non-parametric components from each revision and checks closed solids and both host volume changes. Native parametric editing, updating the entire source IFC, professional validation and sign-off remain open.
