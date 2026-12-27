# RFC 0011 · Discipline coordination

## First run

Open Coordination.arq in Studio. In the AI tab, toggle Architecture, Structure and Services independently. The red overlay marks the overlap envelope. Locate reveals the selected service on its storey. Preview route, compare Original with Proposed, then approve or reject. Undo restores the previous elevation and the clash. Layers change visibility only. Export always includes every discipline in the approved model.

[Workshop](../examples/coordination.arq) has one beam and duct intersection. The beam underside is 3.2 m. The 400 mm duct starts at 3.1 m and reaches 3.5 m. The local rule lowers its underside to 2.7 m for a 100 mm vertical gap.

## Floor declarations

Declare members after the architectural elements and stair, before a flat roof. Each ID must be unique on its floor. Use the south-west corner of the bounding footprint and measure elevation from the storey to the underside. Dimensions must be positive, and the complete member must fit vertically. The compiler accepts the usual length expressions. Editing through a proposal requires a literal elevation.

```arq
beam B1 { at (4.8 m, 0.4 m) size (400 mm, 6.2 m) height 600 mm elevation 3.2 m }
duct Supply { at (0.5 m, 3 m) size (9 m, 600 mm) height 400 mm elevation 3100 mm }
pipe Return { at (0.5 m, 4.8 m) along x length 9 m diameter 140 mm elevation 2.7 m }
```

Columns and decks use beam syntax with the keywords column and deck. A deck represents an additional structural plate. Avoid duplicating an existing architectural slab. Pipes are horizontal cylinders along positive x or y. IR 4 adds optional floor.members. Projects without members retain their previous wire shape. Use matching validators for projects containing members.

## Review and SDK

```ts
import { compile, findClashes, suggestElevation, revision, reviewChanges } from '@areabranca/arqon'

const result = compile(source)
if (!result.success) throw Error(JSON.stringify(result.diagnostics))
const clash = findClashes(result.model)[0]
if (clash) {
  const elevation = suggestElevation(result.model, clash.service)
  if (elevation !== null) {
    const candidate = await reviewChanges(source, {
      revision: await revision(source),
      operations: [{ kind: 'service', target: clash.service, changes: { elevation } }]
    })
    console.log(candidate)
  }
}
```

The MCP read_project response exposes members, clash pairs and suggested elevations. Ask a client to use propose_changes with kind service and return the request object. Paste that into Studio for review. The local Resolve Ground.Supply command uses the same approval path. Neither MCP tool writes a file.

Checks compare each service with structural members on the same storey in millimetres. Face contact is allowed. Pipes use the circular cross-section for detection. Reported centres and dimensions refer to bounding overlaps. Suggested moves try the nearest available vertical interval, preferring the lower one on ties. The default 100 mm margin applies vertically to members with overlapping footprints. The SDK accepts another margin in metres. Manually requested moves are checked for envelope intersections without enforcing this demonstration margin.

The solver shifts a whole straight segment. It does not generate fittings, preserve connections, check wall crossings, calculate headroom, inspect service-to-service clashes globally, check supports or verify regulations. Review all clearances and endpoints before using a route. Existing architectural takeoffs exclude new members. [RFC 0032](0032-services.md) adds typed systems, risers, falls and declared connections.

## IFC and BCF

Beams, columns, decks, ducts and pipes export as IfcBeam, IfcColumn, IfcSlab, IfcDuctSegment and IfcPipeSegment. Their source IDs and disciplines appear in Arqon_Identity. The optional [Python environment](0010-ifc.md) can create a BCF 2.1 topic for an intersecting pair.

```sh
node dist/sdk/ifc-cli.js examples/coordination.arq Workshop.ifc
python exchange/check.py Workshop.ifc --clash Ground.B1 Ground.Supply Supply.bcfzip
```

The checker reads both IFC shapes in world coordinates, verifies the intersection and selects both GlobalIds in the saved viewpoint. AssignedTo is HVAC for a duct and Plumbing for a pipe. It creates a local file only. With the resolved model the same command reports no intersection and writes no issue.
