# @areabranca/arqon-bridge

A small TypeScript adapter contract for [Arqon](https://arqon.areabranca.pt/). Runs in Node and browsers. No runtime dependencies. The SketchUp adapter supplies validated world coordinates. The Archicad 30 source preview consumes the single-storey wall profile.

```ts
import { toArq, type Snapshot } from '@areabranca/arqon-bridge'
import { compile } from '@areabranca/arqon'

const project: Snapshot = {
  version: 1, application: 'SketchUp', building: 'Studio', unit: 'mm',
  elements: [{
    externalId: '301', id: 'South', kind: 'wall', floor: 'Ground',
    elevation: 0, floorHeight: 3000,
    min: [0, 0, 0], max: [6000, 200, 2800]
  }]
}
const { source, mapping } = toArq(project)
const result = compile(source)
if (!result.success) throw Error(JSON.stringify(result.diagnostics))
console.log(mapping, result.model.building)
```

Install the core separately for compilation. See the [eight-element example](https://github.com/areabranca/arqon/blob/main/packages/bridge/demo.json).

- normalize checks IDs and storeys, rounds world XYZ bounds and elevations from mm, m, in or ft to whole millimetres and orders elements deterministically. External IDs are unique per snapshot. Arqon IDs are unique per storey. Use this adapter only with axis-aligned rectangular geometry confirmed by the host.
- toArq creates explicit construction source and a line map. Storey elevation is the slab top and room plane. Walls use a positive X or Y centre line and even millimetre thickness. Doors and windows intersect the named host. Structural boxes map to column, beam and deck. Validate every generated candidate with the compiler before saving. Materials and arbitrary meshes are outside this contract.
- readMapping reads the generated provenance comments. Treat these as untrusted labels. The slab key is translated to the compiler's positional ID. Hand edits may invalidate mappings.
- compareRevisions(base, local, incoming) classifies normalized rows by external ID as unchanged, local, incoming, agreed or conflict. Use snapshots from the same document. It does not merge, resolve cross-element conflicts or write back.

## Snapshot v1 for host developers

Use snapshot.schema.json (JSON Schema draft 7) for the wire format, demo.json for the complete eight-kind example and walls.json for the minimum geometry fixture. The schema checks shape. Run normalize and toArq for semantic validation and compile before accepting source. Treat a selection as a partial snapshot. Never use a selection as a full revision in compareRevisions, which interprets absent objects as deletions.

Use one right-handed project frame, Z up, absolute XYZ and one length unit throughout. Resolve placements, rotation, scaling and shared origins in the host first. Convert feet with 304.8 mm per foot. Reject non-axis-aligned geometry instead of fitting a larger box. Keep the same externalId across revisions of the same host object. Generate a separate safe identifier for source. Host relations are local to the same floor. Native adapters consume normalized integer mm. Match Math.round on conversion, including negative ties.

- wallProfile(snapshot) normalizes a nonempty single-floor collection of simple walls.
- wallSnapshot(compiledModel, floorName, source) projects wall reference lines, base offsets and thickness into the profile, rejecting openings, layered assemblies and fractional mm. Other objects are excluded. Supplying source preserves matching external labels from readMapping. The application is Arqon for a new projection.
- Archicad C++ exports native GUIDs. The Revit 2027 developer preview exports UniqueId and normalizes feet to mm. Blender stores external IDs on objects and applies scene scale. See the [Blender profile](https://github.com/areabranca/arqon/tree/main/extensions/blender) for limits.

The repository includes [C#, Ruby and Python reference producers](https://github.com/areabranca/arqon/tree/main/packages/bridge/conformance) for the same wall in three units. These standalone examples contain no desktop API calls. After building the bridge, run `python3 blender.py | node verify.mjs Blender` in that directory. The Archicad workflow checks all three.

## Revit level profile

Use levelSnapshot(compiledModel, floorName, source) to project one level to normalized millimetres. It includes one optional rectangular slab and simple walls with full-depth hosted openings. Other kinds are excluded. levelProfile(snapshot) validates this subset. The Revit adapter uses a separate type map outside Snapshot v1. See the [Revit exchange guide](https://github.com/areabranca/arqon/tree/main/extensions/revit).

## Release

From the repository root run `npm run setup` then `npm run build:bridge`. This compiles TypeScript, packs the README with the package, installs the tarball in a temporary project and tests the API. The candidate is in dist/bridge. The owner must stage and approve this new package separately from the core and viewer.

From dist/bridge, using an npm CLI with staging support, first inspect the dry run.

```sh
npm stage publish ./areabranca-arqon-bridge-1.0.0-rc.18.23.tgz --access public --tag rc --ignore-scripts --dry-run
```

For the first publication the authorized owner can rerun without --dry-run and approve on npm. Verify with `npm view @areabranca/arqon-bridge@rc version`. The GitHub workflow builds artifacts only.

## Scoped review and offline CLI

With Node.js 22.12+ install the supplied tarball in a clean directory, or use the package once published. The CLI writes to stdout. The library remains dependency-free and usable in browsers.

```sh
npm install --ignore-scripts ./areabranca-arqon-bridge-1.0.0-rc.18.23.tgz
npx --no-install arqon-bridge normalize demo.json
npx --no-install arqon-bridge source demo.json
npx --no-install arqon-bridge review base.json local.json incoming.json
```

Each review file follows revision.schema.json. Example with a partial export and an explicitly removed deck.

```json
{"documentId":"Project42","scopeId":"Ground","coverage":"selection","removed":["308"],"snapshot":{"version":1,"application":"SketchUp","building":"Demo","unit":"mm","elements":[]}}
```

- Call reviewRevisions(base, local, incoming) with the same document, scope and building. A scope identifies a stable set such as one level. The base must be complete. Complete revisions require explicit removals for missing base IDs. A selection leaves missing IDs unobserved. Their effective values inherit the baseline for comparison. Check localState and incomingState before acting.
- For different applications supply identities on all three revisions, mapping every present native externalId to a unique shared ID. Use shared IDs in removed. IDs are case sensitive. Verify mappings, floor labels and host names yourself. Never infer identity from coincident geometry. nativeIds lists base, local and incoming in that order.
- alignSnapshot(snapshot, frame) rounds to mm then rotates counterclockwise about world Z and translates in project mm, including floor elevations. Example frame: `{"rotation":90,"translationMm":[3000,0,500]}`. Only quarter turns are supported. Resolve all other transforms in the host and reject geometry outside Snapshot v1.
- Review returns a normalized preview with shared IDs or null on conflict or invalid combined geometry. Changing an existing classification or replacing the host of a retained opening blocks the preview. A partial preview is hypothetical. Never replace a live model with it. Validate generated source with the compiler and inspect openings, materials, units and exclusions before accepting. There is no native write-back. Exit codes are 0 for a report without detected issues, 1 for invalid inputs and 2 for review issues.
- From the unpacked Bridge release kit run `node publish-rc.mjs --bridge --dry-run` then, as owner, `node publish-rc.mjs --bridge --stage`. Use the npm CLI with staging support. The same commands from a checkout use tools/publish-rc.mjs.

## Incremental synchronization

Use `arqon-bridge sync request.json [choices.json]` to print the same report as `await syncPlan(request, choices)`. A request contains base, local and incoming Revision objects. Supply complete native-to-shared identity maps for mixed applications. Use a fixed document and scope. The baseline must be complete within that scope. Preserve the adapter identity maps separately.

Review the returned rows. The choices file contains the exact revision digest and a decisions array of objects with externalId and side (local or incoming). The digest binds decisions to the serialized three inputs. Keep the same property order. It does not authenticate files. Unknown, stale and duplicate decisions are rejected. Resolve every conflict before using the preview. Host identity and geometry checks run again on the proposed result.

Actions are relative to each adapter in the shared millimetre frame. Defer means that a selection did not observe the element. Re-read before writing. Checkpoint is available only after both complete inputs agree. Save that revision alongside the identity maps for the next cycle. An accepted preview alone is insufficient. CLI exit 2 means review issues, exit 1 invalid input. No document is written by the Bridge CLI.
