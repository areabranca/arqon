import { build } from 'vite'
import { zipSync } from 'fflate'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { builtinModules } from 'node:module'

const root = 'dist/codex-marketplace'
const plugin = root + '/plugins/arqon'
const downloads = process.argv[2] || 'dist/codex'
const { version } = JSON.parse(readFileSync('package.json'))
rmSync(root, { recursive: true, force: true })
cpSync('extensions/codex', root, { recursive: true })
for (const path of [
  'LICENSE',
  'THIRD-PARTY-NOTICES.txt',
  'dist/sdk/arqon.wasm',
  'dist/sdk/cycles.py',
  'dist/sdk/interiors.py',
  'dist/sdk/enhance.py',
  'examples/views/calibrated.json',
  'examples/views/areabranca.json',
  'examples/lounge.arq',
  'examples/views/lounge.json',
  'examples/components.arq',
  'examples/coordination.arq',
])
  cpSync(path, plugin + '/' + path.split('/').pop())
for (const path of [
  '@kninnug/constrainautor/LICENSE',
  'delaunator/LICENSE',
  'mgrs/license.md',
  'polygon-clipping/LICENSE.md',
  'proj4/LICENSE.md',
  'robust-predicates/LICENSE',
  'splaytree/Readme.md',
  'wkt-parser/LICENSE.md',
])
  cpSync('node_modules/' + path, plugin + '/licenses/' + path)
cpSync('examples/team', plugin + '/team', { recursive: true })
const manifest = JSON.parse(readFileSync(plugin + '/plugin.json'))
if (manifest.version !== version) throw Error('Update the Codex plugin version')
await build({
  configFile: false,
  ssr: { noExternal: true },
  publicDir: false,
  build: {
    ssr: 'dist/sdk/mcp.js',
    target: 'node22',
    outDir: plugin,
    emptyOutDir: false,
    rolldownOptions: {
      output: { entryFileNames: 'arqon-mcp.mjs', codeSplitting: false },
      plugins: [
        {
          name: 'check-imports',
          generateBundle(_, chunks) {
            for (const entry of Object.values(chunks))
              if (entry.type === 'chunk')
                for (const id of [...entry.imports, ...entry.dynamicImports])
                  if (!builtinModules.includes(id.replace(/^node:/, '')))
                    throw Error('External dependency ' + id)
          },
        },
      ],
    },
  },
})
const files = {}
for (const path of readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (!path.isFile()) continue
  const key = path.parentPath.slice(root.length).replaceAll('\\', '/').replace(/^\//, '')
  files[key ? key + '/' + path.name : path.name] = readFileSync(path.parentPath + '/' + path.name)
}
const bytes = zipSync(files, { mtime: new Date(2020, 0, 1) })
const file = 'arqon-codex-' + version + '.zip'
mkdirSync(downloads, { recursive: true })
writeFileSync(downloads + '/' + file, bytes)
writeFileSync(
  downloads + '/codex.json',
  JSON.stringify({
    file,
    version,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  }),
)
