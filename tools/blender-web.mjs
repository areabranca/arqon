import { zipSync, unzipSync } from 'fflate'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { versionPattern } from '../site/distribution.ts'
const out = process.argv[2] ?? 'dist/blender',
  dir = 'dist/blender-extension'
const { version } = JSON.parse(readFileSync('package.json'))
assert.match(version, versionPattern)
const inputs = {}
for (const path of ['blender_manifest.toml', '__init__.py', 'geometry.py', 'convert.mjs'])
  inputs[path] = readFileSync('extensions/blender/addon/' + path)
for (const [file, path] of Object.entries({
  LICENSE: 'LICENSE',
  'README.md': 'extensions/blender/README.md',
  'demo.arq': 'extensions/blender/demo.arq',
  'runtime.mjs': 'dist/sdk/runtime.js',
  'bridge.mjs': 'packages/bridge/dist/index.js',
  'arqon.wasm': 'arqon.wasm',
}))
  inputs[file] = readFileSync(path)
const file = 'arqon-blender-' + version + '.zip'
const zip = zipSync(inputs, { mtime: new Date(2020, 0, 1) })
mkdirSync(dir, { recursive: true })
for (const [name, data] of Object.entries(unzipSync(zip))) {
  assert.ok(data.length && inputs[name].equals(data))
  writeFileSync(join(dir, name), data)
}
function run(mode, input) {
  return JSON.parse(execFileSync(process.execPath, [join(dir, 'convert.mjs'), mode], { input }))
}
for (const [mode, path] of [
  ['arq', 'extensions/blender/demo.arq'],
  ['json', 'packages/bridge/demo.json'],
]) {
  const result = run(mode, readFileSync(path))
  assert.equal(result.warnings.length, 0)
  const round = run('arq', result.source)
  assert.equal(round.snapshot.elements.length, result.snapshot.elements.length)
  assert.deepEqual(
    round.snapshot.elements.map((e) => e.externalId),
    result.snapshot.elements.map((e) => e.externalId),
  )
  if (mode === 'arq') assert.deepEqual(round.snapshot.elements, result.snapshot.elements)
}
mkdirSync(out, { recursive: true })
writeFileSync(join(out, file), zip)
const sha256 = createHash('sha256').update(zip).digest('hex')
writeFileSync(
  join(out, 'blender.json'),
  JSON.stringify({ version, file, bytes: zip.length, sha256 }, null, 2) + '\n',
)
console.log('Blender extension and eight-kind exchange passed', file)
