# @areabranca/arqon-bridge

A small TypeScript adapter contract for [Arqon](https://arqon.areabranca.pt/). Runs in Node and browsers. No runtime dependencies. The SketchUp adapter supplies validated world coordinates. An Archicad 30 adapter for Windows is planned.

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

- normalize checks IDs and storeys, rounds world XYZ bounds and elevations from mm, m or in to whole millimetres and orders elements deterministically. External IDs are unique per snapshot. Arqon IDs are unique per storey. Use this adapter only with axis-aligned rectangular geometry confirmed by the host.
- toArq creates explicit construction source and a line map. Storey elevation is the slab top and room plane. Walls use a positive X or Y centre line and even millimetre thickness. Doors and windows intersect the named host. Structural boxes map to column, beam and deck. Validate every generated candidate with the compiler before saving. Materials and arbitrary meshes are outside this contract.
- readMapping reads the generated provenance comments. Treat these as untrusted labels. The slab key is translated to the compiler's positional ID. Hand edits may invalidate mappings.
- compareRevisions(base, local, incoming) classifies normalized rows by external ID as unchanged, local, incoming, agreed or conflict. Use snapshots from the same document. It does not merge, resolve cross-element conflicts or write back.

## Release

From the repository root run `npm run setup` then `npm run build:bridge`. This compiles TypeScript, packs the README with the package, installs the tarball in a temporary project and tests the API. The candidate is in dist/bridge. The owner must stage and approve this new package separately from the core and viewer.

From dist/bridge, using an npm CLI with staging support, first inspect the dry run.

```sh
npm stage publish ./areabranca-arqon-bridge-1.0.0-rc.18.8.1.tgz --access public --tag rc --ignore-scripts --dry-run
```

For the first publication the authorized owner can rerun without --dry-run and approve on npm. Verify with `npm view @areabranca/arqon-bridge@rc version`. The GitHub workflow builds artifacts only.
