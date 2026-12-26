import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile, exportIFC, pointSchedule, serviceDiscipline } from '../sdk/index.js'

const source = readFileSync('examples/systems.arq', 'utf8')
function model(s: string) {
  const r = compile(s)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return r.model
}
const floor = (body: string, rest = '') =>
  `building T {\n floor Ground {\n height 3 m\n room A { at (0 m, 0 m) size (8 m, 6 m) }\n${body}\n}\n${rest}}`
function code(body: string, rest = '') {
  const r = compile(floor(body, rest))
  assert.ok(!r.success, 'Expected a diagnostic for ' + body)
  return r.diagnostics[0]!.code
}
const point = (id: string, type: string, rest = '', z = '500 mm') =>
  `point ${id} { type ${type} at (1 m, 1 m) elevation ${z} ${rest} }`
const panel = (system: string, id = 'Central') =>
  `box ${id} { type panel system ${system} at (4 m, 4 m) size (100 mm, 400 mm) height 600 mm elevation 1 m }`
const types = [
  ...['data_socket', 'fibre_socket', 'access_point', 'camera', 'speaker'],
  ...['motion_detector', 'opening_contact', 'keypad', 'siren', 'smoke_detector'],
  ...['heat_detector', 'call_point', 'flood_detector', 'shutoff_valve', 'solar_panel'],
  ...['solar_collector', 'inverter', 'water_heater', 'hot_water_tank', 'heat_pump', 'boiler'],
  ...['biomass_boiler', 'stove', 'radiator', 'ac_indoor', 'ac_outdoor', 'fan_coil'],
  ...['manifold', 'thermostat'],
]

test('the systems example is complete and has no open items', () => {
  const m = model(source)
  const { points, circuits } = pointSchedule(m)
  assert.equal(points.length, 31)
  assert.deepEqual(
    points.filter((p) => p.missing.length),
    [],
  )
  assert.equal(circuits.length, 10)
  assert.deepEqual(
    circuits.find((c) => c.circuit === 'StringA'),
    {
      panel: 'Ground.Inverter',
      circuit: 'StringA',
      count: 3,
      types: { solar_panel: 3 },
      points: ['Ground.SolarA', 'Ground.SolarB', 'Ground.SolarC'],
    },
  )
  assert.deepEqual(points.find((p) => p.element === 'Ground.WaterValve')!.controlledBy, [
    'Ground.FloodPlant',
  ])
  const discipline = (id: string) =>
    serviceDiscipline(m.floors[0]!.members!.find((x) => x.id === id)!)
  assert.deepEqual(['Rack', 'SmokeHall', 'SolarA', 'RadiatorLiving'].map(discipline), [
    'Communications',
    'Security',
    'Electrical',
    'HVAC',
  ])
})
test('every new type compiles with its usual systems and a native IFC class', async () => {
  const m = model(floor(types.map((t, i) => point('P' + i, t)).join('\n')))
  const points = m.floors[0]!.members!
  assert.equal(points.length, types.length)
  assert.ok(points.every((p) => p.systems?.length))
  const data = await exportIFC(m)
  assert.doesNotMatch(data, /undefined/)
  for (const type of ['SOLARDEVICE', 'BOILER', 'TANK', 'SPACEHEATER', 'ALARM', 'TRANSFORMER'])
    assert.ok(data.includes('=IFC' + type + '('), type)
})
test('circuits start at a panel that carries the system of the point', () => {
  const ok = (body: string) => assert.ok(compile(floor(body)).success, body)
  ok(panel('fire_alarm') + point('P', 'smoke_detector', 'circuit Z from Central'))
  ok(panel('[ethernet, fibre]') + point('P', 'data_socket', 'circuit D from Central'))
  ok(panel('electric') + point('P', 'heat_pump', 'circuit H from Central'))
  for (const [system, type] of [
    ['electric', 'smoke_detector'],
    ['fire_alarm', 'motion_detector'],
    ['ethernet', 'fibre_socket'],
    ['fire_alarm', 'light'],
    ['electric', 'radiator'],
    ['electric', 'solar_panel'],
  ] as const)
    assert.equal(code(panel(system) + point('P', type, 'circuit C from Central')), 'N008', type)
  // Only solar panels can use an inverter as their source.
  assert.equal(code(point('I', 'inverter') + point('P', 'light', 'circuit C from I')), 'N008')
})
test('types reject foreign systems and commands', () => {
  for (const [type, system] of [
    ['smoke_detector', 'cold_water'],
    ['speaker', 'solar_electric'],
    ['radiator', 'black_water'],
    ['heat_pump', 'fibre'],
    ['toilet', 'heating_flow'],
    ['light', 'ethernet'],
  ])
    assert.equal(
      code(`point P { type ${type} system ${system} at (1 m, 1 m) elevation 0 m }`),
      'N007',
      type,
    )
  assert.equal(code(point('T', 'speaker') + point('P', 'thermostat', 'controls T')), 'N009')
  assert.equal(code(point('T', 'siren') + point('P', 'radiator', 'controls T')), 'N009')
  assert.ok(
    compile(floor(point('T', 'shutoff_valve') + point('P', 'flood_detector', 'controls T')))
      .success,
  )
})
test('cables use pipes or ducts, liquids and flues use pipes', () => {
  const duct = (system: string) =>
    `duct D { system ${system} at (1 m, 1 m) size (2 m, 100 mm) height 50 mm elevation 2 m }`
  assert.ok(compile(floor(duct('ethernet'))).success)
  assert.ok(compile(floor(duct('fire_alarm'))).success)
  assert.equal(code(duct('heating_flow')), 'N001')
  assert.equal(code(duct('flue')), 'N001')
})
test('only typed services on the last floor may rise above the ceiling', () => {
  const roof = 'roof flat thickness 200 mm'
  const upper = 'floor Upper { height 3 m room B { at (0 m, 0 m) size (8 m, 6 m) } }'
  const panels = point('P', 'solar_panel', '', '3.3 m')
  assert.ok(compile(floor(panels)).success)
  assert.ok(compile(floor(panels + roof)).success)
  assert.equal(code(panels, upper), 'C004')
  assert.equal(code(point('P', 'solar_panel', '', '8 m')), 'C004')
  assert.equal(code('beam B { at (1 m, 1 m) size (1 m, 1 m) height 1 m elevation 3 m }'), 'C004')
  const r = compile(floor(panels + '\n\n', upper))
  assert.ok(!r.success)
  assert.equal(r.diagnostics[0]!.line, 5)
})
test('the schedule reports missing panels, pipes and commands', () => {
  const { points } = pointSchedule(
    model(
      floor(
        ['smoke_detector', 'radiator', 'thermostat', 'heat_pump']
          .map((t, i) => point('P' + i, t))
          .join(''),
      ),
    ),
  )
  const flow = { kind: 'connection', system: 'heating_flow' }
  const back = { kind: 'connection', system: 'heating_return' }
  assert.deepEqual(
    points.map((p) => p.missing),
    [[{ kind: 'circuit' }], [flow, back], [{ kind: 'target' }], [flow, back, { kind: 'circuit' }]],
  )
})
test('IFC circuits carry the system shared with their panel', async () => {
  const data = await exportIFC(model(source))
  const circuits = [...data.matchAll(/=IFCDISTRIBUTIONCIRCUIT\([^\n]*\.(\w+)\.\);/g)].map(
    (m) => m[1],
  )
  assert.deepEqual([...new Set(circuits)].sort(), [
    'COMMUNICATION',
    'DATA',
    'ELECTRICAL',
    'ELECTROACOUSTIC',
    'FIREPROTECTION',
    'POWERGENERATION',
    'SECURITY',
    'SIGNAL',
  ])
  for (const type of ['ALARMPANEL', 'NETWORKHUB', 'AMPLIFIER', 'DISTRIBUTIONBOARD'])
    assert.ok(data.includes('.' + type + '.'), type)
})
