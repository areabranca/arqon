# RC.5 · Opening conventions and authoring exchange

## View the residential reference

Open the standalone Studio and select **Schependomlaan.arq**. Use **IFC reference on** in the status bar to hide the original physical geometry. Select **L0** and **Cutaway** to inspect the ground floor. Switch to **Floor plan** for a top view. The architecture, structure and services filters apply to the reference.

The source contains 100 editable space outlines. The reference adds 2,024 read-only IFC products including 859 walls, 251 slabs, 205 doors and 254 windows. It loads only for the bundled source text, ignoring surrounding whitespace. Changing that text removes the reference. Undo the changes or reopen the original example to restore it. Studio embeds the compressed data for offline use. The standalone .arq file does not include meshes.

The viewer groups selected meshes by their bottom elevation, using the top elevation for slabs, with offsets to associate finishes with storeys. These are display groups. Selection, takeoff, review and IFC export continue to use only authored elements. The reference excludes foundations below the displayed levels, roof-level elements, coverings, unmeshed products and other unsupported classes. A 1.2 m clipping plane displays cut views with section outlines for walls, columns and fills, without generating solid caps.

The original design model is by ROOT bv for Hendriks Bouw en Ontwikkeling, collected by Stijn van Schaijk. See THIRD-PARTY-NOTICES.txt for CC BY 4.0 attribution and the [pinned source](0024-residential.md). Rebuild using the Python dependencies in exchange/requirements.txt.

```sh
python exchange/reference.py schep.ifc studio/schependomlaan.b64
python exchange/source_quantities.py schep.ifc > source-quantities.json
npm run release:bundle
```

## Model the openings

Select **Envelope.arq → Quantities → Opening schedule**. In Portuguese select **Quantidades → Mapa de vãos**. The report includes room and slab quantities and the opening schedule.

```arq
building Workshop {
  floor Ground {
    height 3 m construction explicit
    wall Front { from (0 m,0 m) to (7 m,0 m) thickness 250 mm }
    door Entry { host Front offset 1 m width 1.6 m height 2.2 m frame 60 mm family double }
    window Light { host Front offset 4 m width 2 m height 1.5 m sill 800 mm frame 50 mm family single }
  }
}
```

A family follows an explicit frame. Single windows have one pane and no central mullion. Double windows have two equal panes and a mullion of frame width. A double door has two equal closed leaves without a central post. Only single doors accept a swing direction. Existing framed openings default to single doors and double windows. IFC uses simplified fills where the project has no detailed frame. Closed IFC geometry does not describe the swept path of a leaf.

On an explicit floor, add `wrap` after the optional envelope and before the thickness or room declarations. Right-angle L corners with matching named assemblies, oriented end to start, then use mitres. T joins and incompatible assemblies keep the existing trim rules. Layer volumes follow the cut planes.

Use `openingSchedule(model)` from `@areabranca/arqon`. The rough area is the width times the height of the cut. Clear area deducts jambs, head, window sill and any mullion. Frame area is the difference. Panel width divides the combined clear width by the number of panels. These dimensions do not establish accessibility clearance. IFC properties include RoughArea and ClearArea, with Family for explicitly selected families.

## Interpret the public source

The original screening flagged 77 doors and seven windows. All 77 door areas and five window areas agree with the width and height in their BaseQuantities schedule within the [RC.4 tolerance](0026-envelope.md). Those dimensions differ from OverallWidth and OverallHeight. For example, a 1.034 × 2.596 m door has scheduled dimensions of 1.030 × 2.596 m and a scheduled area of 2.67388 m². This explains the arithmetic. The intended contractual dimension requires confirmation.

Two windows have zero scheduled dimensions despite positive product dimensions. They remain unresolved. The source audit preserves every original review flag and adds a reviewBasis to each exception. Unavailable geometry and missing fields remain separate.

## Verify the authored example

Save the Studio downloads for Envelope.arq as Envelope.ifc and quantities.json. Run the independent IFC checks with the Python environment above.

```sh
python exchange/envelope.py Envelope.ifc quantities.json
```

For the FreeCAD check use the Python interpreter matching FreeCAD. The tested Linux environment uses FreeCAD 1.0.0, Python 3.13 and IfcOpenShell 0.9.0.post1. Make FreeCAD, its Ext directory, BIM and Python dependencies available to the interpreter.

```sh
PYTHONPATH="/usr/lib/freecad/lib:/usr/share/freecad/Ext:/usr/share/freecad/Mod/BIM:$PYTHONPATH" /usr/bin/python3 exchange/freecad_check.py Envelope.ifc quantities.json
```

The check selects non-parametric BIM components. It adapts the legacy BREP output flag and omits the removed sewing flag in memory for the duration of import. It checks valid closed solids and volumes for ten walls, four slabs and eight fills, saves a temporary FCStd, reopens it and repeats all 22 checks. This covers the authored fixture in FreeCAD. Native parametric editing, independent Archicad export and professional review remain pending.
