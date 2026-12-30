import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync, cpSync, copyFileSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { checked, channel, filename } from '../site/distribution.ts'
const out = 'dist/portal',
  web = out + '/website',
  downloads = web + '/downloads',
  assets = out + '/assets'
const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const { version: release } = read('package.json')
const run = (bin, ...args) => execFileSync(bin, args, { stdio: 'inherit' })
const npm = (...args) => run('npm', ...args)
const node = (file) => run(process.execPath, file)
if (!process.argv.includes('--assemble')) {
  npm('run', 'build:archicad')
  npm('run', 'build:starters')
  npm('run', 'build:sketchup')
  run('ruby', 'extensions/sketchup/tests/exporter.rb')
  node('extensions/sketchup/tests/review.mjs')
  run('ruby', 'extensions/sketchup/tests/builder.rb')
  npm('--prefix', 'editors/build', 'run', 'build')
  node('tools/check-editor.mjs')
  npm('run', 'build:studio')
  npm('--prefix', 'site', 'run', 'offline')
}
rmSync(out, { force: true, recursive: true })
mkdirSync(assets, { recursive: true })
cpSync('site/dist', web, {
  recursive: true,
  filter: (path) => !['site/dist/offline', 'site/dist/Arqon-Playground.html'].includes(path),
})
run(process.execPath, 'tools/physical.mjs', 'examples/cedar.arq', web + '/structure.html')
run(process.execPath, 'tools/physical.mjs', 'examples/portico.arq', web + '/supports.html')
run(process.execPath, 'tools/physical.mjs', 'examples/portico.arq', web + '/portico.bearings.html')
run(
  process.execPath,
  'tools/physical.mjs',
  'examples/junctions.arq',
  web + '/junctions.thermal.html',
)
run(process.execPath, 'tools/physical.mjs', 'examples/returns.arq', web + '/returns.thermal.html')
const renderPage = web + '/render.html'
writeFileSync(
  renderPage,
  readFileSync(renderPage, 'utf8').replace(
    '</nav>',
    '<a href="structure.html">Wall systems · 3D</a><a href="supports.html">Supports · 3D</a><a href="portico.bearings.html">Bearing areas</a><a href="junctions.thermal.html">Thermal continuity</a><a href="returns.thermal.html">Insulation returns</a></nav>',
  ),
)
mkdirSync(downloads, { recursive: true })
run(process.execPath, '--experimental-strip-types', 'tools/archicad-web.mjs', downloads)
run(process.execPath, '--experimental-strip-types', 'tools/zwcad-web.mjs', downloads)
run(process.execPath, '--experimental-strip-types', 'tools/revit-web.mjs', downloads)
run(process.execPath, '--experimental-strip-types', 'tools/blender-web.mjs', downloads)
run(process.execPath, 'tools/bridge-web.mjs', downloads)
run(process.execPath, 'tools/build-codex.mjs', downloads)
node('tools/check-codex.mjs')
const sources = {
  sketchup: [release, 'dist/sketchup/arqon-' + release + '.rbz'],
  vscode: [read('editors/vscode/package.json').version, 'dist/developer/arqon.vsix'],
  studio: [release, 'studio/dist/Arqon-Studio.html'],
}
const entries = Object.entries(sources).map(([id, [version, path]]) => {
  const file = filename(id, version),
    bytes = readFileSync(path)
  if (id !== 'studio') run('unzip', '-tq', path)
  else if (!bytes.toString('utf8', 0, 200).toLowerCase().includes('<!doctype html'))
    throw Error('Invalid Studio')
  for (const d of [downloads, assets]) copyFileSync(path, d + '/' + file)
  return {
    id,
    version,
    file,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    channel: channel(id, release),
  }
})
const manifest = JSON.stringify(checked({ schema: 1, release, entries }), null, 2) + '\n'
writeFileSync(downloads + '/manifest.json', manifest)
writeFileSync(assets + '/arqon-manifest-' + release + '.json', manifest)
const sums = entries.map((e) => e.sha256 + '  ' + e.file + '\n').join('')
for (const d of [assets, downloads]) writeFileSync(d + '/SHA256SUMS', sums)
run(process.execPath, '--experimental-strip-types', 'tools/check-portal.mjs')
