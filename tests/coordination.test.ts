import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import {
  compile,
  project,
  findClashes,
  suggestElevation,
  reviewChanges,
  revision,
  exportIFC,
} from '../sdk/index.js'
import { idsFromModel } from '../sdk/arq.js'
import { localOperations } from '../sdk/review.js'
const source = readFileSync('examples/coordination.arq', 'utf8')
function model(s = source) {
  const r = compile(s)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return r.model
}
const service = 'Ground.Supply'
const op = (elevation: number) => ({
  kind: 'service' as const,
  target: service,
  changes: { elevation },
})
async function preview(s: string, z: number) {
  return reviewChanges(s, { revision: await revision(s), operations: [op(z)] })
}
test('coordination elements are addressable through SDK and Vite', () => {
  const p = project(source)
  assert.equal(p.query('column').length, 2)
  assert.equal(p.query('pipe')[0]!.height, 0.14)
  assert.equal(idsFromModel(model()).members.length, 6)
  assert.equal(model(readFileSync('examples/components.arq', 'utf8')).floors[0]?.members, undefined)
})
test('invalid dimensions, duplicate ids, axes and ceiling violations fail compilation', () => {
  for (const [from, to, code] of [
    ['duct Supply', 'duct B1', 'C001'],
    ['along x', 'along z', 'C002'],
    ['diameter 140', 'diameter 0', 'C003'],
    ['3100 mm', '3700 mm', 'C004'],
  ] as const) {
    const r = compile(source.replace(from, to))
    assert.ok(!r.success)
    assert.equal(r.diagnostics[0]?.code, code)
  }
})
test('the workshop has one structural clash, face contact is excluded', () => {
  const [c, ...rest] = findClashes(model())
  assert.equal(rest.length, 0)
  assert.equal(c!.assignedTo, 'HVAC')
  assert.equal(c!.id, 'Ground.B1/Ground.Supply')
  assert.deepEqual(c!.overlap, [0.4, 0.6, 0.3])
  assert.deepEqual(c!.center, [5, 3.3, 3.35])
  assert.equal(findClashes(model(source.replace('3100 mm', '2800 mm'))).length, 0)
})
test('a round pipe near a corner can clear a beam even if envelopes overlap', () => {
  const s = source
    .replace('3100 mm', '2700 mm')
    .replace('4.8 m) along', '6.58 m) along')
    .replace('elevation 2.7 m', 'elevation 3.08 m')
  // At this height the pipe hits the supporting column but misses the beam's corner.
  assert.deepEqual(
    findClashes(model(s)).map((c) => c.structure),
    ['Ground.C2'],
  )
  const higher = findClashes(model(s.replace('3.08 m', '3.11 m')))
  assert.deepEqual(
    higher.map((c) => c.structure),
    ['Ground.C2', 'Ground.B1'],
  )
  assert.ok(higher.every((c) => c.assignedTo === 'Plumbing'))
})
test('the nearest alternate elevation preserves units and resolves the issue in one edit', async () => {
  const operations = localOperations(source, 'Resolve Ground.Supply', compile)
  assert.deepEqual(operations, [op(2.7)])
  const r = await reviewChanges(source, { revision: await revision(source), operations })
  assert.ok(r.success)
  assert.equal(r.edits.length, 1)
  assert.equal(r.source, source.replace('3100 mm', '2700 mm'))
  assert.equal(findClashes(r.model).length, 0)
  assert.equal(r.quantities.at(-1)?.delta, -1)
  await assert.rejects(
    reviewChanges(r.source, { revision: await revision(source), operations }),
    /Stale/,
  )
})
test('blocked routes, conflicting services, linked values and out of bounds moves are rejected', async () => {
  const blocked = source.replace('3 m) size (9 m', '0.4 m) size (9 m')
  assert.equal(suggestElevation(model(blocked), service), null)
  await assert.rejects(preview(source, 3.3), /intersects/)
  await assert.rejects(preview(source.replace('4.8 m) along', '3.1 m) along'), 2.7), /envelope/)
  await assert.rejects(preview(source.replace('3100 mm', '3 m + 100 mm'), 2.7), /literal/)
  const failed = await preview(source, 3.8)
  assert.equal(failed.success, false)
})
test('IFC preserves the identity of the resolved duct and exports native member classes', async () => {
  const data = await exportIFC(model())
  for (const type of ['BEAM', 'COLUMN', 'SLAB', 'DUCTSEGMENT', 'PIPESEGMENT', 'CIRCLEPROFILEDEF'])
    assert.ok(data.includes('=IFC' + type + '('))
  const guid = (s: string) => s.match(/=IFCDUCTSEGMENT\('([^']+)'/)?.[1]
  assert.ok(guid(data))
  assert.equal(guid(data), guid(await exportIFC(model(source.replace('3100 mm', '2700 mm')))))
})
test('MCP returns clash and proposes a revision-bound move without writing', async () => {
  const request = { revision: await revision(source), operations: [op(2.7)] }
  const input =
    ['read_project', 'propose_changes']
      .map((name, id) =>
        JSON.stringify({
          jsonrpc: '2.0',
          id,
          method: 'tools/call',
          params: { name, arguments: id ? request : {} },
        }),
      )
      .join('\n') + '\n'
  const [read, preview] = execFileSync(
    process.execPath,
    ['dist/sdk/mcp.js', 'examples/coordination.arq'],
    { input, encoding: 'utf8' },
  )
    .trim()
    .split('\n')
    .map((l) => JSON.parse(JSON.parse(l).result.content[0].text))
  assert.equal(read.clashes[0].suggestedElevation, 2.7)
  assert.deepEqual(preview.request, request)
  assert.equal(readFileSync('examples/coordination.arq', 'utf8'), source)
})
