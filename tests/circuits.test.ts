import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { compile, proposeCircuits, screenCircuits, type CircuitCheck } from '../sdk/index.js'

function model(s: string) {
  const r = compile(s)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return r.model
}
const house = (body: string, rules = '') =>
  `building T {\n ${rules}\n floor Ground {\n height 3 m\n room A { at (0 m, 0 m) size (12 m, 8 m) }
  box Panel { type panel system electric at (11 m, 7 m) size (100 mm, 100 mm) height 300 mm elevation 1 m }\n${body}\n}\n}`
const point = (id: string, type: string, circuit = 'C', at = '(9 m, 6 m)', rest = '') =>
  `point ${id} { type ${type} at ${at} elevation 1 m ${circuit ? `circuit ${circuit} from Panel` : ''} ${rest} }`
const many = (n: number, type: string, circuit = 'C') =>
  Array.from({ length: n }, (_, i) => point(type + i, type, circuit)).join('\n')
const rule = (rest: string) => `installation Power { system electric ${rest} }`
function status(body: string, check: CircuitCheck, rules = '') {
  return screenCircuits(model(house(body, rules)))
    .findings.filter((f) => f.check === check)
    .map((f) => f.status)
}

test('a final circuit feeds up to eight points of use', () => {
  // Switches command and do not count.
  assert.deepEqual(status(many(8, 'light') + many(3, 'switch'), 'points'), ['pass'])
  assert.deepEqual(status(many(9, 'light'), 'points'), ['fail'])
})
test('fixed heating and cooling has its own circuits of up to five units', () => {
  assert.deepEqual(status(many(5, 'ac_indoor'), 'climate_count'), ['pass'])
  assert.deepEqual(status(many(6, 'ac_indoor'), 'climate_count'), ['fail'])
  assert.deepEqual(status(many(1, 'ac_indoor') + many(1, 'socket'), 'climate_separate'), ['fail'])
})
test('sections follow the most demanding use', () => {
  const check = (type: string, section: number) =>
    status(many(1, type), 'section', rule(`section ${section} mm2`))[0]
  assert.deepEqual(
    [
      check('light', 1.5),
      check('socket', 1.5),
      check('socket', 2.5),
      check('hob', 2.5),
      check('hob', 4),
    ],
    ['pass', 'fail', 'pass', 'fail', 'pass'],
  )
  assert.deepEqual(status(many(1, 'socket'), 'section'), ['missing'])
  // Sockets on a 1.5 mm² lighting circuit are allowed under two conditions.
  assert.deepEqual(
    status(many(1, 'socket') + many(1, 'light'), 'section', rule('section 1.5 mm2')),
    ['review'],
  )
})
test('mixed uses and shared machines ask for a review, not a failure', () => {
  assert.deepEqual(status(many(1, 'light') + many(1, 'socket'), 'separate_uses'), ['review'])
  assert.deepEqual(status(many(1, 'dishwasher') + many(1, 'dryer'), 'dedicated'), ['review'])
  assert.deepEqual(status(many(3, 'socket'), 'separate_uses'), [])
})
test('each vehicle charger needs its own circuit and a 30 mA device', () => {
  assert.deepEqual(status(many(1, 'ev_charger'), 'vehicle_dedicated'), ['pass'])
  assert.deepEqual(status(many(2, 'ev_charger'), 'vehicle_dedicated'), ['fail'])
  const rcd = (v: string) => status(many(1, 'ev_charger'), 'vehicle_rcd', rule(v))
  assert.deepEqual(
    [rcd(''), rcd('rcd 30 mA'), rcd('rcd 300 mA')],
    [['missing'], ['pass'], ['fail']],
  )
})
test('bathroom volumes follow the distance to the shower tray', () => {
  const tray = 'point Tray { type shower at (1 m, 1 m) size (1 m, 1 m) height 1.2 m elevation 0 m }'
  const zone = (type: string, x: number, z = '1 m') =>
    screenCircuits(
      model(
        house(
          `${tray} point D { type ${type} at (${x} mm, 1.5 m) size (80 mm, 80 mm) height 80 mm elevation ${z} circuit C from Panel }`,
          rule('rcd 30 mA'),
        ),
      ),
    ).findings.filter((f) => f.target === 'Ground.D')
  const volume = (...args: Parameters<typeof zone>) =>
    zone(...args)
      .filter((f) => f.check === 'bath_zone' || f.check === 'bath_equipment')
      .map((f) => [f.value, f.status])
  assert.deepEqual(volume('socket', 1500), [[1, 'fail']])
  assert.deepEqual(volume('socket', 2600), [[2, 'fail']])
  assert.deepEqual(volume('socket', 2601), [[3, 'pass']])
  assert.deepEqual(volume('socket', 5000), [[3, 'pass']])
  assert.deepEqual(volume('socket', 5001), [[null, 'pass']])
  assert.deepEqual(volume('light', 1500, '2.5 m'), [[2, 'pass']])
  assert.deepEqual(volume('light', 2500, '2.5 m'), [])
  assert.deepEqual(volume('oven', 2500), [[2, 'fail']])
  // Beyond volume 3 the device is still required for sockets.
  assert.ok(zone('socket', 6000).some((f) => f.check === 'bath_rcd' && f.status === 'pass'))
})
test('points without a circuit and floors without a panel are listed', () => {
  assert.deepEqual(status(many(1, 'light', ''), 'no_circuit'), ['missing'])
  const upper = house(many(1, 'light')).replace(
    /\}\s*$/,
    'floor Upper { above Ground height 3 m room B { at (0 m, 0 m) size (4 m, 4 m) } point L { type light at (1 m, 1 m) elevation 2 m circuit U from Ground.Panel } } }',
  )
  assert.deepEqual(
    screenCircuits(model(upper))
      .findings.filter((f) => f.check === 'floor_panel')
      .map((f) => [f.target, f.status]),
    [
      ['Ground', 'pass'],
      ['Upper', 'review'],
    ],
  )
})
test('the proposal separates uses, keeps rules and settles after one pass', () => {
  const body =
    many(9, 'light', 'Lights') +
    point('S', 'switch', 'Lights', '(9 m, 6 m)', 'controls light8') +
    many(2, 'socket', 'Lights') +
    many(2, 'dishwasher', 'Machines') +
    point('Car', 'ev_charger', '')
  const source = house(
    body,
    rule('section 2.5 mm2') +
      ' installation Light { system electric circuit Lights section 1.5 mm2 }',
  )
  const { source: next, changes } = proposeCircuits(source, model(source))
  const after = model(next)
  const report = screenCircuits(after)
  assert.deepEqual(
    report.circuits.map((c) => [c.circuit.split('/')[1], c.uses.join(), c.points]),
    [
      ['Lights', 'lighting', 8],
      ['Lighting', 'lighting', 1],
      ['Sockets', 'sockets', 2],
      ['Machines', 'washing', 1],
      ['dishwasher1', 'washing', 1],
      ['Car', 'vehicle', 1],
    ],
  )
  // The switch follows the light it controls. The lighting rule covers both parts.
  assert.equal(changes.find((c) => c.element === 'Ground.S')!.to, 'Lighting')
  assert.deepEqual(after.installations!.find((r) => r.id === 'Light')!.circuits, [
    'Lights',
    'Lighting',
  ])
  assert.equal(report.summary.fail + report.summary.review, 0)
  assert.equal(proposeCircuits(next, after).changes.length, 0)
})
test('a proposal ignores comments and leaves compliant projects alone', () => {
  const source = house(
    `point L { type light /* */ at (9 m, 6 m) elevation 1 m circuit Everything from Panel }`.replace(
      '/* */ ',
      '',
    ) +
      ' // circuit Everything from Panel\n' +
      point('S', 'socket', 'Everything'),
  )
  const { source: next } = proposeCircuits(source, model(source))
  assert.match(next, /\/\/ circuit Everything from Panel/)
  model(next)
  for (const file of ['points', 'systems', 'interiors']) {
    const text = readFileSync(`examples/${file}.arq`, 'utf8')
    const m = model(text)
    assert.equal(proposeCircuits(text, m).changes.length, 0, file)
    const { fail, missing, review } = screenCircuits(m).summary
    assert.deepEqual([fail, missing, review], [0, 0, 0], file)
  }
})
test('the circuits example fails first and separates cleanly', () => {
  const text = readFileSync('examples/circuits.arq', 'utf8')
  const before = screenCircuits(model(text))
  assert.ok(before.findings.some((f) => f.check === 'climate_separate' && f.status === 'fail'))
  const after = screenCircuits(model(proposeCircuits(text, model(text)).source))
  // Only the socket beside the shower needs a new position.
  assert.deepEqual(
    after.findings.filter((f) => f.status === 'fail').map((f) => f.target),
    ['Ground.SocketShower'],
  )
})
test('invalid ratings are rejected', () => {
  for (const [rest, expected] of [
    ['system electric section 2.5 mm', 'R002'],
    ['system electric breaker 0 A', 'R002'],
    ['system electric rcd 30 A', 'R002'],
    ['system gas section 2.5 mm2', 'R001'],
  ] as const) {
    const r = compile(house('', `installation X { ${rest} }`))
    assert.ok(!r.success, rest)
    assert.equal(r.diagnostics[0]!.code, expected, rest)
  }
})
test('MCP returns the bill and the circuit screen', () => {
  const input =
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'read_project', arguments: {} },
    }) + '\n'
  const out = execFileSync(process.execPath, ['dist/sdk/mcp.js', 'examples/circuits.arq'], {
    input,
    encoding: 'utf8',
  })
  const read = JSON.parse(JSON.parse(out).result.content[0].text)
  assert.equal(read.circuits.pack.id, 'PT.RTIEBT.dwelling')
  assert.ok(read.circuits.summary.fail > 0)
  assert.ok(read.bill.some((r: { item: string }) => r.item === 'wall_tiles'))
})
