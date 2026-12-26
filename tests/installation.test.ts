import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { compile, installationSchedule, interiorSchedule } from '../sdk/index.js'

function model(s: string) {
  const r = compile(s)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return r.model
}
const materials =
  'material Tube { price 0.5 EUR/m } material Wire { price 0.3 EUR/m } material Board { price 20 EUR/m2 } material Plain { color "#888888" }'
const house = (body: string, rules = '', rest = '') =>
  `building T {\n ${materials}\n ${rules}\n floor Ground {\n height 3 m\n room A { at (0 m, 0 m) size (8 m, 6 m) }\n${body}\n}\n${rest}}`
function code(body: string, rules = '') {
  const r = compile(house(body, rules))
  assert.ok(!r.success, 'Expected a diagnostic for ' + rules + body)
  return r.diagnostics[0]!.code
}
// Centres sit on whole decimetres, at 1 m above the floor.
const panel = (system = 'electric', id = 'Panel') =>
  `box ${id} { type panel system ${system} at (950 mm, 950 mm) size (100 mm, 100 mm) height 100 mm elevation 950 mm }`
const point = (id: string, type: string, x: number, y: number, rest = '') =>
  `point ${id} { type ${type} at (${x * 1000 - 40} mm, ${y * 1000 - 40} mm) size (80 mm, 80 mm) height 80 mm elevation 960 mm ${rest} }`
const lights = 'circuit C from Panel'

test('a circuit runs along the ceiling from point to point and counts tube and wires', () => {
  const rules = 'installation Power { system electric tube Tube diameter 25 mm cable Wire wires 3 }'
  const s = installationSchedule(
    model(
      house(
        panel() + point('Far', 'socket', 5, 1, lights) + point('Near', 'socket', 3, 1, lights),
        rules,
      ),
    ),
  )
  // Each run goes up 1.95 m, 2 m along and down 1.95 m.
  assert.deepEqual(
    s.runs.map((r) => [r.from, r.to, r.lengthM, r.diameterMm, r.wires]),
    [
      ['Ground.Near', 'Ground.Panel', 5.9, 25, 3],
      ['Ground.Far', 'Ground.Near', 5.9, 25, 3],
    ],
  )
  assert.deepEqual(s.runs[0]!.path, [
    [3, 1, 1],
    [3, 1, 2.95],
    [1, 1, 2.95],
    [1, 1, 1],
  ])
  assert.deepEqual(
    s.rows.map((r) => [r.kind, r.material, r.lengthM, r.estimatedM, r.costEUR]),
    [
      ['tube', 'Tube', 11.8, 11.8, 5.9],
      ['cable', 'Wire', 35.4, 35.4, 10.62],
    ],
  )
})
test('data points each keep their own cable to the rack', () => {
  const s = installationSchedule(
    model(
      house(
        panel('ethernet') +
          point('Near', 'data_socket', 3, 1, lights) +
          point('Far', 'data_socket', 5, 1, lights),
      ),
    ),
  )
  assert.deepEqual(
    s.runs.map((r) => [r.to, r.lengthM]),
    [
      ['Ground.Panel', 5.9],
      ['Ground.Panel', 7.9],
    ],
  )
  // Without a rule the length still counts, unpriced.
  assert.deepEqual(
    s.rows.map((r) => [r.kind, r.material, r.lengthM, r.costEUR]),
    [
      ['tube', null, 13.8, null],
      ['cable', null, 13.8, null],
    ],
  )
})
test('a rule for a circuit wins over the rule for its system', () => {
  const rules =
    'installation Power { system electric route floor tube Tube } installation Lamps { system electric circuit C route ceiling tube Plain }'
  const s = installationSchedule(
    model(
      house(
        panel() +
          point('L', 'light', 3, 1, lights) +
          point('S', 'socket', 1, 3, 'circuit Other from Panel'),
        rules,
      ),
    ),
  )
  const by = (id: string) => s.runs.find((r) => r.from === 'Ground.' + id)!
  assert.deepEqual([by('L').tube, by('L').lengthM], ['Plain', 5.9])
  // The floor route goes 1.05 m down, 2 m along and 1.05 m up.
  assert.deepEqual([by('S').tube, by('S').lengthM], ['Tube', 4.1])
})
test('declared conduits are never estimated again and carry their cable', () => {
  const body =
    panel() +
    point('S', 'socket', 3, 1, lights) +
    'pipe Run { system electric at (1 m, 990 mm) along x length 2 m diameter 20 mm elevation 990 mm start Panel end S }'
  const rules = 'installation Power { system electric tube Tube cable Wire wires 3 }'
  const s = installationSchedule(model(house(body, rules)))
  assert.equal(s.runs.length, 0)
  assert.deepEqual(
    s.rows.map((r) => [r.kind, r.material, r.lengthM, r.estimatedM]),
    [
      ['tube', 'Tube', 2, 0],
      ['cable', 'Wire', 6, 0],
    ],
  )
  // A conduit outside every circuit still holds one cable.
  const spare = installationSchedule(
    model(
      house(
        'pipe Bus { system knx at (1 m, 1 m) along x length 2 m diameter 20 mm elevation 1 m }',
      ),
    ),
  )
  assert.deepEqual(
    spare.rows.map((r) => [r.kind, r.lengthM]),
    [
      ['tube', 2],
      ['cable', 2],
    ],
  )
})
test('fixtures join the nearest network, and those without a source are listed', () => {
  const meter =
    'box Meter { type meter system cold_water at (950 mm, 950 mm) size (100 mm, 100 mm) height 100 mm elevation 950 mm }'
  const s = installationSchedule(
    model(
      house(
        meter +
          point('Tap', 'tap', 3, 1) +
          point('Garden', 'irrigation', 5, 1) +
          point('WC', 'toilet', 7, 1),
      ),
    ),
  )
  assert.deepEqual(
    s.runs.map((r) => [r.from, r.to, r.system, r.wires]),
    [
      ['Ground.Tap', 'Ground.Meter', 'cold_water', 0],
      ['Ground.Garden', 'Ground.Tap', 'cold_water', 0],
      ['Ground.WC', 'Ground.Garden', 'cold_water', 0],
    ],
  )
  assert.deepEqual(s.unrouted, [{ element: 'Ground.WC', system: 'black_water' }])
  assert.ok(s.rows.every((r) => r.kind === 'tube'))
})
test('radiators and manifolds end at a heat source', () => {
  const chain = (source: string) =>
    installationSchedule(
      model(
        house(
          source +
            point('M', 'manifold', 3, 1) +
            point('N', 'manifold', 4, 1) +
            point('R', 'radiator', 6, 1),
        ),
      ),
    )
  const s = chain(point('HP', 'heat_pump', 1, 1))
  const flow = s.runs.filter((r) => r.system === 'heating_flow').map((r) => r.from + '>' + r.to)
  assert.equal(flow.length, 3)
  assert.ok(flow.some((r) => r.endsWith('>Ground.HP')))
  // The heat pump has no panel here, so only its electricity is open.
  assert.deepEqual(s.unrouted, [{ element: 'Ground.HP', system: 'electric' }])
  assert.ok(chain('').unrouted.some((u) => u.system === 'heating_flow'))
})
test('circuits may cross storeys', () => {
  const upper = `floor Upper { above Ground height 3 m room B { at (0 m, 0 m) size (8 m, 6 m) } ${point('L', 'socket', 1, 1, 'circuit C from Ground.Panel')} }`
  const [run] = installationSchedule(model(house(panel(), '', upper))).runs
  // 1.95 m up to the ceiling of the upper floor, then down past the slab to the panel.
  assert.equal(run!.floor, 'Upper')
  assert.equal(run!.lengthM, Number((1.95 + 1.95 + 3.12).toFixed(3)))
})
test('invalid rules and prices are rejected', () => {
  const socket = panel() + point('S', 'socket', 3, 1, lights)
  for (const [rule, expected] of [
    ['installation A { system steam }', 'N001'],
    ['installation A { system [electric, electric] }', 'N001'],
    ['installation A { system [electric, gas] }', 'R001'],
    ['installation A { system electric } installation A { system gas }', 'R001'],
    ['installation A { system electric } installation B { system electric }', 'R001'],
    ['installation A { system electric circuit Missing }', 'R001'],
    ['installation A { system gas circuit C }', 'R001'],
    ['installation A { system gas cable Wire }', 'R001'],
    ['installation A { system electric route wall }', 'R002'],
    ['installation A { system electric diameter 0 mm }', 'R002'],
    ['installation A { system electric cable Wire wires 1.5 }', 'R002'],
    ['installation A { system electric wires 3 }', 'R002'],
    ['installation A { system electric tube Board }', 'R003'],
    ['installation A { system electric tube Missing }', 'M011'],
  ] as const)
    assert.equal(code(socket, rule), expected, rule)
  assert.equal(code('ceiling C { room A height 2.4 m material Tube }'), 'M012')
})
test('the examples leave no point without a run', () => {
  for (const file of ['points', 'systems', 'interiors']) {
    const m = model(readFileSync(`examples/${file}.arq`, 'utf8'))
    const s = installationSchedule(m)
    assert.deepEqual(s.unrouted, [], file)
    const cables = s.rows.filter((r) => r.kind === 'cable')
    assert.ok(cables.length && cables.every((r) => r.costEUR !== null), file)
    const estimated = s.runs.reduce((n, r) => n + r.lengthM, 0)
    const counted = s.rows.reduce((n, r) => n + (r.kind === 'tube' ? r.estimatedM : 0), 0)
    assert.ok(Math.abs(estimated - counted) < 0.01, file)
  }
  const m = model(readFileSync('examples/interiors.arq', 'utf8'))
  const leads = installationSchedule(m)
    .runs.filter((r) => r.from.endsWith('BathLoop'))
    .reduce((n, r) => n + r.lengthM, 0)
  const row = interiorSchedule(m).underfloor.find((u) => u.element.endsWith('BathLoop'))!
  assert.ok(Math.abs(row.leadM - leads) < 0.002)
})
test('MCP returns tube and cable quantities', () => {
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
  const { installation } = JSON.parse(JSON.parse(out).result.content[0].text)
  assert.ok(installation.quantities.some((r: { kind: string }) => r.kind === 'cable'))
  assert.deepEqual(installation.unrouted, [])
})
