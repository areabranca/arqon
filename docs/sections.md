# Architectural assembly sections

In Studio select Returns.arq → Studies → Exterior walls → Thermal continuity. Select an exterior L corner, opening edge, slab or flat roof. Use **Ver corte** to inspect the assembly. The 1:5 and 1:10 buttons download A3 SVG sheets. DXF exports full-size local geometry in millimetres. Original return-only drawings remain separate.

## Reproduce the sample

Use fresh output paths after the TypeScript build. Install the optional Python readers described in [detail exchange](detail-exchange.md) to check geometry.

```sh
node tools/exchange.mjs examples/returns.arq exchange
node tools/section-samples.mjs exchange/comparacao
node tools/section-gallery.mjs exchange sections.html
python tools/validate-exchange.py exchange
```

Open sections.html offline. The four comparison studies use the same Garden jamb and separate sources. Masonry uses block courses, LSF uses stud and flange sections, and ICF uses EPS forms with a cast core. The EPDM example substitutes a named 2 mm layer within the original thickness for graphic testing. No alternative alters the reference IFC.

The sample contains 44 assembly drawings (S), seven individual return details (D), and nine return solids. S024 shows the 15 mm overlap between the entry threshold and floor. S025 cuts the Garden jamb at 1550 mm. S028 shows the stone sill. Check the 100 mm scale bar after printing at actual size.

## Coordinates and review

- Sections cover 1000 × 950 mm about the stated origin in building XYZ millimetres. Apply the printed XY, XZ or YZ axes to the local DXF coordinates. Jambs and corners use a horizontal mid-height cut. Other drawings cut across the host at the finding station. Polygon intersections use a half-open edge convention and include slab voids.
- Layer order and thickness describe the reference host. Hatches distinguish materials. The orange overlay flags overlaps of sill or threshold profiles with other cut rectangles, including intentional embedding. Review these individually. The frame uses the render convention, with a centred study depth up to 85 mm. No product-specific frame or glazing profile is inferred.
- Material IDs containing EPDM, membran, waterproof or imperme flag possible waterproofing in the reference assembly. Verify the specification, termination and continuity manually. No membrane is added automatically. A visible layer or a geometric overlap cannot establish construction performance.
- Scope covers cardinal exterior walls with assemblies and flat plates. Vertical views include parallel walls at the cut. Arbitrary wall forms, pitched roofs, services, fasteners and off-plane geometry are omitted. The batch limit is 256 S drawings. Physical system limits also apply. SVG legends show up to nine layers and thirteen labels. See the manifest for the complete data.
- The validator checks S sheet sizes and profile placement at both scales, plus closed SEC_ DXF rectangles by layer within 0.01 mm. Use a second directory with matching S and D drawings to compare independent CAD profiles. Keep local origins and layer names. The IFC check remains scoped to authored insulation. Desktop review in ZWCAD 2024 Standard and independent office drawings are pending.
