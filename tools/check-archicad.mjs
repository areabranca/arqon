import { copyFileSync, readFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import Ajv from 'ajv'
import {
  normalize,
  wallProfile,
  wallSnapshot,
  toArq,
  readMapping,
  capabilities,
} from '../packages/bridge/dist/index.js'
import { compile } from '../dist/sdk/index.js'
const read = (p) => readFileSync(p, 'utf8'),
  json = (p) => JSON.parse(read(p))
const root = 'packages/bridge/',
  ac = 'extensions/archicad/',
  kit = 'dist/archicad/'
mkdirSync(kit, { recursive: true })
for (const [file, target] of [
  [ac + 'config.json'],
  [ac + 'pilot.mjs'],
  [ac + 'exchange.mjs'],
  [ac + 'mcp.mjs'],
  [ac + 'live.mjs'],
  [ac + 'demo.arq'],
  [ac + 'README.md'],
  ['LICENSE'],
  ['dist/sdk/runtime.js'],
  ['arqon.wasm'],
  [root + 'dist/index.js', 'bridge.js'],
  [root + 'walls.json'],
  [root + 'snapshot.schema.json'],
])
  copyFileSync(file, kit + (target ?? file.split('/').pop()))
assert.equal(json(ac + 'config.json').arqonVersion, json('package.json').version)
const schema = json(root + 'snapshot.schema.json')
const valid = new Ajv().compile(schema)
const sample = json(root + 'walls.json'),
  full = json(root + 'demo.json')
assert.deepEqual(schema.properties.elements.items.properties.kind.enum, capabilities)
assert.ok(valid(full) && valid(sample))
assert.throws(() => wallProfile(full))
assert.equal(valid({ ...sample, version: 2 }), false)
for (const element of [
  { ...full.elements.find((e) => e.kind === 'door'), host: undefined },
  { ...sample.elements[0], host: 'Other' },
])
  assert.equal(valid({ ...sample, elements: [element] }), false)
for (const [application, unit, k] of [
  ['Archicad', 'm', 1000],
  ['Revit', 'ft', 304.8],
  ['Blender', 'm', 1000],
  ['SketchUp', 'in', 25.4],
]) {
  const s = structuredClone(sample)
  s.application = application
  s.unit = unit
  for (const e of s.elements) {
    for (const key of ['min', 'max']) e[key] = e[key].map((x) => x / k)
    e.elevation /= k
    e.floorHeight /= k
  }
  assert.ok(valid(s))
  assert.deepEqual(normalize(s), { ...sample, application })
  const source = toArq(s).source
  assert.deepEqual(wallSnapshot(compile(source).model, 'Ground', source), sample)
}
const m = compile(read(ac + 'demo.arq')).model
for (const changes of [
  { openings: [{}] },
  { assembly: 'Brick' },
  { from: [1, 1] },
  { height: 10 },
  { thickness: 0.101 },
]) {
  const n = structuredClone(m)
  Object.assign(n.floors[0].walls[0], changes)
  assert.throws(() => wallSnapshot(n, 'Ground'))
}
const dir = mkdtempSync(join(tmpdir(), 'archicad-'))
try {
  const run = (...args) =>
    execFileSync(process.execPath, [resolve(kit + 'exchange.mjs'), ...args], {
      cwd: dir,
      stdio: 'pipe',
    })
  run('walls', resolve(kit + 'demo.arq'), 'input.json', 'Ground')
  assert.deepEqual(json(join(dir, 'input.json')), sample)
  run('source', 'input.json', 'demo.arq')
  const source = read(join(dir, 'demo.arq'))
  assert.equal(readMapping(source).size, 2)
  assert.equal(compile(source).model.floors[0].walls.length, 2)
  assert.throws(() => run('source', 'input.json', 'demo.arq'))
  assert.throws(() => run('walls', resolve(kit + 'demo.arq'), 'bad.json', 'WrongFloor'))
} finally {
  rmSync(dir, { recursive: true, force: true })
}
console.log('Bridge schema, units, four adapter fixtures, wall projection and offline CLI passed')
