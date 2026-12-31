# Frame junctions and openings

Open FrameJunctions.arq in Studio. In Construction choose Frame junctions and openings (Encontros e vãos). Switch between leaves 3 and 5. The frame, window, stone sill and green insulation returns remain visible. Review the head, jambs, sill and corners in the detail selector. Download the SVG at 1:5 or 1:10, or the full-size millimetre DXF. Print SVG at 100% and check the scale bar. A leaf selection filters the 3D view only. Drawings retain the surrounding construction.

Expand Insulation returns, set the head to zero and apply. The count changes from four to three. Undo restores the authored edge. Widths are checked against the frame. Missing edges stay visible as omissions. The cyan geometry represents the available return pieces. Orange members require review. The general collision badge is independent of these local checks.

## Authoring

Extend the existing [masonry](masonry.md) comment on the main file. The following fields are optional fragments of the same JSON object. All lengths are whole millimetres. Keep the .arq source for recompilation.

```json
{
  "lintels": {"Light": {"beam": "Lintel", "minBearingMm": 150, "maxGapMm": 0}},
  "faces": {"Left": {"layer": 3, "side": "outer", "offsetMm": 0, "toleranceMm": 5}},
  "memberGapsMm": {"Left": 10, "Right": 10}
}
```

- Link an existing beam in the wall frame by opening ID. End projections are measured along the wall from the rough opening to the beam ends within the wall. A negative value indicates an uncovered edge. The report flags short projections, a vertical gap above the declared limit or incomplete overlap through any masonry leaf. This measures geometry only. Projection length does not establish bearing capacity or continuous support.
- A face reference compares the outer or inner face of a member with the corresponding face of a one-based layer. Positive offsets point inward. The tolerance limit is inclusive. A warning never moves the frame. Recheck layer numbers after changing an assembly.
- A local gap overrides clearanceMm for the selected member. It cuts masonry in the wall plane. EPS and XPS are cut by the actual member box. The reported cover measures the specified insulation thickness in front of one member. It does not evaluate neighbouring obstructions, heat flow or condensation.
- Use the existing sill declaration with its host opening. An embedded sill interrupts all wall layers, including its ears. A raised threshold is separate. Studio writes existing @return annotations for each edge. Use compatible @insulation bands on adjacent walls to author corners. Gaps at corners refer to the original strips before applying returns.

## Reproducible pilot

The [example](../examples/frame-junctions.arq) has two 90 mm leaves. The 1.50 × 0.20 m lintel occupies 0.300 m². A 1.30 × 0.03 m sill bed occupies 0.039 m². Each leaf therefore measures 12.500 − 0.300 − 0.039 = 12.161 m². The exterior EPS measures 16.200 − 0.039 = 16.161 m² before adding returns. These values and limits are synthetic test inputs.

```sh
node tools/exchange.mjs examples/frame-junctions.arq /tmp/frame-details
node tools/section-gallery.mjs /tmp/frame-details /tmp/frame-details/sections.html
python tools/validate-exchange.py /tmp/frame-details
```

Use a new folder. The validator uses IfcOpenShell and ezdxf. M001.csv reports layers. J001.csv reports contacts, offsets, projections, gaps and edge returns. The manifest and MCP read_project with thermal enabled expose frameJunctions with additional per-leaf overlap, corner, sill and tolerance data. IFC exports linked beams as IfcBeam.LINTEL and stores the link and dimensions on the opening fill. The relational sill void removes material once.

The pilot covers cardinal exterior walls and rectangular members. Non-rectangular and rotated interfaces, fixing design, structural and thermal calculations and comparison against approved office drawings remain outside this check.
