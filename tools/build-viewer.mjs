import { build } from 'vite'
import { readFileSync, copyFileSync } from 'node:fs'
import { resolve } from 'node:path'
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const core = read('package.json')
const viewer = read('packages/viewer/package.json')
if (
  viewer.version !== core.version ||
  viewer.peerDependencies[core.name] !== core.version ||
  viewer.name !== '@areabranca/arqon-viewer' ||
  viewer.private ||
  viewer.publishConfig?.tag !== 'rc' ||
  viewer.publishConfig.access !== 'public' ||
  viewer.publishConfig.registry
)
  throw Error('Check viewer version, core peer and public RC metadata')
for (const name of ['LICENSE', 'THIRD-PARTY-NOTICES.txt'])
  copyFileSync(name, 'packages/viewer/' + name)
await build({
  configFile: false,
  root: resolve('packages/viewer'),
  build: {
    target: 'es2022',
    lib: {
      entry: resolve('packages/viewer/index.js'),
      formats: ['es'],
      fileName: () => 'index.js',
    },
    rolldownOptions: { external: [/^three(?:\/|$)/, 'earcut'] },
  },
})
