# RFC 0006 · Architectural details

## Source and geometry

At the end of a door declaration, use `swing left` or `swing right`. The hinge is the low-offset jamb along the compiled wall from → to direction. Left rotates the clear leaf counterclockwise in plan, right clockwise. Omission leaves an unhanded opening. Swing clearance and accessibility checks are outside this revision.

For either opening, optionally append `frame 60 mm` after sill or swing. The default face width is the smaller of 55 mm and one fifth of each opening dimension. Windows have two equal panes and one central mullion. A positive clear width and height are required.

After the final floor's stair and before its closing brace, optionally specify `roof flat thickness 200 mm`. The roof follows the union of indoor room polygons at floor height. It has no overhang, stair shaft, fall, insulation or supporting structure. Terraces and pools are uncovered.

## Compatibility and quantities

IR 4 adds optional Opening.swing, Opening.frame and Floor.roofThickness. Omitted syntax emits no additional keys. Upgrade strict schema validators before ingesting detailed files. Older compilers reject the new syntax. All lengths in the model use metres.

The separate detail schedule reports gross opening area, frame face width, frame stock length (jambs plus between-jamb rails and window mullion), net glass or leaf area and roof footprint and volume. These are geometric estimates without allowances, prices or waste. Material totals and existing CSV columns stay unchanged. Hiding a roof only changes the view.
