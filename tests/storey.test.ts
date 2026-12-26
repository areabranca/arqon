import test from 'node:test'
import assert from 'node:assert/strict'
import {
  compile,
  referenceDraft,
  reconcileStorey,
  exportIFC,
  type IFCWallCandidate,
} from '../sdk/index.js'

const levels = [
  { id: 'lower', name: 'Lower', elevationMm: 0 },
  { id: 'main', name: 'Main', elevationMm: 3000 },
]
const source = referenceDraft(levels)
const id = (n: number) => String(n).padStart(22, '0')
function wall(n: number, base = 0, height = 1000, y = 0): IFCWallCandidate {
  return {
    guid: id(n),
    level: 1,
    floorName: 'L1',
    elevationMm: 3000,
    start: [0, y],
    end: [3000, y],
    base,
    height,
    thickness: 200,
    volume: (3 * 0.2 * height) / 1000,
    cuts: [],
  }
}
function run(
  catalog: IFCWallCandidate[],
  s = source,
  allowClearance = false,
  exclude: string[] = [],
) {
  return reconcileStorey(
    s,
    { floor: 'L1', catalog, wallIds: catalog.map((w) => w.guid), allowClearance, exclude },
    compile,
  )
}
test('stacked walls touch, while one millimetre of common height creates an overlap', () => {
  const a = wall(1),
    b = wall(2, 1000)
  const r = run([a, b])
  assert.equal(r.report.proposed, 2)
  assert.equal(r.report.authoredM3, 1.2)
  assert.equal(run([a, b], r.next).report.matched, 2)
  const conflict = run([a, wall(2, 999)])
  assert.equal(conflict.report.proposed, 1)
  assert.deepEqual(conflict.report.rows[1]?.neighbours, [id(1)])
  assert.match(conflict.report.rows[1]!.reason!, /overlap/)
})
test('crossing axes at different heights do not join or trim physical walls', () => {
  const b = { ...wall(2, 1000), start: [1500, -1500], end: [1500, 1500] }
  assert.equal(run([wall(1), b]).report.proposed, 2)
  assert.equal(run([wall(1), { ...b, base: 999 }]).report.proposed, 1)
})
test('order is stable and explicit exclusion changes which wall is kept', () => {
  const a = wall(1),
    b = wall(2, 0, 1200)
  const r = run([a, b])
  assert.equal(r.next, run([b, a]).next)
  assert.equal(r.report.rows[0]?.guid, b.guid)
  assert.equal(r.report.rows[1]?.status, 'blocked')
  const alt = run([a, b], source, false, [b.guid])
  assert.equal(alt.report.rows[0]?.status, 'excluded')
  assert.equal(alt.report.rows[1]?.status, 'proposed')
  assert.equal(alt.report.authoredM3, 0.6)
})
test('reconcile multiple offsets only with opt-in and protect previously authored geometry', () => {
  const a = wall(1, -90),
    b = wall(2, -240, 1000, 2000)
  assert.equal(run([a, b]).next, source)
  const r = run([a, b], source, true)
  assert.deepEqual(r.report.clearance, { floor: 'L0', fromMm: 3000, toMm: 2760 })
  assert.equal(r.report.proposed, 2)
  const protectedFloor = source.replace(
    'reference',
    'reference\n wall Existing { from (0 mm,0 mm) to (2000 mm,0 mm) height 2990 mm thickness 100 mm }',
  )
  const blocked = run([a, b], protectedFloor, true)
  assert.equal(blocked.next, protectedFloor)
  assert.equal(blocked.report.clearance, null)
  assert.match(blocked.report.rows[0]!.reason!, /clearance/)
})
test('unsupported references and shifted local walls stay outside reconciled quantities', () => {
  const a = wall(1)
  const shifted = run([wall(1, 0, 1000, 1000)]).next
  const r = reconcileStorey(
    shifted,
    { floor: 'L1', wallIds: [id(1), id(2)], catalog: [a] },
    compile,
  )
  assert.equal(r.next, shifted)
  assert.deepEqual(
    r.report.rows.map((row) => row.status),
    ['unsupported', 'diverged'],
  )
  assert.equal(r.report.unresolved, 2)
  assert.equal(r.report.referenceM3, 0)
})
test('invalid inventories, reused fills, wrong levels and stale exclusions fail closed', () => {
  const a = wall(1)
  assert.throws(() => run([a, a]))
  assert.throws(() => run([{ ...a, elevationMm: 0 }]))
  assert.throws(() => run([a], source, false, [id(5)]))
  const cut = {
    guid: id(3),
    kind: 'window',
    offset: 500,
    width: 900,
    height: 500,
    sill: 300,
    drift: 0,
  }
  assert.throws(() =>
    run([
      { ...a, cuts: [cut] },
      { ...wall(2), cuts: [cut] },
    ]),
  )
})
test('a complete 24-host storey exceeds the manual batch limit and preserves its fills', async () => {
  const walls = Array.from({ length: 24 }, (_, n) => wall(n + 1, 0, 2400, n * 500))
  const a = walls[0]!
  a.cuts = [
    { guid: id(100), kind: 'window', offset: 500, width: 900, height: 500, sill: 300, drift: 0 },
  ]
  a.volume -= 0.09
  const r = run(walls)
  assert.equal(r.report.proposed, 24)
  assert.equal(r.report.unresolved, 0)
  assert.equal(r.report.deltaM3, 0)
  const compiled = compile(r.next)
  assert.ok(compiled.success)
  const step = await exportIFC(compiled.model)
  assert.equal(step.match(/=IFCWALL\(/g)?.length, 24)
  assert.ok(step.includes(id(100)))
})

import { reconcileAdjacent, wallContinuity, type StoreyRequest } from '../sdk/index.js'
function pair() {
  const a = { ...wall(40, 0, 3000), level: 0, floorName: 'L0', elevationMm: 0 }
  const b = { ...wall(41, -100, 3000), end: [4000, 0], volume: 2.4 }
  const lower: StoreyRequest = {
    floor: 'L0',
    wallIds: [a.guid],
    catalog: [a],
    allowClearance: true,
  }
  const upper: StoreyRequest = {
    floor: 'L1',
    wallIds: [b.guid, id(42)],
    catalog: [b],
    allowClearance: true,
    unsupportedReasons: { [id(42)]: 'Unsupported cut' },
  }
  return { lower, upper }
}
test('pair evaluates competing heights in both orders and preserves authored geometry', () => {
  const p = pair()
  const best = reconcileAdjacent(source, p, compile)
  assert.equal(best.report.order, 'upper')
  assert.deepEqual(
    best.report.alternatives.map((a) => a.referenceM3),
    [1.8, 2.4],
  )
  assert.equal(best.report.clearances[0]?.toMm, 2900)
  assert.equal(best.report.deltaM3, 0)
  assert.equal(best.report.rows.find((r) => r.guid === id(42))?.reason, 'Unsupported cut')
  assert.equal(best.report.unresolved, 2)
  const other = reconcileAdjacent(source, { ...p, priority: 'lower' }, compile)
  assert.equal(other.report.authoredM3, 1.8)
  const again = reconcileAdjacent(other.next, p, compile)
  assert.equal(again.next, other.next)
  assert.equal(again.report.matched, 1)
  assert.equal(again.report.clearances.length, 0)
})
test('paired proposals enforce opt-in, unique identities, adjacency and exclusions', () => {
  const p = pair()
  p.upper.allowClearance = false
  assert.equal(reconcileAdjacent(source, p, compile).report.authoredM3, 1.8)
  p.lower.exclude = [id(40)]
  assert.equal(reconcileAdjacent(source, p, compile).next, source)
  assert.throws(
    () => reconcileAdjacent(source, { lower: p.upper, upper: p.lower }, compile),
    /consecutive/,
  )
  p.lower.wallIds.push(id(42))
  assert.throws(() => reconcileAdjacent(source, p, compile), /identity/)
})
test('wall alignment merges split runs, including reversed endpoints and gaps', () => {
  const result = compile(
    source
      .replace(
        'reference',
        'reference\nwall A { from (0 m,0 m) to (2 m,0 m) height 2800 mm thickness 100 mm }\nwall B { from (3 m,0 m) to (5 m,0 m) height 3 m thickness 100 mm }',
      )
      .replace(
        '3000 mm height 3000 mm construction explicit reference',
        '3000 mm height 3000 mm construction explicit reference\nwall C { from (5 m,0 m) to (0 m,0 m) height 3 m thickness 100 mm }',
      ),
  )
  assert.ok(result.success)
  const w = wallContinuity(result.model)[0]!.walls[0]!
  assert.equal(w.unmatchedMm, 1000)
  assert.deepEqual(
    w.intervals.map((i) => i.gapMm),
    [0, 200],
  )
})
