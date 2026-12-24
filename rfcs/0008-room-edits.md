# RFC 0008 · Room edits

The new SDK function `proposeRoomEdit(source, key, changes)` accepts one exact floor-qualified room ID and a partial set of numeric `x`, `y`, `width` and `depth` values in metres. It returns `{ source, edits, model }` after compiling both the original and the proposed source. The function throws on failure. It does not write files.

## Source preservation

- Only rectangular rooms and instances are targets. Coordinates use the south-west corner. Direct numeric literals retain m, cm or mm. The SDK respects the compiler’s 1 mm precision and 100 km magnitude limit.
- Instance dimensions with no existing override are inserted before the instance’s closing brace. Changing an override never edits the shared definition. Anchored coordinates, computed expressions, comments inside literals and polygon vertices are protected.
- Text edits are ordered from highest original offset to lowest. Ranges use zero-based UTF-16 offsets with an exclusive end. An unchanged request returns no edits. Apply the result only to the same original string. Studio checks that string against Monaco before committing.
- References, anchors, wall splits, quantities and openings are recomputed by the compiler. An edit may affect other elements. A successful compilation does not imply engineering or regulatory approval.

## Interaction

The orthographic camera projects a floor origin and two metre vectors into screen coordinates. Inverting that two-dimensional basis maps the pointer delta back to plan coordinates. Edge-on views cannot resolve both axes. Orbit or use Floor plan to recover. West and south anchors hold the opposite edge fixed during a resize.

The outline is a preview of the target footprint. Studio compiles the candidate again at release and submits all replacements as one undo group. The underlying IR, takeoff and saved source remain unchanged during a drag. A failed edit or Escape leaves the previous geometry intact.
