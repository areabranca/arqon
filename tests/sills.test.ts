import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { billOfQuantities, compile, exportIFC, project } from '../sdk/index.js'
import { reconcileEnvelope } from '../sdk/envelope.js'
import { indexProject } from '../studio/navigation.js'

function model(s: string) {
  const r = compile(s)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return r.model
}
const house = (body: string) =>
  `building T {
  material Brick { price 50 EUR/m3 }
  material Slab { price 100 EUR/m2 } material Strip { price 40 EUR/m } material Block { price 900 EUR/m3 }
  assembly Out { layers { Brick 200 mm } }
  floor Ground {
    height 2.8 m exterior Out
    room A { at (0 m, 0 m) size (6 m, 4 m) }
    room B { at east A size (3 m, 4 m) }
    wall South { side A south } wall North { side A north } wall Middle { side A east }
    window W { host South offset 1 m width 2 m height 1.2 m sill 1 m }
    window L { host South offset 3.1 m width 1 m height 1.2 m sill 1 m }
    window N { host North offset 1 m width 1 m height 1.2 m sill 1 m }
    door E { host South offset 4.5 m width 1 m height 2 m }
    door D { host Middle offset 1 m width 1 m height 2 m }
    ${body}
  }
}`
function code(body: string) {
  const r = compile(house(body))
  assert.ok(!r.success, 'Expected a diagnostic for ' + body)
  return r.diagnostics[0]!.code
}
const sill = (body: string) => model(house(body)).floors[0]!.sills![0]!
const south = (body: string) => model(house(body)).floors[0]!.walls.find((w) => w.id === 'South')!
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`)

test('a window sill replaces the masonry under its opening', () => {
  const plain = south(''),
    cut = south('sill S { host W thickness 40 mm }')
  close(plain.netArea - cut.netArea, 2 * 0.04)
  const area = (w: typeof plain) =>
    w.solids.reduce((n, p) => n + (p.end - p.start) * (p.top - p.bottom), 0)
  close(area(cut), cut.netArea)
  // The ears cut the masonry on both sides too.
  const ears = south('sill S { host W thickness 40 mm ears 50 mm }')
  close(plain.netArea - ears.netArea, 2.1 * 0.04)
  close(area(ears), ears.netArea)
  const brick = model(house('sill S { host W thickness 40 mm }')).quantities.find(
    (q) => q.source === 'South',
  )!
  close(brick.volume!, cut.netArea * 0.2)
})
test('the drip hangs outdoors on either wall', () => {
  // South runs with the room on its left. North faces the other way.
  const w = sill('sill S { host W overhang 40 mm inside 20 mm }'),
    n = sill('sill S { host N overhang 40 mm inside 20 mm }')
  assert.deepEqual([w.depth, n.depth], [0.26, 0.26])
  close(w.across, -0.01)
  close(n.across, 0.01)
  // By default a window sill projects 40 mm and a door sill stays flush.
  assert.deepEqual(
    [
      sill('sill S { host W }').depth,
      sill('sill S { host E }').depth,
      sill('sill S { host E }').top,
    ],
    [0.24, 0.2, 0],
  )
})
test('a door sill lies in the floor and leaves the wall alone', () => {
  const s = sill('sill S { host E thickness 30 mm raise 20 mm }')
  assert.deepEqual([s.top, s.thickness, s.embedded], [0.02, 0.03, false])
  close(south('sill S { host E }').netArea, south('').netArea)
  // Between two rooms the sill keeps the depth of the wall.
  assert.equal(sill('sill S { host D }').across, 0)
})
test('invalid sills are rejected', () => {
  assert.equal(code('sill S { host Missing }'), 'K001')
  assert.equal(code('sill S { host W } sill Q { host W }'), 'K001')
  assert.equal(code('sill S { host W thickness 0 mm }'), 'K002')
  assert.equal(code('sill S { host W raise 10 mm }'), 'K002')
  assert.equal(code('sill S { host W overhang -10 mm }'), 'K002')
  // Too thick for the wall below, or ears that reach the door beside the window.
  assert.equal(code('sill S { host W thickness 1.1 m }'), 'K003')
  model(house('sill S { host L ears 400 mm }'))
  assert.equal(code('sill S { host L ears 401 mm }'), 'K003')
  assert.equal(code('sill S { host D overhang 20 mm }'), 'K004')
  assert.equal(code('sill W { host W }'), 'C001')
  // Neighbouring sills may touch but not overlap.
  model(house('sill S { host W ears 50 mm } sill Q { host L ears 50 mm }'))
  assert.equal(code('sill S { host W ears 60 mm } sill Q { host L ears 60 mm }'), 'K003')
})
test('a sill and a shutter box share one opening', () => {
  const w = south('sill S { host W } shutter R { host W type roller box 250 mm }')
  close(south('').netArea - w.netArea, 2 * 0.03 + 2 * 0.25)
})
test('the bill counts sills and measures stone in the unit of its price', () => {
  const stone = (material: string) =>
    billOfQuantities(
      model(house(`sill S { host W thickness 30 mm overhang 50 mm material ${material} }`)),
    ).find((r) => r.item === 'sill_stone')!
  assert.deepEqual(
    [stone('Slab').unit, stone('Slab').quantity, stone('Slab').costEUR],
    ['m2', 0.5, 50],
  )
  assert.deepEqual(
    [stone('Strip').unit, stone('Strip').quantity, stone('Strip').costEUR],
    ['m', 2, 80],
  )
  assert.deepEqual(
    [stone('Block').unit, stone('Block').quantity, stone('Block').costEUR],
    ['m3', 0.015, 13.5],
  )
  const bill = billOfQuantities(
    model(house('sill S { host W } sill Q { host E } sill R { host D }')),
  )
  const count = (item: string) =>
    bill.filter((r) => r.item === item).reduce((n, r) => n + r.quantity, 0)
  assert.deepEqual([count('window_sill'), count('door_sill')], [1, 2])
})
test('explicit construction still reconciles with a sill', () => {
  const plain = readFileSync('examples/physical.arq', 'utf8')
  const source = plain.replace(
    /\n {2}\}\n\}\s*$/,
    '\n    sill S { host View ears 40 mm }\n  }\n}\n',
  )
  assert.match(source, /sill S/)
  assert.deepEqual(reconcileEnvelope(model(source)).issues, reconcileEnvelope(model(plain)).issues)
})
test('IFC cuts the wall for window sills only', async () => {
  const data = await exportIFC(model(readFileSync('examples/sills.arq', 'utf8')))
  const count = (type: string) => data.split(type).length - 1
  assert.deepEqual(
    [count('=IFCCOVERING('), count("'WINDOW_SILL'"), count("'DOOR_SILL'")],
    [5, 2, 3],
  )
  // Five openings and two beds.
  assert.equal(count('=IFCRELVOIDSELEMENT('), 7)
  assert.doesNotMatch(data, /undefined|NaN/)
})
test('queries and Studio facts expose sills', () => {
  const source = readFileSync('examples/sills.arq', 'utf8')
  assert.equal(project(source).query('sill').length, 5)
  const entry = indexProject(source, model(source)).entries.find(
    (e) => e.key === 'Ground.GardenSill',
  )!
  assert.deepEqual([entry.source?.kind, entry.facts.Host], ['sill', 'Garden'])
})
