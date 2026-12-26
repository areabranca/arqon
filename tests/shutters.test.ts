import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  billOfQuantities,
  compile,
  exportIFC,
  project,
  proposeCircuits,
  screenCircuits,
} from '../sdk/index.js'
import { reconcileEnvelope } from '../sdk/envelope.js'
import { indexProject } from '../studio/navigation.js'

function model(s: string) {
  const r = compile(s)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return r.model
}
const house = (body: string) =>
  `building T {
  material Brick { price 50 EUR/m3 } material Slat { price 80 EUR/m2 }
  assembly Out { layers { Brick 200 mm } }
  floor Ground {
    height 2.8 m exterior Out
    room A { at (0 m, 0 m) size (5 m, 4 m) }
    room B { at east A size (3 m, 4 m) }
    wall South { side A south } wall North { side A north } wall Middle { side A east }
    window W { host South offset 1 m width 2 m height 1.2 m sill 1 m }
    window N { host North offset 1 m width 1 m height 1.2 m sill 1 m }
    door D { host Middle offset 1 m width 1 m height 2 m }
    ${body}
  }
}`
function code(body: string) {
  const r = compile(house(body))
  assert.ok(!r.success, 'Expected a diagnostic for ' + body)
  return r.diagnostics[0]!.code
}
const wall = (s: string, id = 'South') => model(s).floors[0]!.walls.find((w) => w.id === id)!
const shutter = (s: string) => model(house(s)).floors[0]!.shutters![0]!
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`)

test('a box in the wall replaces the masonry above its window', () => {
  const plain = wall(house('')),
    boxed = wall(house('shutter S { host W type roller box 300 mm }'))
  close(plain.netArea - boxed.netArea, 2 * 0.3)
  const area = (w: typeof plain) =>
    w.solids.reduce((n, p) => n + (p.end - p.start) * (p.top - p.bottom), 0)
  close(area(plain) - area(boxed), 2 * 0.3)
  const brick = (s: string) =>
    model(s).quantities.find((q) => q.source === 'South' && q.kind === 'wall')!
  const [a, b] = [brick(house('')), brick(house('shutter S { host W type roller box 300 mm }'))]
  close(a.volume! - b.volume!, 2 * 0.3 * 0.2)
  close(a.cost! - b.cost!, 2 * 0.3 * 0.2 * 50)
  // Boxes on a face leave the wall alone.
  close(wall(house('shutter S { host W type screen }')).netArea, plain.netArea)
})
test('a box may fill the wall up to its top', () => {
  const w = wall(house('shutter S { host W type roller box 600 mm }'))
  assert.ok(!w.solids.some((p) => p.bottom > 1.5))
})
test('boxes sit on the indoor or outdoor side of either wall', () => {
  // South runs east with the room on its left. North faces the other way.
  const at = (host: string, rest: string) => {
    const s = shutter(`shutter S { host ${host} type roller ${rest} }`)
    return s.boxOffset * s.indoor
  }
  for (const host of ['W', 'N']) {
    close(at(host, 'mount inside box 200 mm'), 0.2)
    close(at(host, 'mount outside box 200 mm'), -0.2)
    // The extra depth goes indoors, so the outer faces stay flush.
    close(at(host, 'box 250 mm depth 300 mm'), 0.05)
    close(at(host, 'box 250 mm'), 0)
  }
})
test('invalid shutters are rejected', () => {
  assert.equal(code('shutter S { host Missing type roller }'), 'V001')
  assert.equal(code('shutter S { host W type roller } shutter Q { host W type blind }'), 'V001')
  assert.equal(code('shutter S { host W type awning }'), 'V002')
  assert.equal(code('shutter S { host W type roller mount roof }'), 'V002')
  assert.equal(code('shutter S { host W type roller closed 101 }'), 'V002')
  assert.equal(code('shutter S { host W type roller box 601 mm }'), 'V003')
  assert.equal(code('shutter S { host D type blind mount inside }'), 'V004')
  assert.equal(code('shutter W { host W type roller }'), 'C001')
  // Between two rooms a box may still hide inside the wall.
  model(house('shutter S { host D type roller box 200 mm }'))
})
const panel =
  'box Panel { type panel system electric at (4.5 m, 3 m) size (100 mm, 300 mm) height 500 mm elevation 1.3 m }'
test('a motor is a point with a circuit, controls and a clear declaration', () => {
  const source = house(
    `${panel} shutter S { host W type roller motor circuit Blinds from Panel }
    point K { type switch at (3.5 m, 200 mm) elevation 1.1 m circuit Blinds from Panel controls S }`,
  )
  const m = model(source)
  const members = m.floors[0]!.members!
  const motor = members.find((x) => x.id === 'S_motor')!
  assert.deepEqual(
    [motor.pointType, motor.circuit, motor.fedFrom],
    ['shutter_motor', 'Blinds', 'Ground.Panel'],
  )
  assert.deepEqual(members.find((x) => x.id === 'K')!.controls, ['Ground.S_motor'])
  assert.deepEqual(screenCircuits(m).circuits[0]!.uses, ['shutters'])
  const { entries } = indexProject(source, m)
  const entry = entries.find((e) => e.key === 'Ground.S_motor')!
  assert.deepEqual([entry.source?.kind, entry.source?.name], ['shutter', 'S'])
  assert.equal(code(`shutter S { host W type roller motor circuit C from Missing }`), 'N008')
  assert.equal(code('shutter S { host W type roller circuit C from Panel }'), 'A001')
})
test('circuit proposals can rename and add the circuit of a motor', () => {
  const source = house(
    `${panel} shutter S { host W type roller motor circuit All from Panel }
    shutter R { host N type roller motor }
    point L1 { type light at (1 m, 1 m) elevation 2.6 m circuit All from Panel }
    point L2 { type light at (2 m, 1 m) elevation 2.6 m circuit All from Panel }`,
  )
  const next = proposeCircuits(source, model(source)).source
  const circuits = screenCircuits(model(next)).circuits.map((c) => [c.uses.join(), c.points])
  assert.deepEqual(circuits, [
    ['shutters', 2],
    ['lighting', 2],
  ])
})
test('the bill counts shutters, curtains, boxes and motors', () => {
  const bill = billOfQuantities(
    model(
      house(
        'shutter S { host W type roller box 250 mm material Slat motor } shutter R { host N type blind }',
      ),
    ),
  )
  const find = (item: string) => bill.find((r) => r.item === item)!
  assert.deepEqual([find('shutter_roller').quantity, find('shutter_blind').quantity], [1, 1])
  assert.equal(find('shutter_motor').chapter, 'shutters')
  assert.equal(find('shutter_box').detail, '2000 x 250 x 200 mm')
  const curtain = bill.find((r) => r.item === 'shutter_curtain' && r.material === 'Slat')!
  assert.deepEqual([curtain.quantity, curtain.costEUR], [2.4, 192])
})
test('explicit construction still reconciles with a box in the wall', () => {
  const source = readFileSync('examples/physical.arq', 'utf8').replace(
    /\n {2}\}\n\}\s*$/,
    '\n    shutter S { host View type roller box 250 mm }\n  }\n}\n',
  )
  assert.match(source, /shutter S/)
  const plain = model(readFileSync('examples/physical.arq', 'utf8'))
  assert.deepEqual(reconcileEnvelope(model(source)).issues, reconcileEnvelope(plain).issues)
})
test('IFC voids the wall for its boxes and exports native classes', async () => {
  const data = await exportIFC(model(readFileSync('examples/shutters.arq', 'utf8')))
  const count = (type: string) => data.split('=IFC' + type + '(').length - 1
  assert.deepEqual(['SHADINGDEVICE', 'ELECTRICMOTOR'].map(count), [5, 4])
  // Five openings and three boxes in the wall.
  assert.equal(count('RELVOIDSELEMENT'), 8)
  for (const type of ['SHUTTER', 'JALOUSIE', 'AWNING']) assert.ok(data.includes('.' + type + '.'))
  assert.doesNotMatch(data, /undefined|NaN/)
})
test('the example is complete', () => {
  const source = readFileSync('examples/shutters.arq', 'utf8')
  assert.equal(project(source).query('shutter').length, 5)
  const { fail, missing, review } = screenCircuits(model(source)).summary
  assert.deepEqual([fail, missing, review], [0, 0, 0])
})
