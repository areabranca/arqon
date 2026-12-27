import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { packRelease } from './pack-release.mjs'
import { compile } from '../dist/sdk/index.js'
const dir = mkdtempSync(join(tmpdir(), 'bridge-'))
const read = (p) => readFileSync(p, 'utf8')
try {
  const file = packRelease(dir, 'packages/bridge')
  execFileSync('npm', ['install', '--offline', '--ignore-scripts', './' + file], { cwd: dir })
  const root = join(dir, 'node_modules/@areabranca/arqon-bridge')
  const pkg = JSON.parse(read(join(root, 'package.json')))
  assert.equal(pkg.version, JSON.parse(read('package.json')).version)
  assert.equal(pkg.readme, read('packages/bridge/README.md'))
  writeFileSync(join(dir, 'consumer.mjs'), "export * from '@areabranca/arqon-bridge'")
  const { normalize, toArq, millimetres, compareRevisions, readMapping } = await import(
    pathToFileURL(join(dir, 'consumer.mjs'))
  )
  const p = JSON.parse(read('packages/bridge/demo.json'))
  const { source, mapping } = toArq(p)
  const result = compile(source)
  assert.ok(result.success, JSON.stringify(result.diagnostics))
  const floor = result.model.floors[0]
  assert.equal(floor.walls[0].openings.length, 2)
  assert.equal(floor.rooms[0].area, 22.8)
  assert.equal(floor.members.length, 3)
  assert.equal(mapping.length, 8)
  assert.equal(readMapping(source).get('Ground.@slab').key, 'Ground.Base')
  assert.equal(readMapping(source).get('Ground.Entry').externalId, '304')
  assert.equal(millimetres(10, 'in'), 254)
  assert.equal(millimetres(-1.25, 'm'), -1250)
  assert.deepEqual(normalize(p), normalize({ ...p, elements: p.elements.toReversed() }))
  const edit = (index, values) => {
    const copy = structuredClone(p)
    Object.assign(copy.elements[index], values)
    return copy
  }
  for (const invalid of [
    edit(0, { id: 'South' }),
    edit(0, { externalId: '302' }),
    edit(1, { id: 'W }' }),
    edit(1, { floorHeight: 2500 }),
    edit(2, { host: 'Missing' }),
    edit(2, { max: [7000, 130, 2200] }),
    edit(1, { min: [NaN, 0, 0] }),
    edit(1, { max: [6000, 201, 2800] }),
    { ...p, unit: 'yards' },
  ])
    assert.throws(() => toArq(invalid))
  const local = edit(0, { id: 'Footing' }),
    remote = edit(0, { id: 'Plate' })
  const deleted = { ...p, elements: p.elements.slice(1) }
  for (const [l, r, status] of [
    [local, remote, 'conflict'],
    [local, deleted, 'conflict'],
    [p, p, 'unchanged'],
    [p, remote, 'incoming'],
    [local, local, 'agreed'],
    [deleted, p, 'local'],
  ])
    assert.equal(compareRevisions(p, l, r)[0].status, status)
  mkdirSync('dist/bridge', { recursive: true })
  copyFileSync(join(dir, file), 'dist/bridge/' + file)
  writeFileSync('dist/bridge/demo.arq', source)
  console.log('Bridge installed, normalized, compared and compiled all eight element types')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
