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

import { reconcileBuilding, verticalContinuity, buildingIssues } from '../sdk/index.js'
const whole = referenceDraft([...levels, { id: 'roof', name: 'Roof', elevationMm: 6000 }])
const allFloors: StoreyRequest[] = [0, 1, 2].map((i) => ({
  floor: 'L' + i,
  wallIds: i === 1 ? [] : [id(i)],
  catalog: i === 1 ? [] : [{ ...wall(i), floorName: 'L' + i, level: i, elevationMm: i * 3000 }],
}))
test('building checks every floor once, retains empty levels and accepts its own proposal', () => {
  const first = reconcileBuilding(whole, { floors: allFloors }, compile)
  assert.equal(first.report.interfaces.length, 2)
  assert.equal(first.report.coveragePercent, 100)
  assert.deepEqual(
    first.report.reports.map((r) => r.proposed),
    [1, 0, 1],
  )
  const repeat = reconcileBuilding(first.next, { floors: allFloors, priority: 'upper' }, compile)
  assert.equal(repeat.next, first.next)
  assert.equal(repeat.report.matched, 2)
  assert.equal(repeat.report.order, 'upper')
})
test('building rejects missing levels, unordered inventories and reused nonadjacent identities', () => {
  for (const floors of [
    allFloors.slice(1),
    [...allFloors].reverse(),
    allFloors.map((r, i) => (i === 2 ? { ...r, wallIds: [id(0)] } : r)),
  ])
    assert.throws(() => reconcileBuilding(whole, { floors }, compile))
})
test('building issues separate uncovered IFC and local alignment', () => {
  const result = reconcileBuilding(
    whole,
    { floors: allFloors.map((r, i) => (i ? r : { ...r, exclude: [id(0)] })) },
    compile,
  )
  assert.equal(result.report.coveragePercent, 50)
  const r = compile(result.next)
  assert.ok(r.success)
  const issues = buildingIssues(r.model, result.report.rows)
  assert.ok(issues.some((i) => i.title.includes(id(0))))
  assert.ok(issues.some((i) => i.title.includes('Wall alignment')))
})
test('stacked columns, service risers, voids and stairs use geometry and system identity', () => {
  const r = compile(source)
  assert.ok(r.success)
  for (const [i, f] of r.model.floors.entries()) {
    const m = {
      id: 'C',
      x: 0,
      y: 0,
      width: 0.2,
      depth: 0.2,
      height: 3,
      elevation: 0,
      alongX: false,
    }
    f.members = [
      { ...m, kind: 'column' },
      { ...m, id: 'P', x: 1, kind: 'pipe', vertical: true, systems: [i ? 'electric' : 'ethernet'] },
    ]
    f.stair = { id: 'S', room: 'R', rise: 2.99, steps: 16, x: 1, y: 2, width: 1, depth: 2 }
    const ring: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]
    f.construction!.voids = [i ? ring.reverse() : ring]
  }
  const rows = verticalContinuity(r.model)
  assert.equal(rows.filter((x) => x.status === 'continuous').length, 2)
  assert.deepEqual(
    rows.filter((x) => x.kind === 'pipe').map((x) => x.status),
    ['end', 'start'],
  )
  assert.equal(rows.find((x) => x.kind === 'stair')?.gapMm, 10)
})
import { resolveIFC } from '../sdk/index.js'
test('compact generated labels handle matching suffixes and keep revisions editable', () => {
  const a = wall(1),
    b = { ...wall(2, 0, 1000, 2000), guid: '1' + a.guid.slice(1) }
  const r = reconcileBuilding(
    source,
    {
      floors: [
        { floor: 'L0', wallIds: [], catalog: [] },
        { floor: 'L1', wallIds: [a.guid, b.guid], catalog: [a, b] },
      ],
    },
    compile,
  )
  assert.equal(r.report.proposed, 2)
  const updated = resolveIFC(r.next, { ...a, height: 1500, volume: 0.9 }, compile)
  assert.ok(updated.next.includes('1500 mm'))
  assert.ok(updated.next.includes(b.guid))
})

test('interleaved IFC floors keep heights and enforce footprint separation in both orders', () => {
  for (const priority of ['lower', 'upper'] as const)
    for (const y of [0, 199, 200, 500]) {
      const { lower, upper } = pair()
      upper.interleaved = true
      upper.catalog = [wall(41, -100, 3000, y)]
      const r = reconcileBuilding(source, { floors: [lower, upper], priority }, compile)
      assert.equal(r.report.proposed, y >= 200 ? 2 : 1)
      assert.deepEqual(r.report.clearances, [])
      if (y >= 200) {
        assert.match(r.next, /reference interleaved/)
        assert.equal(compile(r.next.replace(' interleaved', '')).success, false)
        const again = reconcileBuilding(r.next, { floors: [lower, upper] }, compile)
        assert.equal(again.report.matched, 2)
        assert.equal(again.next, r.next)
      }
    }
})
test('new byte budget supports expanded projects and still rejects oversize sources', () => {
  const s = source + ' '.repeat(262144 - new TextEncoder().encode(source).length)
  assert.ok(compile(s).success)
  assert.throws(() => compile(s + ' '), RangeError)
})

import { readFileSync } from 'node:fs'
import { formMesh, formSchedule, proposeProfiles, attachReference } from '../sdk/index.js'

const pavilion = readFileSync('examples/advanced.arq', 'utf8')
test('advanced profiles produce closed oriented meshes and net quantities', async () => {
  const r = compile(pavilion)
  assert.ok(r.success)
  const rows = formSchedule(r.model)
  assert.equal(rows.length, 6)
  assert.deepEqual(rows[0], {
    key: 'Gallery.Entrance',
    role: 'wall',
    volumeM3: 5.274,
    openings: 1,
    recesses: 1,
  })
  for (const g of r.model.floors[0]!.forms!) {
    const { vertices, faces } = formMesh(g)
    const edges = new Map<string, number>()
    let volume = 0
    for (const tri of faces) {
      const a = vertices[tri[0]]!,
        b = vertices[tri[1]]!,
        c = vertices[tri[2]]!
      for (let j = 0; j < 3; j++) {
        const u = tri[j]!,
          v = tri[(j + 1) % 3]!,
          key = [u, v].sort().join(',')
        edges.set(key, (edges.get(key) ?? 0) + (u < v ? 1 : -1))
        volume +=
          (a[j]! * (b[(j + 1) % 3]! * c[(j + 2) % 3]! - b[(j + 2) % 3]! * c[(j + 1) % 3]!)) / 6
      }
    }
    assert.ok(
      [...edges.values()].every((n) => n === 0),
      g.id,
    )
    assert.ok(Math.abs(volume - g.volume) < 1e-8, g.id)
  }
  const step = await exportIFC(r.model)
  assert.match(step, /IFCROOF\(/)
  assert.equal(step.match(/IFCTRIANGULATEDFACESET\(/g)?.length, 6)
})
test('invalid cuts, ambiguous IDs and malformed curves fail', () => {
  for (const [a, b] of [
    ['120 mm', '240 mm'],
    ['form Rear', 'form West'],
    ['segments 36', 'segments 1'],
    ['sweep 150', 'sweep 360'],
    ['0.8 m,0.8 m', '0 m,0.8 m'],
    ['depth 240 mm', 'depth 0 mm'],
    ['(8 m,3 m),(4 m,4.6 m)', '(0 m,3 m),(4 m,4.6 m)'],
  ] as const)
    assert.equal(compile(pavilion.replace(a, b)).success, false, b)
})
test('IFC profile selection is digest-bound, reversible and idempotent', () => {
  const digest = 'a'.repeat(64),
    guid = id(123)
  const draft = attachReference(source, {
    mapping: ['L0', 'L1'],
    digest,
    alignment: { x: 0, y: 0, z: 0, rotation: 0 },
  })
  const group = {
    kind: 'Wall',
    level: 0,
    ids: [guid],
    ends: [24],
    xyz: [0, 0, 0, 1000, 0, 0, 0, 0, -200, 0, 1000, 0, 1000, 1000, 0, 0, 1000, -200],
    indices: [0, 2, 1, 3, 4, 5, 0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 2, 0, 3, 2, 3, 5],
  }
  const ref = { digest, profileIds: [guid], groups: [group] }
  assert.throws(() => proposeProfiles(draft, { ...ref, digest: 'b'.repeat(64) }, compile))
  assert.equal(proposeProfiles(draft, ref, compile, [guid]).next, draft)
  const p = proposeProfiles(draft, ref, compile)
  assert.equal(p.volume, 0.1)
  assert.equal(proposeProfiles(p.next, ref, compile).rows.length, 0)
  group.level = 1
  group.xyz = group.xyz.map((x, i) => (i % 3 === 1 ? x - 100 : x))
  assert.equal(proposeProfiles(draft, ref, compile).rows.length, 0)
  assert.equal(proposeProfiles(draft, ref, compile, [], true).rows[0]?.baseMm, -100)
  group.ends = [21]
  assert.equal(proposeProfiles(draft, ref, compile).rows.length, 0)
})

test('junction fitting restores odd-width imported faces only on request and keeps identity', () => {
  const digest = 'a'.repeat(64),
    guid = id(40),
    other = id(41)
  const key = 'IfcW' + guid.slice(-12)
  const line =
    'wall ' +
    key +
    '{from(88 mm,0 mm)to(88 mm,1000 mm)base 0 mm height 1000 mm thickness 175 mm ifc "' +
    guid +
    '"}'
  const draft = attachReference(source.replace('reference\n', 'reference\n  ' + line + '\n'), {
    mapping: ['L0', 'L1'],
    digest,
    alignment: { x: 0, y: 0, rotation: 0, z: 0 },
  })
  function box(guid: string, x: number, width: number, depth: number) {
    const xyz = [0, 1000].flatMap((h) =>
      [
        [x, h, 0],
        [x + width, h, 0],
        [x + width, h, -depth],
        [x, h, -depth],
      ].flat(),
    )
    const indices = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7]
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      indices.push(i, j, j + 4, i, j + 4, i + 4)
    }
    return { level: 0, kind: 'Wall', ids: [guid], ends: [indices.length], indices, xyz }
  }
  const ref = {
    digest,
    profileIds: [other],
    groups: [box(guid, 0, 175, 1000), box(other, 175, 1400, 200)],
  }
  const normal = proposeProfiles(draft, ref, compile)
  assert.ok(normal.next.includes(line))
  const fit = proposeProfiles(draft, ref, compile, [], false, true)
  assert.equal(fit.adjustments[0]?.guid, guid)
  assert.ok(fit.next.includes('form ' + key))
  assert.equal(proposeProfiles(fit.next, ref, compile, [], false, true).next, fit.next)
  assert.equal(proposeProfiles(draft, ref, compile, [other], false, true).next, draft)
  const manual = draft.replace('{from', '{ from')
  assert.equal(proposeProfiles(manual, ref, compile, [], false, true).adjustments.length, 0)
})
