import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
const files = [
  'dist/sdk/index.js',
  'dist/sdk/contracts.js',
  'dist/sdk/ifc.js',
  'dist/sdk/portugal.js',
  'dist/sdk/coordination.js',
  'dist/sdk/services.js',
  'dist/sdk/interior.js',
  'dist/sdk/installation.js',
  'dist/sdk/surfaces.js',
  'dist/sdk/bill.js',
  'dist/sdk/tile-layout.js',
  'dist/sdk/tile-angle.js',
  'dist/sdk/circuits.js',
  'dist/sdk/studies.js',
  'dist/sdk/dimensions.js',
  'dist/sdk/modules.js',
  'dist/sdk/storey.js',
  'dist/sdk/selective.js',
  'dist/sdk/reference.js',
  'dist/sdk/ownership.js',
  'dist/sdk/project.js',
  'dist/sdk/units.js',
  'dist/sdk/details.js',
  'dist/sdk/room-edit.js',
  'dist/sdk/review.js',
  'dist/sdk/source.js',
  'dist/sdk/runtime.js',
  'dist/sdk/arqon.wasm',
  'examples/courtyard.arq',
  'examples/house.arq',
  'examples/quinta.arq',
  'examples/materials.arq',
  'examples/components.arq',
  'web/index.html',
  'dist/web/main.js',
  'dist/sdk/forms.js',
  'dist/sdk/authoring.js',
  'dist/sdk/connections.js',
  'dist/sdk/profiles.js',
  'dist/web/section.js',
  'node_modules/earcut/src/earcut.js',
  'dist/web/view.js',
  'dist/web/tile-material.js',
  'dist/web/locale.js',
  'dist/web/labels.js',
  'dist/web/study-view.js',
  'node_modules/three/build/three.module.js',
  'node_modules/three/build/three.core.js',
  'node_modules/three/examples/jsm/controls/OrbitControls.js',
]
createServer(async (req, res) => {
  const path = !req.url || req.url === '/' ? 'web/index.html' : req.url.slice(1)
  try {
    if (!files.includes(path)) throw Error()
    const bytes = await readFile(new URL('../../' + path, import.meta.url))
    res.setHeader(
      'Content-Type',
      { js: 'text/javascript', html: 'text/html', wasm: 'application/wasm' }[
        path.split('.').pop() ?? ''
      ] || 'text/plain',
    )
    res.end(bytes)
  } catch {
    res.writeHead(404).end()
  }
}).listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173'))
