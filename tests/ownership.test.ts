import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import {
  assembleProject,
  compileProject,
  placeInstance,
  inspectProject,
  assignOwner,
  compareTeam,
  readStudy,
} from '../sdk/index.js'
const files = Object.fromEntries(
  readdirSync('examples/team').map((n) => [n, readFileSync('examples/team/' + n, 'utf8')]),
)
const team = { entry: 'Main.arq', files }
const changed = (k: string, a: string, b: string) => ({
  ...team,
  files: { ...files, [k]: files[k]!.replace(a, b) },
})
test('typed bindings are local and can be passed through a nested import', () => {
  const p = {
    entry: 'A.arq',
    files: {
      'A.arq':
        'building A {\nimport "B.arq" with (n=West, w=4 m)\nimport "B.arq" with (n=East, w=5000 mm)\nfloor F { height 3 m instance One of West { at (0 m,0 m) } instance Two of East { at (6 m,0 m) } } }',
      'B.arq': '// @param n id\n// @param w length\nimport "C.arq" with (name=$n, width=$w)',
      'C.arq':
        '// @param name id\n// @param width length\ncomponent $name { size ($width, 3 m) } // $name',
    },
  }
  const r = compileProject(p)
  assert.ok(r.result.success)
  assert.deepEqual(
    r.result.model.floors[0]?.rooms.map((r) => r.width),
    [4, 5],
  )
  assert.equal(r.imports.length, 4)
  assert.deepEqual(r.dependencies, ['B.arq', 'C.arq'])
  assert.match(r.source, /\/\/ \$name/)
  assert.deepEqual(r.locations[1], { file: 'C.arq', line: 3 })
})
test('invalid arguments cannot inject declarations or silently bind', () => {
  for (const a of [
    'span=4 m,span=1 m',
    'height=1 m',
    'span=4',
    'span=4 m + 2 m',
    'span=4 m }',
    'span=$unknown',
    'span=1 m, extra=A',
  ]) {
    assert.throws(() => assembleProject(changed('Main.arq', 'span=5 m', a)))
  }
  assert.throws(() =>
    assembleProject(changed('Components.arq', '// @param span length', '// @param name id')),
  )
  assert.throws(() => assembleProject(changed('Main.arq', 'name=Bay', 'name=Bay {}')))
  assert.throws(() =>
    assembleProject(changed('Components.arq', 'component $name', 'component Prefix$name')),
  )
})
test('a shared change affects both instances while leaving structure untouched', async () => {
  const before = await inspectProject(team)
  const after = await inspectProject(changed('Components.arq', 'width 3 m', 'width 2 m'))
  const diff = compareTeam(before, after)
  assert.deepEqual(diff.changedFiles, ['Components.arq'])
  assert.deepEqual(
    new Set(diff.reviewFiles),
    new Set(['Components.arq', 'Architecture.arq', 'Main.arq']),
  )
  assert.deepEqual(
    diff.changes.map((c) => c.key),
    ['component:Bay', 'Ground.Design', 'Ground.Review'],
  )
  assert.deepEqual(diff.changes[1]?.reasons, ['model', 'dependency'])
  assert.equal(diff.changes[0]?.after?.revision.length, 64)
  assert.equal(diff.changes[1]?.before?.revision, diff.changes[1]?.after?.revision)
})
test('ownership overrides are independent of geometry, reversible and inherited by file', async () => {
  const custom = assignOwner(
    assignOwner(team, 'Architecture.arq', 'Office'),
    'Ground.Design',
    'Lead',
  )
  const before = await inspectProject(team),
    after = await inspectProject(custom)
  assert.equal(after.records[0]?.owner, 'Ana (demo)')
  assert.equal(after.records[1]?.owner, 'Lead')
  assert.equal(after.records[2]?.owner, 'Office')
  assert.equal(after.records.at(-1)?.owner, 'Inês (demo)')
  assert.deepEqual(
    compareTeam(before, after).changes.map((c) => c.reasons),
    [['owner'], ['owner']],
  )
  const cleared = assignOwner(custom, 'Ground.Design', '')
  assert.equal((await inspectProject(cleared)).records[1]?.owner, 'Office')
  const named = assignOwner(team, 'component:Bay', 'Library')
  assert.equal(readStudy(named.files[team.entry]!).responsible['component:Bay'], 'Library')
  assert.equal((await inspectProject(named)).records[0]?.owner, 'Library')
})
test('place one independent instance, compare removal, and reject invalid placements', async () => {
  const input = {
    file: 'Architecture.arq',
    component: 'Bay',
    name: 'Lab',
    xMm: 12000,
    yMm: 0,
    widthMm: 6000,
  }
  const next = placeInstance(team, input)
  const r = compileProject(next)
  assert.ok(r.result.success)
  assert.equal(r.result.model.floors[0]!.rooms[2]!.width, 6)
  const prev = await inspectProject(team),
    after = await inspectProject(next)
  assert.deepEqual(
    compareTeam(prev, after).changes.map((c) => c.reasons),
    [['added']],
  )
  assert.deepEqual(
    compareTeam(after, prev).changes.map((c) => c.reasons),
    [['removed']],
  )
  for (const patch of [
    { file: 'Unknown.arq' },
    { file: 'Main.arq' },
    { component: 'Missing' },
    { widthMm: 0 },
    { name: 'Design' },
    { xMm: 1.5 },
    { name: 'bad }' },
  ])
    assert.throws(() => placeInstance(team, { ...input, ...patch }))
  assert.ok(!files[input.file]!.includes('Lab'))
})
test('local overrides and shared argument changes are scoped', async () => {
  const before = await inspectProject(team)
  const local = await inspectProject(
    changed('Architecture.arq', '(5 m, 0 m) }', '(5 m, 0 m) depth 6 m }'),
  )
  assert.deepEqual(
    compareTeam(before, local).changes.map((c) => c.key),
    ['Ground.Review'],
  )
  const shared = await inspectProject(changed('Main.arq', 'depth=7 m', 'depth=8 m'))
  assert.equal(compareTeam(before, shared).changes.length, 3)
})

import { coordinateProject, previewProjectChanges } from '../sdk/index.js'
const adjacent = {
  entry: 'Main.arq',
  files: Object.fromEntries(
    readdirSync('examples/adjacent').map((n) => [
      n,
      readFileSync('examples/adjacent/' + n, 'utf8'),
    ]),
  ),
}
test('coordination routes alignment and service issues to the source owners', async () => {
  const r = await coordinateProject(adjacent)
  assert.equal(r.alignment.length, 2)
  assert.equal(r.alignment[0]?.contacts[1]?.key, 'component:Bay')
  assert.deepEqual(
    r.clashes[0]?.contacts.map((c) => c.file),
    ['Structure.arq', 'Services.arq'],
  )
  assert.equal(r.clashes[0]?.suggestedElevation, 2.8)
  assert.equal(r.disciplines.find((d) => d.discipline === 'Architecture')?.clashes.length, 0)
})
test('revision-bound multi-file previews reassemble exactly and reject stale edits', async () => {
  const r = await coordinateProject(adjacent)
  const request = {
    revision: r.revision,
    operations: [
      { kind: 'service' as const, target: 'Ground.Supply', changes: { elevation: 2.8 } },
      { kind: 'room' as const, target: 'Upper.Loft', changes: { x: 0 } },
    ],
  }
  const draft = await previewProjectChanges(adjacent, request)
  assert.deepEqual(new Set(draft.impact.changedFiles), new Set(['Upper.arq', 'Services.arq']))
  assert.equal(draft.coordination.clashes.length, 0)
  assert.equal(draft.coordination.alignment.length, 0)
  assert.equal((await coordinateProject(adjacent)).revision, r.revision)
  await assert.rejects(previewProjectChanges(draft.next, request), /Stale/)
})
test('coordination includes suspended ceiling intersections and circuit findings', async () => {
  const single = (source: string) =>
    coordinateProject({ entry: 'Model.arq', files: { 'Model.arq': source } })
  const r = await single(
    readFileSync('examples/interiors.arq', 'utf8').replace('elevation 2.45 m', 'elevation 2.3 m'),
  )
  assert.ok(
    r.checks.some(
      (c) => c.kind === 'ceiling.crossing' && c.contacts.some((a) => a.key.endsWith('.HallSupply')),
    ),
  )
  const electrical = await single(readFileSync('examples/circuits.arq', 'utf8'))
  assert.ok(electrical.checks.some((c) => c.kind.startsWith('circuit.')))
})
