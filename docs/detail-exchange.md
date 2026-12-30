# Construction detail exchange

See [assembly sections](sections.md) for S drawings. The isolated profiles below use D numbers.

Open Returns.arq in Studio. In Studies → Exterior walls → Thermal continuity, select a modelled return and choose SVG 1:5, SVG 1:10 or DXF. Use the normal IFC command for the whole building. Compile from source so the authored geometry is available.

## Reproduce the sample

From the repository with dependencies installed, choose a new output directory. Python packages are optional and used only for independent validation. Run in a separate Python environment.

```sh
npm run build:ts
node tools/exchange.mjs examples/returns.arq exchange
python -m pip install ifcopenshell==0.9.0.post1 ezdxf==1.4.5
python tools/validate-exchange.py exchange
```

Open exchange/index.html locally. Print the individual SVG at actual size, with scaling disabled. The 100 mm bar measures 20 mm on paper at 1:5 and 10 mm at 1:10. These are isolated insulation profiles. Dimension lines show overall extents, with the three size components per solid in the footer. The longer in-plane dimension of horizontal strips is omitted in transverse sections. Confirm axes against the manifest. Adjacent walls and frame details are outside the profile.

The IFC4 export contains IfcCovering solids with INSULATION type, material, storey and Arqon_Identity properties. The host is a wall identifier. GlobalId follows project ID (building name by default), target and piece number within that target. Reordering annotations preserves it. Renaming a target or moving a coordinate-based corner can change it. Sheet numbers follow source order. The manifest binds the source revision to IFC IDs, geometry in metres and the DXF profiles in millimetres.

## Compare an office drawing

Keep an unchanged manifest from the trusted source. Use separate files D001.dxf, D002.dxf and so on, one per target, in an office directory. Map each corresponding profile to its ARQ_ layer from the manifest. The layer suffix encodes the case-sensitive IFC GUID as hex. Use a single closed four-vertex lightweight polyline per solid at full size in mm. Keep the indicated building axes and origin (XY for plans, XZ or YZ for sections mapped to CAD XY). Put notes on unrelated layers. Do not scale or align a discrepancy away.

```sh
python tools/validate-exchange.py exchange office
```

Checks cover the insulation subset only. The validator reads IFC world bounds, mesh volumes, storeys, properties and materials, and compares CAD vertices within 0.01 mm, accepting reversed winding. A mismatch exits nonzero. The office flag records whether a second folder was compared. It cannot certify independence or professional approval. Confirm the revision, print scale, assembly context and interoperability on the target desktop.

The sample has seven details, nine solids and 0.305001 m³. A 1 mm offset in D001 triggers a profile error. Office drawings and desktop confirmation are pending.
