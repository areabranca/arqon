import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import {
  compile,
  exportIFC,
  pointSchedule,
  project,
  reviewChanges,
  revision,
} from '../sdk/index.js'
import { indexProject } from '../studio/navigation.js'

const source = readFileSync('examples/points.arq', 'utf8')
function model(s: string) {
  const r = compile(s)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return r.model
}
const floor = (body: string, upper = '') =>
  `building T {\n floor Ground {\n height 3 m\n room A { at (0 m, 0 m) size (8 m, 6 m) }\n${body}\n}\n${upper}}`
function diagnostic(body: string, upper = '') {
  const r = compile(floor(body, upper))
  assert.ok(!r.success, 'Expected a diagnostic for ' + body)
  return r.diagnostics[0]!
}
const point = (id: string, type: string, rest = '', at = '(1 m, 1 m)') =>
  `point ${id} { type ${type} at ${at} elevation 1 m ${rest} }`
const panel = (system = 'electric') =>
  `box Panel { type panel system ${system} at (4 m, 4 m) size (100 mm, 400 mm) height 600 mm elevation 1 m }`

test('points take their usual systems and size from the type', () => {
  const [toilet, light, custom] = model(
    floor(
      point('Toilet', 'toilet') +
        point('Light', 'light') +
        'point Wash { type basin system cold_water at (3 m, 3 m) size (450 mm, 600 mm) height 800 mm elevation 0 m }',
    ),
  ).floors[0]!.members!
  assert.deepEqual(toilet!.systems, ['cold_water', 'black_water'])
  assert.deepEqual([toilet!.width, toilet!.depth, toilet!.height], [0.38, 0.65, 0.42])
  assert.deepEqual(light!.systems, ['electric'])
  assert.deepEqual([custom!.systems, custom!.width, custom!.depth], [['cold_water'], 0.45, 0.6])
})
test('invalid types, systems, circuits and commands are rejected', () => {
  for (const [body, expected] of [
    [point('P', 'fountain'), 'N007'],
    ['point P { type toilet system electric at (1 m, 1 m) elevation 0 m }', 'N007'],
    ['point P { type light system cold_water at (1 m, 1 m) elevation 0 m }', 'N007'],
    ['point P { type light system supply_air at (1 m, 1 m) elevation 0 m }', 'N007'],
    [point('P', 'light', 'circuit C from Panel'), 'N008'],
    [panel('knx') + point('P', 'light', 'circuit C from Panel'), 'N008'],
    [panel() + point('P', 'basin', 'circuit C from Panel'), 'N008'],
    [point('B', 'light') + point('P', 'light', 'circuit C from B'), 'N008'],
    [point('P', 'switch', 'controls Missing'), 'N009'],
    [point('P', 'actuator', 'controls P'), 'N009'],
    [point('B', 'basin') + point('P', 'switch', 'controls B'), 'N009'],
    [point('B', 'light') + point('P', 'socket', 'controls B'), 'N009'],
    [point('B', 'light') + point('P', 'switch', 'controls [B, Ground.B]'), 'N009'],
  ] as const)
    assert.equal(diagnostic(body).code, expected, body)
  assert.equal(diagnostic('\n' + point('P', 'switch', 'controls Missing') + '\n\n').line, 6)
})
test('circuits and commands may name any floor, in any order', () => {
  const upper = `floor Upper { height 3 m room B { at (0 m, 0 m) size (8 m, 6 m) } ${panel()} ${point('Light', 'light')} }`
  const m = model(
    floor(point('Switch', 'switch', 'circuit C from Upper.Panel controls [Upper.Light]'), upper),
  )
  const s = m.floors[0]!.members![0]!
  assert.deepEqual([s.circuit, s.fedFrom, s.controls], ['C', 'Upper.Panel', ['Upper.Light']])
  assert.deepEqual(pointSchedule(m).points[1]!.controlledBy, ['Ground.Switch'])
})
test('pipes connect to fixtures that carry their system', () => {
  const run = (system: string, x = '1.1 m') =>
    point('Toilet', 'toilet') +
    `pipe P { system ${system} at (${x}, 1.2 m) vertical length 600 mm diameter 50 mm elevation 500 mm end Toilet }`
  assert.equal(model(floor(run('black_water'))).floors[0]!.members![1]!.endsAt, 'Ground.Toilet')
  assert.equal(diagnostic(run('hot_water')).code, 'N005')
  assert.equal(diagnostic(run('black_water', '2 m')).code, 'N004')
})
test('the schedule reports circuits and what is still missing', () => {
  const full = pointSchedule(model(source))
  assert.equal(full.points.length, 29)
  assert.deepEqual(
    full.points.filter((p) => p.missing.length),
    [],
  )
  assert.deepEqual(full.circuits.find((c) => c.circuit === 'Lights')!.types, {
    light: 5,
    switch: 3,
  })
  const basin = full.points.find((p) => p.element === 'Ground.Basin')!
  assert.equal(basin.room, 'Bath')
  assert.equal(basin.connections.length, 3)
  assert.deepEqual(full.points.find((p) => p.element === 'Ground.KnxLights')!.controlledBy, [
    'Ground.KnxButton',
    'Ground.KnxPresence',
  ])
  const open = pointSchedule(
    model(floor(point('L', 'light') + point('S', 'switch') + point('T', 'toilet'))),
  ).points
  assert.deepEqual(
    open.map((p) => p.missing),
    [
      [{ kind: 'circuit' }, { kind: 'controller' }],
      [{ kind: 'target' }],
      [
        { kind: 'connection', system: 'cold_water' },
        { kind: 'connection', system: 'black_water' },
      ],
    ],
  )
})
test('a proposal can change the height of a point', async () => {
  const r = await reviewChanges(source, {
    revision: await revision(source),
    operations: [
      { kind: 'service', target: 'Ground.SocketBath', changes: { elevation: 1.2 } },
      { kind: 'service', target: 'Ground.SwitchBath', changes: { elevation: 1 } },
    ],
  })
  assert.ok(r.success, JSON.stringify(r))
  assert.match(r.source, /point SocketBath .* elevation 1.2 m circuit WetSockets/)
})
test('IFC exports native classes and circuits', async () => {
  const data = await exportIFC(model(source))
  const count = (type: string) => data.split('=IFC' + type + '(').length - 1
  assert.deepEqual(
    [
      'SANITARYTERMINAL',
      'ELECTRICAPPLIANCE',
      'VALVE',
      'WASTETERMINAL',
      'OUTLET',
      'LIGHTFIXTURE',
      'SWITCHINGDEVICE',
      'SENSOR',
      'ACTUATOR',
      'DISTRIBUTIONCIRCUIT',
    ].map(count),
    [6, 2, 2, 1, 6, 5, 4, 1, 2, 6],
  )
  assert.match(data, /IFCDISTRIBUTIONSYSTEM\([^\n]*\.CONTROL\.\)/)
})
test('project queries, Studio facts and MCP expose the points', () => {
  assert.equal(project(source).query('point').length, 29)
  const entry = indexProject(source, model(source)).entries.find(
    (e) => e.key === 'Ground.KnxLights',
  )!
  assert.equal(entry.source?.kind, 'point')
  assert.equal(entry.facts.Circuit, 'Automation')
  const input =
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'read_project', arguments: {} },
    }) + '\n'
  const out = execFileSync(process.execPath, ['dist/sdk/mcp.js', 'examples/points.arq'], {
    input,
    encoding: 'utf8',
  })
  const read = JSON.parse(JSON.parse(out).result.content[0].text)
  assert.equal(read.points.points.length, 29)
  assert.equal(read.points.circuits.length, 6)
})
