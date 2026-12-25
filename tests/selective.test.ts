import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Ajv } from 'ajv'
import {
  compile,
  proposeIFC,
  compareAuthored,
  authoredIds,
  exportIFC,
  reviewChanges,
  revision,
  type IFCWallCandidate,
} from '../sdk/index.js'
const read = (path: string) => readFileSync(path, 'utf8')
const source = read('examples/schependomlaan.arq')
const catalog: IFCWallCandidate[] = JSON.parse(read('exchange/authoring.json'))
const first = catalog[0]!,
  door = catalog.find((w) => w.guid === '1FGAmKk99819cnKcUMT2gL')!
const initial = proposeIFC(source, first, compile)
test('every candidate maps to the displayed reference and compiles separately', () => {
  const groups: { ids: string[]; ends: number[]; indices: number[]; kind: string }[] = JSON.parse(
    gunzipSync(Buffer.from(read('studio/schependomlaan.b64'), 'base64')).toString(),
  ).groups
  const kinds = new Map<string, string>()
  for (const g of groups) {
    assert.equal(g.ends.length, g.ids.length)
    assert.equal(g.ends.at(-1), g.indices.length)
    g.ids.forEach((id) => kinds.set(id, g.kind.toLowerCase()))
  }
  assert.equal(kinds.size, 2024)
  const ids = new Set<string>()
  for (const wall of catalog) {
    for (const entity of [wall, ...wall.cuts]) {
      assert.equal(kinds.get(entity.guid), 'kind' in entity ? entity.kind : 'wall')
      assert.ok(!ids.has(entity.guid))
      ids.add(entity.guid)
    }
    const p = proposeIFC(source, wall, compile)
    assert.ok(Math.abs(p.volumeM3 - wall.volume) < 1e-6)
  }
  assert.equal(ids.size, 541)
})
test('paired selection preserves GlobalIds through edits and repeated export', async () => {
  const p = proposeIFC(initial.next, door, compile)
  const ids = authoredIds(p.model)
  assert.equal(ids.size, 4)
  assert.ok(
    new Ajv({ strict: true }).compile(JSON.parse(read('schema/model.schema.json')))(p.model),
  )
  const wall = p.model.floors[0]!.walls[0]!
  assert.equal(wall.baseOffset, -0.09)
  assert.equal(wall.height, 2.71)
  const o = wall.openings[0]!
  const review = await reviewChanges(p.next, {
    revision: await revision(p.next),
    operations: [{ kind: 'opening', target: 'L0.' + o.id, changes: { width: 1.286, sill: 0.86 } }],
  })
  assert.ok(review.success)
  const report = compareAuthored(review.model, catalog)
  assert.equal(report.rows[0]!.deltaM3, -0.03959)
  assert.equal(report.rows[0]!.openings[0]!.deltaM2, 0.185)
  assert.equal(review.quantities.find((q) => q.label === 'IFC wall volume (m³)')!.delta, -0.03959)
  for (const model of [p.model, review.model]) {
    const step = await exportIFC(model)
    for (const id of ids) assert.equal(step.split("'" + id + "'").length, 2)
    assert.equal(step.match(/=IFCWALL\(/g)?.length, 2)
    assert.equal(step.match(/=IFCRELFILLSELEMENT\(/g)?.length, 2)
  }
})
test('duplicate, malformed, mismatched and unsafe references are rejected', async () => {
  assert.throws(() => proposeIFC(initial.next, first, compile), /already authored/)
  assert.throws(() => proposeIFC(source, { ...first, volume: 0 }, compile), /quantities/)
  assert.throws(() => proposeIFC(source, { ...first, guid: 'invalid' }, compile), /GlobalId/)
  assert.equal(
    compile(initial.next.replace(first.guid + '"', '4' + first.guid.slice(1) + '"')).diagnostics[0]
      ?.code,
    'I001',
  )
  assert.equal(
    compile(initial.next.replace(first.cuts[0]!.guid + '"', first.guid + '"')).diagnostics[0]?.code,
    'I002',
  )
  const model = structuredClone(initial.model)
  model.floors[0]!.walls[0]!.openings[0]!.ifcId = first.guid
  await assert.rejects(exportIFC(model), /Duplicate IFC GlobalId/)
})
test('base offsets cannot pierce the preceding storey or exceed the ceiling', () => {
  const upper = catalog.find((w) => w.level === 1 && w.base === -90)!
  const p = proposeIFC(source, upper, compile)
  assert.equal(compile(p.next.replace('base -90 mm', 'base -400 mm')).diagnostics[0]?.code, 'B011')
  assert.equal(compile(p.next.replace('base -90 mm', 'base 3000 mm')).diagnostics[0]?.code, 'W009')
})
