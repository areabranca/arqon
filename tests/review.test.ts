import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { reviewChanges, revision, type EditOperation } from '../sdk/index.js'
const studios = readFileSync('examples/components.arq', 'utf8')
const court = readFileSync('examples/courtyard.arq', 'utf8')
const widen: EditOperation = { kind: 'room', target: 'Ground.East', changes: { width: 6 } }
const rev = await revision(studios)
async function run(source: string, ...operations: EditOperation[]) {
  return reviewChanges(source, { revision: await revision(source), operations })
}
test('candidate includes indirect window changes and takeoff without touching West', async () => {
  const r = await run(studios, widen)
  assert.ok(r.success)
  assert.equal(r.source, studios.replace('width 5 m', 'width 6 m'))
  assert.equal(r.quantities[0]?.delta, 3.5)
  assert.equal(r.quantities[3]?.delta, 354)
  assert.ok(!r.changed.some((e) => e.target.includes('West')))
  assert.equal(
    Reflect.get(r.changed.find((e) => e.target === 'Ground.East_View')!.after!, 'width'),
    4.8,
  )
})
test('content revision tolerates line endings but rejects stale edits', async () => {
  assert.equal(rev, await revision(studios.replaceAll('\n', '\r\n')))
  await assert.rejects(
    reviewChanges(studios + ' ', { revision: rev, operations: [widen] }),
    /Stale/,
  )
})
test('invalid candidates return diagnostics only', async () => {
  const r = await run(studios, { kind: 'room', target: 'Ground.East', changes: { x: 1 } })
  assert.ok(!r.success)
  assert.equal(r.diagnostics[0]?.code, 'A008')
  assert.ok(!('source' in r))
})
test('move a partition atomically with a fixed exterior footprint', async () => {
  const source =
    'building B { floor F { height 3 m room A { at (0 m,0 m) size (4 m,4 m) } room B { at (4 m,0 m) size (4 m,4 m) } } }'
  const a: EditOperation = { target: 'F.A', kind: 'room', changes: { width: 4.5 } }
  assert.equal((await run(source, a)).success, false)
  const r = await run(source, a, { target: 'F.B', kind: 'room', changes: { x: 4.5, width: 3.5 } })
  assert.ok(r.success)
  assert.equal(r.quantities[0]?.delta, 0)
  assert.deepEqual(
    r.model.floors[0]?.rooms.map((s) => s.area),
    [18, 14],
  )
  assert.equal(r.edits.length, 3)
})
test('explicit opening edits preserve comments and mm units', async () => {
  const s = court.replace('width 900 mm', '// width 450 mm\n      width 900 mm')
  const r = await run(s, { target: 'Ground.D3', kind: 'opening', changes: { width: 1, height: 2 } })
  assert.ok(r.success)
  assert.equal(r.source, s.replace('width 900 mm height 2.1 m', 'width 1000 mm height 2 m'))
})
test('reject expressions, generated openings and attempts to bypass operations', async () => {
  const op: EditOperation = { target: 'Ground.D3', kind: 'opening', changes: { width: 1 } }
  await assert.rejects(run(court.replace('width 900 mm', 'width 900 mm + 1 mm'), op), /literal/)
  await assert.rejects(run(studios, { ...op, target: 'Ground.East_View' }), /explicit floor/)
  await assert.rejects(run(studios, widen, widen), /repeated/)
  await assert.rejects(run(studios, { ...widen, changes: { width: 1.1112 } }), /precision/)
  await assert.rejects(
    reviewChanges(
      studios,
      JSON.parse(JSON.stringify({ revision: rev, operations: [widen], source: 'replace' })),
    ),
    /Unexpected/,
  )
  await assert.rejects(run(studios, { ...widen, target: 'East' }), /Unknown/)
})
test('stdio MCP lists only read and propose, uses exact revision and never writes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arqon-review-'))
  try {
    const file = join(dir, 'model.arq')
    writeFileSync(file, studios)
    const messages = [
      { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
      { method: 'notifications/initialized' },
      { id: 2, method: 'tools/list' },
      { id: 3, method: 'tools/call', params: { name: 'read_project' } },
      {
        id: 4,
        method: 'tools/call',
        params: { name: 'propose_changes', arguments: { revision: rev, operations: [widen] } },
      },
      { id: 5, method: 'tools/call', params: { name: 'approve' } },
      {
        id: 6,
        method: 'tools/call',
        params: { name: 'read_project', arguments: { path: 'other.arq' } },
      },
    ]
    const input = messages.map((m) => JSON.stringify({ ...m, jsonrpc: '2.0' })).join('\n') + '\n'
    const results = execFileSync(process.execPath, ['dist/sdk/mcp.js', file], {
      input,
      encoding: 'utf8',
    })
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l).result)
    assert.equal(results.length, 6)
    assert.equal(results[1].tools.length, 2)
    assert.equal(JSON.parse(results[2].content[0].text).revision, rev)
    assert.deepEqual(JSON.parse(results[3].content[0].text).request.operations, [widen])
    assert.equal(results[4].isError, true)
    assert.equal(results[5].isError, true)
    assert.equal(readFileSync(file, 'utf8'), studios)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
import { localOperations } from '../sdk/review.js'
import { compile } from '../sdk/index.js'
test('Courtyard sample transfers 2 m² with a linked kitchen and preserves its far edge', async () => {
  const ops = localOperations(court, 'Transfer 2 m² from Ground.Kitchen to Ground.Living', compile)
  const r = await run(court, ...ops)
  assert.ok(r.success)
  assert.equal(r.quantities[0]?.delta, 0)
  const [a, b] = r.model.floors[0]!.rooms
  assert.equal(a?.area, 32)
  assert.equal(b?.area, 18)
  assert.equal(b!.x + b!.width, 10)
  assert.throws(() =>
    localOperations(court, 'Transfer 2 m² from Ground.Bath to Ground.Living', compile),
  )
})
