import Ajv from 'ajv'
import { createHash } from 'node:crypto'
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
  const { alignSnapshot, reviewRevisions, syncPlan } = await import(
    pathToFileURL(join(dir, 'consumer.mjs'))
  )
  const revision = (snapshot, coverage = 'complete', removed = []) => ({
    documentId: 'Project42',
    scopeId: 'Ground',
    coverage,
    snapshot,
    removed,
  })
  const base = revision(p)
  const partial = revision({ ...p, elements: [] }, 'selection')
  const change = revision({ ...p, elements: [{ ...p.elements[7], id: 'Terrace' }] }, 'selection')
  const removal = revision({ ...p, elements: [] }, 'selection', ['308'])
  const report = reviewRevisions(base, partial, change)
  assert.ok(report.partial)
  assert.equal(report.rows.filter((r) => r.status === 'unobserved').length, 7)
  assert.equal(report.rows.at(-1).status, 'incoming')
  assert.equal(report.preview.elements.length, 8)
  assert.equal(reviewRevisions(base, base, removal).preview.elements.length, 7)
  assert.equal(reviewRevisions(base, change, removal).preview, null)
  assert.equal(reviewRevisions(base, base, { ...partial, removed: ['302'] }).preview, null)
  for (const bad of [
    { ...partial, documentId: 'Other' },
    { ...partial, scopeId: 'Upper' },
    { ...partial, coverage: 'complete' },
    { ...partial, removed: ['unknown'] },
    { ...base, removed: ['308'] },
    { ...removal, removed: ['308', '308'] },
    { ...base, frame: { rotation: 45, translationMm: [0, 0, 0] } },
    { ...base, snapshot: edit(1, { mesh: [] }) },
  ]) {
    assert.throws(() => reviewRevisions(base, base, bad))
  }
  assert.throws(() => reviewRevisions(partial, base, base))
  const replaced = revision(edit(1, { externalId: 'NewWall' }), 'complete', ['302'])
  assert.match(reviewRevisions(base, base, replaced).issues[0], /Changed wall identity/)
  const rotated = alignSnapshot(p, { rotation: 90, translationMm: [3000, 0, 500] })
  assert.deepEqual(
    alignSnapshot(rotated, { rotation: 270, translationMm: [0, 3000, -500] }),
    normalize(p),
  )
  assert.ok(compile(toArq(rotated).source).success)
  const sample = JSON.parse(read('packages/bridge/walls.json'))
  const adapters = [
    ['SketchUp', 'in', 25.4],
    ['Revit', 'ft', 304.8],
    ['Archicad', 'm', 1000],
    ['Blender', 'm', 1000],
  ].map(([application, unit, k]) => {
    const snapshot = structuredClone(sample)
    snapshot.application = application
    snapshot.unit = unit
    const identities = {}
    for (const e of snapshot.elements) {
      const ext = application + '-' + e.id
      identities[ext] = e.externalId
      e.externalId = ext
      for (const field of ['min', 'max']) e[field] = e[field].map((x) => x / k)
      e.floorHeight /= k
      e.elevation /= k
    }
    return { ...revision(snapshot), identities }
  })
  for (const a of adapters)
    for (const b of adapters) {
      const comparison = reviewRevisions(a, a, b)
      assert.ok(comparison.rows.every((r) => r.status === 'unchanged'))
      assert.deepEqual(comparison.preview, normalize(sample))
    }
  assert.throws(() =>
    reviewRevisions(adapters[0], adapters[1], { ...adapters[2], identities: undefined }),
  )
  const remapped = structuredClone(adapters[0])
  remapped.identities[Object.keys(remapped.identities)[0]] = 'Changed'
  assert.throws(() => reviewRevisions(adapters[0], remapped, adapters[1]), /Inconsistent identity/)
  const badMap = structuredClone(adapters[0])
  for (const id in badMap.identities) badMap.identities[id] = 'duplicate'
  assert.throws(() => reviewRevisions(adapters[0], badMap, adapters[1]))
  const schema = new Ajv()
    .addSchema(JSON.parse(read(join(root, 'snapshot.schema.json'))), 'snapshot.schema.json')
    .compile(JSON.parse(read(join(root, 'revision.schema.json'))))
  const examples = {
    'base.json': base,
    'local.json': partial,
    'incoming.json': change,
    'demo.json': p,
  }
  for (const [name, value] of Object.entries(examples)) {
    if (name !== 'demo.json') assert.ok(schema(value), JSON.stringify(schema.errors))
    writeFileSync(join(dir, name), JSON.stringify(value, null, 2) + '\n')
  }
  const run = (...args) =>
    execFileSync(process.execPath, [join(root, 'cli.mjs'), ...args], { cwd: dir, encoding: 'utf8' })
  assert.equal(pkg.bin['arqon-bridge'].replace(/^\.\//, ''), 'cli.mjs')
  assert.deepEqual(JSON.parse(run('normalize', 'demo.json')), normalize(p))
  assert.equal(run('source', 'demo.json'), source)
  assert.deepEqual(JSON.parse(run('review', 'base.json', 'local.json', 'incoming.json')), report)
  writeFileSync(join(dir, 'removed.json'), JSON.stringify(removal))
  assert.throws(() => run('review', 'base.json', 'removed.json', 'incoming.json'), { status: 2 })
  assert.ok(compile(toArq(report.preview).source).success)
  const conflictRequest = { base, local: change, incoming: removal }
  const pending = await syncPlan(conflictRequest)
  assert.equal(pending.preview, null)
  const choices = { revision: pending.revision, decisions: [{ externalId: '308', side: 'local' }] }
  const picked = await syncPlan(conflictRequest, choices)
  assert.equal(picked.rows.at(-1).incomingAction, 'create')
  assert.equal(picked.rows[0].incomingAction, 'defer')
  assert.equal(picked.checkpoint, null)
  const discarded = await syncPlan(conflictRequest, {
    ...choices,
    decisions: [{ externalId: '308', side: 'incoming' }],
  })
  assert.equal(discarded.rows.at(-1).localAction, 'remove')
  assert.equal(discarded.preview.elements.length, 7)
  await assert.rejects(syncPlan({ ...conflictRequest, local: base }, choices), /Stale/)
  await assert.rejects(
    syncPlan(conflictRequest, {
      ...choices,
      decisions: [...choices.decisions, ...choices.decisions],
    }),
    /duplicate/,
  )
  await assert.rejects(
    syncPlan(conflictRequest, { ...choices, decisions: [{ externalId: '303', side: 'local' }] }),
    /outside/,
  )
  assert.equal((await syncPlan({ base, local: base, incoming: base })).converged, true)
  writeFileSync(join(dir, 'request.json'), JSON.stringify(conflictRequest))
  writeFileSync(join(dir, 'choices.json'), JSON.stringify(choices))
  assert.deepEqual(JSON.parse(run('sync', 'request.json', 'choices.json')), picked)
  console.log('Installed CLI, revisions, transforms, host checks and 16 adapter pairs passed')
  rmSync('dist/bridge', { recursive: true, force: true })
  mkdirSync('dist/bridge', { recursive: true })
  copyFileSync(join(dir, file), 'dist/bridge/' + file)
  writeFileSync('dist/bridge/demo.arq', source)
  const out = 'dist/bridge/'
  for (const name of Object.keys(examples)) copyFileSync(join(dir, name), out + name)
  copyFileSync('tools/publish-rc.mjs', out + 'publish-rc.mjs')
  copyFileSync('packages/bridge/README.md', out + 'README.md')
  writeFileSync(
    out + 'core.json',
    JSON.stringify({ name: '@areabranca/arqon', version: pkg.version }) + '\n',
  )
  const files = [
    file,
    'README.md',
    'core.json',
    'publish-rc.mjs',
    'demo.arq',
    ...Object.keys(examples),
  ]
  writeFileSync(
    out + 'SHA256SUMS',
    files
      .map(
        (name) =>
          createHash('sha256')
            .update(readFileSync(out + name))
            .digest('hex') +
          '  ' +
          name +
          '\n',
      )
      .join(''),
  )
  console.log('Bridge installed, normalized, compared and compiled all eight element types')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
