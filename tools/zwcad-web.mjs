import { zipSync, unzipSync } from 'fflate'
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { versionPattern } from '../site/distribution.ts'
import { importDXF } from '../dist/sdk/cad.js'
const out = process.argv[2] ?? 'site/dist/downloads'
const { version } = JSON.parse(readFileSync('package.json'))
assert.match(version, versionPattern)
const file = 'arqon-zwcad-' + version + '.zip'
const inputs = {}
for (const path of [
  'arqon.wasm',
  'LICENSE',
  'dist/sdk/runtime.js',
  'dist/sdk/cad.js',
  'dist/sdk/inference.js',
  'dist/sdk/services.js',
  'extensions/archicad/demo.arq',
  'extensions/zwcad/demo.aqs',
  'extensions/zwcad/Arqon.lsp',
  'extensions/zwcad/README.md',
  'extensions/zwcad/exchange.mjs',
  'extensions/zwcad/shared.mjs',
  'extensions/zwcad/mcp.mjs',
  'extensions/zwcad/settings.json',
]) {
  inputs[path.split('/').pop()] = readFileSync(path)
}
inputs['bridge.js'] = readFileSync('packages/bridge/dist/index.js')
inputs['package.json'] = Buffer.from(JSON.stringify({ version, private: true, type: 'module' }))
const script = inputs['Arqon.lsp'].toString()
let depth = 0
for (const line of script.split('\n')) {
  if (line.startsWith('(defun')) assert.equal(depth, 0, line)
  for (const c of line.replace(/"[^"]*"|;.*/g, '')) {
    if (c === '(') depth++
    if (c === ')') depth--
    assert(depth >= 0, line)
  }
}
assert.equal(depth, 0)
for (const cmd of ['LIVE', 'REFRESH', 'SELECT', 'STOP', 'TEST', 'IMPORT', 'EXPORT', 'CLASSIFY', 'CHECK', 'LAYERS'])
  assert(script.includes('(defun c:ARQON' + cmd + ' '))
const temp = mkdtempSync(join(tmpdir(), 'arqon-zwcad-'))
try {
  const write = () => {
    for (const [name, data] of Object.entries(inputs)) writeFileSync(join(temp, name), data)
  }
  write()
  const run = (...args) =>
    execFileSync(process.execPath, ['exchange.mjs', ...args], { cwd: temp, stdio: 'pipe' })
  const read = (name) => readFileSync(join(temp, name), 'utf8')
  const json = (name) => JSON.parse(read(name))
  run('plan', 'demo.arq', 'drawing', 'Ground')
  inputs['demo.aqp'] = Buffer.from(read('drawing/plan.aqp'))
  inputs['demo.dxf'] = Buffer.from(read('drawing/plan.dxf'))
  const parts = read('drawing/plan.aqp').trim().split(/\r?\n/)
  assert.deepEqual(parts.slice(0, 4), ['ARQON-PLAN-1', '2', 'A-WALL', '4'])
  assert.equal(parts.length, 22)
  assert.deepEqual(parts.slice(4, 12).map(Number), [0, -100, 6000, -100, 6000, 100, 0, 100])
  execFileSync(process.execPath, ['tools/check-zwcad-mcp.mjs', temp], { stdio: 'inherit' })
  const demo = read('demo.aqs').replaceAll('\r', '')
  run('bridge', 'demo.aqs', 'draft', 'settings.json')
  const result = json('draft/snapshot.json')
  assert.deepEqual(
    result.elements.map((e) => e.externalId),
    ['Demo01:AF', 'Demo01:B0'],
  )
  assert.deepEqual(result.elements[0].max, [6000, 100, 2800])
  assert.match(read('draft/candidate.arq'), /Ground.HAF Demo01:AF/)
  run('plan', 'draft/candidate.arq', 'back', 'Ground')
  assert.deepEqual(importDXF(read('back/plan.dxf')), importDXF(read('drawing/plan.dxf')))
  assert.throws(() => run('review', 'demo.aqs', 'draft'), /EEXIST/)
  const more =
    demo.replace('4\n2\nAF', '4\n5\nAF') +
    'C1\nL\nReview\nLINE\n1\n2\n3\n4\nC2\nL\nIgnore\nARC\n1\n2\n50\n300\n60\nC3\nL\nIgnore\nCIRCLE\n0\n0\n25\n'
  writeFileSync(join(temp, 'more.aqs'), more)
  run('review', 'more.aqs', 'review')
  assert.deepEqual(
    importDXF(read('review/selection.dxf')).entities.map((e) => e.kind),
    ['LWPOLYLINE', 'LWPOLYLINE', 'LINE', 'ARC', 'CIRCLE'],
  )
  assert.throws(() => run('bridge', 'more.aqs', 'reject', 'settings.json'), /Unclassified/)
  for (const [index, bad] of [
    demo.replace('B0', 'AF'),
    demo.replace('6000', '5999'),
    demo.replace('4\n2\nAF', '0\n2\nAF'),
    demo + 'trailing',
    demo.replace('Wall', 'Untrusted'),
    demo.replace('6000', 'NaN'),
    demo.replace('LWPOLYLINE\n1', 'LWPOLYLINE\n0'),
  ].entries()) {
    writeFileSync(join(temp, 'bad.aqs'), bad)
    assert.throws(() => run('bridge', 'bad.aqs', 'invalid' + index, 'settings.json'))
  }
  writeFileSync(join(temp, 'room.aqs'), demo.replace('Wall', 'Room').replace('Wall', 'Ignore'))
  run('bridge', 'room.aqs', 'rooms', 'settings.json')
  assert.equal(json('rooms/snapshot.json').elements[0].kind, 'room')
  assert.throws(() => run('plan', 'demo.arq', 'missing', 'Top'), /Unknown floor/)
} finally {
  rmSync(temp, { recursive: true, force: true })
}
const zip = zipSync(inputs, { mtime: new Date(2020, 0, 1) })
const extracted = unzipSync(zip)
const kit = resolve('dist/zwcad')
mkdirSync(kit, { recursive: true })
for (const [name, data] of Object.entries(inputs)) {
  assert(data.length && data.equals(extracted[name]))
  writeFileSync(join(kit, name), data)
}
mkdirSync(out, { recursive: true })
writeFileSync(join(out, file), zip)
const sha256 = createHash('sha256').update(zip).digest('hex')
writeFileSync(
  join(out, 'zwcad.json'),
  JSON.stringify({ version, file, bytes: zip.length, sha256 }, null, 2) + '\n',
)
console.log(
  'ZWCAD kit, offline plan, selection, Bridge, invalid inputs and LISP structure passed. Desktop validation pending.',
)
