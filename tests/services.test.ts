import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import {
  compile,
  exportIFC,
  findClashes,
  project,
  reviewChanges,
  revision,
  serviceSchedule,
  suggestElevation,
} from '../sdk/index.js'
import { indexProject } from '../studio/navigation.js'

const source = readFileSync('examples/networks.arq', 'utf8')
function model(s: string) {
  const r = compile(s)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return r.model
}
const floor = (body: string, upper = '') =>
  `building T {\n material Copper { color "#B87333" }\n floor Ground {\n height 3 m\n room A { at (0 m, 0 m) size (8 m, 6 m) }\n${body}\n}\n${upper}}`
function code(body: string, upper = '') {
  const r = compile(floor(body, upper))
  assert.ok(!r.success, 'Expected a diagnostic')
  return r.diagnostics[0]!.code
}
const pipe = (rest: string, id = 'P') => `pipe ${id} { ${rest} }`

test('typed networks compile, connect across storeys and stay addressable', () => {
  const p = project(source)
  assert.equal(p.query('box').length, 11)
  const stack = p.query('pipe', 'Upper').find((m) => m.id === 'Stack')!
  assert.deepEqual(
    [stack.vertical, stack.startsAt, stack.elevation, stack.diameter],
    [true, 'Ground.Stack', -0.12, 0.11],
  )
  const drain = p.query('pipe', 'Ground').find((m) => m.id === 'Drain')!
  assert.deepEqual([drain.fall, drain.downhill, drain.height], [0.032, 'south', 0.142])
  assert.equal(findClashes(model(source)).length, 0)
})
test('untyped pipes and ducts keep their original model', () => {
  const members = model(readFileSync('examples/coordination.arq', 'utf8')).floors[0]!.members!
  assert.deepEqual(Object.keys(members.find((m) => m.kind === 'pipe')!).sort(), [
    'alongX',
    'depth',
    'elevation',
    'height',
    'id',
    'kind',
    'width',
    'x',
    'y',
  ])
})
test('invalid systems, falls, materials and depths are rejected', () => {
  const run = 'at (1 m, 1 m) along x length 2 m diameter 50 mm elevation 1 m'
  for (const [body, expected] of [
    [pipe('system steam ' + run), 'N001'],
    [pipe('system supply_air ' + run), 'N001'],
    ['duct D { system gas at (1 m, 1 m) size (1 m, 1 m) height 1 m elevation 0 m }', 'N001'],
    ['box B { type panel at (1 m, 1 m) size (1 m, 1 m) height 1 m elevation 0 m }', 'N001'],
    [
      'box B { type panel system [gas, gas] at (1 m, 1 m) size (1 m, 1 m) height 1 m elevation 0 m }',
      'N001',
    ],
    ['box B { type tank system gas at (1 m, 1 m) size (1 m, 1 m) height 1 m elevation 0 m }', 'N006'],
    [pipe('system gas material Steel ' + run), 'M011'],
    [pipe(run + ' fall 20 mm north'), 'N002'],
    [pipe(run + ' fall 0 mm east'), 'N002'],
    [
      pipe('at (1 m, 1 m) vertical length 2 m diameter 50 mm elevation 0 m fall 20 mm east'),
      'N002',
    ],
    [pipe(run.replace('1 m) along', '1 m) along').replace('elevation 1 m', 'elevation -1 m')), 'C004'],
    [pipe('system gas ' + run.replace('elevation 1 m', 'elevation -11 m')), 'C004'],
    [pipe('system gas ' + run.replace('elevation 1 m', 'insulation 0 mm elevation 1 m')), 'C003'],
  ] as const)
    assert.equal(code(body), expected, body)
})
test('an upper storey service may enter its slab, not the room below', () => {
  const upper = (z: string) =>
    `floor Upper { height 3 m room B { at (0 m, 0 m) size (8 m, 6 m) } ${pipe('system gas at (1 m, 1 m) vertical length 1 m diameter 50 mm elevation ' + z)} }`
  assert.ok(compile(floor('', upper('-120 mm'))).success)
  assert.equal(code('', upper('-121 mm')), 'C004')
})
test('connections check the target, its system and both ends', () => {
  const box = (system: string) =>
    `box B { type junction system ${system} at (3 m, 900 mm) size (200 mm, 200 mm) height 200 mm elevation 900 mm }`
  const run = (system: string, link: string, length = '2 m') =>
    pipe(`system ${system} at (1 m, 1 m) along x length ${length} diameter 50 mm elevation 1 m ${link}`)
  const ok = model(floor(box('gas') + run('gas', 'end B')))
  assert.equal(ok.floors[0]!.members![1]!.endsAt, 'Ground.B')
  assert.ok(compile(floor(run('grey_water', 'end B') + box('black_water'))).success)
  assert.equal(code(box('gas') + run('cold_water', 'end B')), 'N005')
  assert.equal(code(box('gas') + run('gas', 'start B')), 'N004')
  assert.equal(code(box('gas') + run('gas', 'end B', '1999 mm')), 'N004')
  assert.equal(code(run('gas', 'end Missing')), 'N003')
  assert.equal(code(run('gas', 'end P')), 'N003')
  assert.equal(code(run('gas', 'end A')), 'N003')
  assert.equal(code(run('gas', 'end Roof.B')), 'N003')
  // Report the line of the connection, not the end of the floor.
  const r = compile(floor(box('gas') + '\n' + run('gas', 'start B') + '\n\n'))
  assert.ok(!r.success)
  assert.equal(r.diagnostics[0]!.line, 7)
})
test('clashes follow slopes, risers and insulation', () => {
  const beam = 'beam B { at (6 m, 0 m) size (400 mm, 6 m) height 500 mm elevation 2.5 m }'
  const run = (rest: string) =>
    model(floor(beam + pipe('system hot_water at (1 m, 1 m) ' + rest)))
  const level = 'along x length 6 m diameter 100 mm '
  assert.equal(findClashes(run(level + 'elevation 2.4 m')).length, 0)
  const [insulated] = findClashes(run(level + 'insulation 30 mm elevation 2.4 m'))
  assert.equal(insulated?.assignedTo, 'Plumbing')
  // Both envelopes overlap the beam. Only the run rising towards the beam reaches it.
  assert.equal(findClashes(run(level + 'elevation 2.3 m fall 120 mm east')).length, 0)
  assert.equal(findClashes(run(level + 'elevation 2.3 m fall 120 mm west')).length, 1)
  const riser = (x: string) =>
    model(
      floor(
        beam +
          pipe(`system gas at (${x}, 1 m) vertical length 3 m diameter 100 mm elevation 0 m`),
      ),
    )
  assert.equal(findClashes(riser('5.9 m')).length, 0)
  assert.equal(findClashes(riser('5.95 m'))[0]?.assignedTo, 'Gas')
})
test('suggested elevations respect insulation and ignore joined elements', () => {
  const beam = 'beam B { at (4 m, 0 m) size (400 mm, 6 m) height 500 mm elevation 2 m }'
  const m = model(
    floor(
      beam +
        pipe(
          'system hot_water at (1 m, 1 m) along x length 6 m diameter 100 mm insulation 30 mm elevation 2.1 m',
        ),
    ),
  )
  assert.equal(suggestElevation(m, 'Ground.P'), 1.77)
  assert.equal(suggestElevation(model(source), 'Ground.Drain', 0), -0.7)
})
test('a proposal moves joined elements together and rejects a broken joint', async () => {
  const op = (target: string, elevation: number) => ({
    kind: 'service' as const,
    target: 'Ground.' + target,
    changes: { elevation },
  })
  const request = async (operations: ReturnType<typeof op>[]) =>
    reviewChanges(source, { revision: await revision(source), operations })
  const broken = await request([op('Refrigerant', 0.5)])
  assert.ok(!broken.success)
  assert.equal(broken.diagnostics[0]?.code, 'N004')
  const moved = await request([
    op('IndoorUnit', 2.1),
    op('OutdoorUnit', 1.8),
    op('Refrigerant', 2.2),
  ])
  assert.ok(moved.success)
  const buried = await request([op('Drain', -0.69)])
  assert.ok(buried.success)
  assert.match(buried.source, /elevation -690 mm fall 32 mm south/)
})
test('the schedule groups typed runs by specification and measures the axis', () => {
  const rows = serviceSchedule(model(source))
  const cold = rows.find((r) => r.elements.includes('Ground.ColdMain'))!
  assert.deepEqual([cold.sizeMm, cold.material, cold.lengthM], [[28], 'PPR', 1.8])
  const drain = rows.find((r) => r.elements.includes('Ground.Drain'))!
  // The buried drain and the ground stack share one specification.
  assert.deepEqual(drain.elements, ['Ground.Drain', 'Ground.Stack'])
  assert.equal(drain.lengthM, Number((Math.hypot(1.6, 0.032) + 3.45).toFixed(6)))
  assert.equal(rows.find((r) => r.type === 'panel')!.lengthM, null)
  assert.deepEqual(serviceSchedule(model(readFileSync('examples/coordination.arq', 'utf8'))), [])
})
test('IFC exports native classes, systems and connected ports', async () => {
  const data = await exportIFC(model(source))
  const count = (type: string) => data.split('=IFC' + type + '(').length - 1
  for (const type of [
    'PIPESEGMENT',
    'CABLECARRIERSEGMENT',
    'DUCTSEGMENT',
    'DISTRIBUTIONCHAMBERELEMENT',
    'ELECTRICDISTRIBUTIONBOARD',
    'FLOWMETER',
    'JUNCTIONBOX',
    'PIPEFITTING',
    'DISTRIBUTIONFLOWELEMENT',
  ])
    assert.ok(count(type) > 0, type)
  const joints = project(source)
    .query('pipe')
    .flatMap((m) => [m.startsAt, m.endsAt])
    .filter(Boolean).length
  assert.equal(count('RELCONNECTSPORTS'), joints)
  assert.equal(count('DISTRIBUTIONPORT'), 2 * joints)
  assert.equal(count('DISTRIBUTIONSYSTEM'), 10)
})
test('Studio facts and MCP expose the network', () => {
  const { entries } = indexProject(source, model(source))
  const drain = entries.find((e) => e.key === 'Ground.Drain')!
  assert.equal(drain.facts.Slope, '2 %')
  assert.equal(drain.source?.kind, 'pipe')
  assert.equal(entries.find((e) => e.key === 'Ground.Panel')!.source?.kind, 'box')
  const input =
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'read_project', arguments: {} },
    }) + '\n'
  const out = execFileSync(process.execPath, ['dist/sdk/mcp.js', 'examples/networks.arq'], {
    input,
    encoding: 'utf8',
  })
  const read = JSON.parse(JSON.parse(out).result.content[0].text)
  assert.equal(read.services.length, serviceSchedule(model(source)).length)
})
