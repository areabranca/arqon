import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readIFC } from '../studio/ifc-reader.ts'
import {
  compile,
  exportIFC,
  referenceDraft,
  attachReference,
  readReference,
  mapCandidates,
  mapReference,
  proposeIFC,
  compareReferences,
  authoredIds,
} from '../dist/sdk/index.js'

const bytes = (s) => new TextEncoder().encode(s)
const source = readFileSync('examples/hosts.arq', 'utf8')
const step = await exportIFC(compile(source).model)
const ref = await readIFC(bytes(step))
test('IFC4 host relationships, millimetre placement, selective round trip', async () => {
  assert.deepEqual(
    ref.levels.map((l) => l.elevationMm),
    [-90],
  )
  assert.equal(ref.products.length, 4)
  assert.equal(ref.catalog.length, 2)
  assert.deepEqual(ref.catalog.flatMap((w) => w.cuts.map((c) => c.kind)).sort(), ['door', 'window'])
  const draft = referenceDraft(ref.levels).replace('L0', 'Main')
  const { model } = compile(draft)
  assert.equal(model.floors[0].rooms.length, 0)
  const wall = mapCandidates(model, ref.levels, ['Main'], ref.catalog)[0]
  const p = proposeIFC(draft, wall, compile)
  assert.throws(() => proposeIFC(p.next, wall, compile))
  const round = await readIFC(bytes(await exportIFC(p.model)))
  assert.deepEqual(new Set(round.products.map((p) => p.id)), authoredIds(p.model))
  assert.equal(round.products.length, 2)
  assert.equal(round.catalog[0].volume, wall.volume)
})
test('links preserve source, require unique matching storeys and support refresh', () => {
  const levels = [...ref.levels, { name: 'Upper', id: 'u', elevationMm: 3240 }]
  const draft = referenceDraft(levels),
    model = compile(draft).model
  assert.equal(model.floors[0].height, 3.33)
  const mapping = ['L0', 'L1'],
    link = { digest: ref.digest, mapping }
  assert.deepEqual(mapReference(model, levels, mapping), [0, 1])
  assert.throws(() => mapReference(model, levels, ['L1', 'L0']))
  assert.throws(() => mapReference(model, levels, ['L0', 'L0']))
  assert.throws(() => referenceDraft([...levels, levels[1]]))
  const linked = attachReference(draft, link)
  assert.deepEqual(readReference(linked), link)
  assert.throws(() => readReference(linked + linked))
  assert.throws(() => attachReference(draft, { ...link, digest: 'wrong' }))
  const next = attachReference(linked, { ...link, digest: 'a'.repeat(64) })
  assert.ok(next.startsWith(draft))
  assert.equal(readReference(next).digest, 'a'.repeat(64))
})
test('compare by GlobalId and surface authored conflicts', async () => {
  const edited = await readIFC(
    bytes(await exportIFC(compile(source.replace('1186 mm', '1120 mm')).model)),
  )
  const diff = compareReferences(ref, edited, new Set(ref.products.map((p) => p.id)))
  assert.equal(diff.changed.length, 2)
  assert.equal(diff.unchanged, 2)
  assert.deepEqual(diff.conflicts, diff.changed)
  const [p, ...rest] = ref.products
  const replacement = { ...ref, products: [...rest, { ...p, id: 'new' }] }
  const d = compareReferences(ref, replacement, new Set([p.id]))
  assert.deepEqual(d.added, ['new'])
  assert.deepEqual(d.removed, [p.id])
  assert.deepEqual(d.conflicts, [p.id])
  assert.throws(() => compareReferences(ref, { ...ref, products: [...rest, ...rest] }))
})
test('reject incomplete files and unsupported units', async () => {
  await assert.rejects(readIFC(bytes(step.slice(0, -50))), /complete IFC/)
  await assert.rejects(readIFC(bytes(step.replace('.METRE.', '.SECOND.'))), /metric IFC/)
})
