# Shutter boxes and sill drainage

Open [SillDrainage](../examples/sill-drainage.arq) in Studio and select Construção → Encontros e vãos → Posição da caixilharia. Move the shutter from open to closed and reset the preview. To persist a position edit `closed` in the shutter declaration. Apply a slope change in the panel and inspect the section through the sill.

## Read the study

The 200 mm high box recesses 180 mm into a 300 mm wall. Each leaf loses only its intersected volume. The lintel sits above the box. Moving the lintel into the recess should block compilation. The inner leaf survives but the recess removes all 80 mm of EPS locally. Review the head with a supplier before accepting this detail.

For mapped straight cardinal exterior masonry walls with rectangular openings, extend the [placement annotation](placement.md) with the following fields.

| Field | Example | Measurement |
| --- | ---: | --- |
| guideMm | 25 | Clearance per side. The 1200 mm opening leaves a 1150 mm curtain. |
| stopGapMm | 6 | Bottom clearance above the sill datum. Full travel is 1494 mm. |
| slopePct | 5 | Outward fall from the outer seal. The seat stays level. |
| endDamMm | 12 | Side upstand on the folded sheet. |

At 45% the curtain drops 672.3 mm. Set both clearances to zero and inspect conflicts even at 0% closed. The check covers the entire straight path. It does not simulate the roller or model proprietary guide profiles.

The setback less subframe and seal exposes 77 mm inside the wall face. The stone projects 40 mm further, so its fall is 117 × 0.05 = 5.85 mm. The sheet reaches 55 mm past the face and falls 6.60 mm before its 18 mm drip. Use side returns in this study. A flat sill return cannot follow the sloping tray.

## Verify the exchange

After building the SDK and installing the exchange validator dependencies, run from the repository root.

```sh
node tools/exchange.mjs examples/sill-drainage.arq /tmp/box-study
node tools/section-gallery.mjs /tmp/box-study /tmp/box-study/sections.html
python tools/validate-exchange.py /tmp/box-study
```

Compare B001.csv with the IFC solids and DXF sections. MCP clients can request `read_project` with `thermal: true` and inspect `thermal.frameJunctions[].openings[].placement`. The synthetic study checks geometry. Hydraulic performance, waterproofing, thermal continuity and structural approval require independent project review.
