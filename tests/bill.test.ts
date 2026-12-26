import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { billOfQuantities, compile, project, roomSurfaces } from '../sdk/index.js'

function model(s: string) {
  const r = compile(s)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return r.model
}
const materials =
  'material Tile { price 10 EUR/m2 tile (200 mm, 200 mm) waste 10 } material Oak { price 30 EUR/m2 } material Rope { price 1 EUR/m }'
const house = (body: string, rooms = 'room A { at (0 m, 0 m) size (4 m, 3 m) finish Oak }') =>
  `building T {\n ${materials}\n floor Ground {\n height 3 m thickness 200 mm\n ${rooms}\n${body}\n}\n}`
const row = (s: string, item: string) => billOfQuantities(model(s)).find((r) => r.item === item)!
function code(body: string, rooms?: string) {
  const r = compile(house(body, rooms))
  assert.ok(!r.success, 'Expected a diagnostic for ' + body)
  return r.diagnostics[0]!.code
}
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`)

test('floors are measured between finished walls', () => {
  const m = model(house(''))
  const s = roomSurfaces(m.floors[0]!, m.floors[0]!.rooms[0]!)
  // Derived walls of 200 mm take 100 mm from each side of the 4 x 3 m axes.
  close(s.area, 3.8 * 2.8)
  assert.deepEqual(
    s.edges.map((e) => Number(e.length.toFixed(6))),
    [3.8, 2.8, 3.8, 2.8],
  )
  const floor = row(house(''), 'floor_finish')
  assert.deepEqual([floor.quantity, floor.material, floor.costEUR], [10.64, 'Oak', 319.2])
  // Explicit rooms already follow the wall faces.
  const explicit = model(readFileSync('examples/physical.arq', 'utf8'))
  const office = explicit.floors[0]!.rooms[0]!
  close(roomSurfaces(explicit.floors[0]!, office).area, office.area)
})
test('a concave room keeps its shape when its walls move in', () => {
  const rooms =
    'room A { boundary [(0 m, 0 m), (4 m, 0 m), (4 m, 2 m), (2 m, 2 m), (2 m, 3 m), (0 m, 3 m)] }'
  const m = model(house('', rooms))
  const s = roomSurfaces(m.floors[0]!, m.floors[0]!.rooms[0]!)
  // 3.8 x 1.8 below and 1.8 x 1 above.
  close(s.area, 3.8 * 1.8 + 1.8 * 1)
  close(s.perimeter, 2 * (3.8 + 2.8))
})
test('wall tiles leave openings out and count whole pieces with waste', () => {
  const door = 'wall S { side A south } door D { host S offset 1 m width 1 m height 2 m }'
  const tiles = row(house(door + ' tiling T { room A height 2.5 m material Tile }'), 'wall_tiles')
  const area = 2 * (3.8 + 2.8) * 2.5 - 2
  close(tiles.quantity, area)
  close(tiles.withWaste, Number((area * 1.1).toFixed(3)))
  assert.equal(tiles.pieces, Math.ceil((area * 1.1) / 0.04 - 1e-6))
  assert.equal(tiles.costEUR, Number((area * 1.1 * 10).toFixed(2)))
  // A band above the door misses it. Only one side is tiled.
  const band = row(
    house(door + ' tiling T { room A side south base 2 m height 500 mm material Tile }'),
    'wall_tiles',
  )
  close(band.quantity, 3.8 * 0.5)
})
test('skirting skips doors and tiled sides', () => {
  const door = 'wall S { side A south } door D { host S offset 1 m width 1 m height 2 m }'
  close(row(house(door), 'skirting').quantity, 2 * (3.8 + 2.8) - 1)
  close(
    row(house(door + ' tiling T { room A side [north, east] material Tile }'), 'skirting').quantity,
    3.8 - 1 + 2.8,
  )
})
test('points, boxes, mixers and breakers are counted', () => {
  const body = `box Panel { type panel system electric at (3 m, 1 m) size (100 mm, 100 mm) height 300 mm elevation 1 m }
    point S1 { type socket at (1 m, 1 m) elevation 300 mm circuit C from Panel }
    point S2 { type socket at (2 m, 1 m) elevation 300 mm circuit C from Panel }
    point K { type switch at (1 m, 2 m) elevation 1 m }
    point B { type basin at (2 m, 2 m) elevation 0 m }
    point W { type toilet at (1 m, 2 m) elevation 0 m }
    point T { type tap at (3 m, 2 m) elevation 500 mm }
    point F { type refrigerator at (500 mm, 500 mm) elevation 0 m }`
  const bill = billOfQuantities(model(house(body)))
  const count = (item: string) => bill.find((r) => r.item === item)?.quantity
  assert.deepEqual(
    ['socket', 'switch', 'basin', 'toilet', 'tap', 'mixer_tap', 'refrigerator'].map(count),
    [2, 1, 1, 1, 1, 1, 1],
  )
  assert.deepEqual([count('circuit_breaker'), count('box_panel')], [1, 1])
  assert.ok(bill.find((r) => r.item === 'mixer_tap')!.inferred)
  assert.ok(bill.some((r) => r.chapter === 'cables') && bill.some((r) => r.chapter === 'tubes'))
})
test('wall layers keep the cost of the compiled takeoff', () => {
  const m = model(readFileSync('examples/physical.arq', 'utf8'))
  const bill = billOfQuantities(m).filter((r) => r.item === 'wall_layer')
  const expected = m.quantities.reduce((n, q) => n + (q.cost ?? 0), 0)
  assert.ok(Math.abs(bill.reduce((n, r) => n + r.costEUR!, 0) - expected) < 0.05)
})
test('invalid tiling and tile sizes are rejected', () => {
  const tiling = (rest: string, id = 'T') => `tiling ${id} { room A ${rest} material Tile }`
  assert.equal(code('tiling T { room Missing material Tile }'), 'T004')
  assert.equal(code(tiling('side edge1')), 'T004')
  assert.equal(code(tiling('side [north, north]')), 'T004')
  assert.equal(code(tiling('base 2 m height 1.1 m')), 'T005')
  assert.equal(code(tiling('height 2 m') + tiling('side north base 1.9 m height 1 m', 'U')), 'T006')
  assert.equal(code('tiling T { room A material Rope }'), 'M012')
  model(house(tiling('height 2 m') + tiling('base 2 m height 1 m', 'U')))
  for (const property of ['tile (0 mm, 200 mm)', 'waste 101'])
    assert.ok(!compile(`building T { material X { ${property} } }`).success, property)
})
test('every shipped example gives a bill', () => {
  for (const file of [
    'points',
    'systems',
    'interiors',
    'circuits',
    'house',
    'envelope',
    'networks',
  ]) {
    const bill = billOfQuantities(model(readFileSync(`examples/${file}.arq`, 'utf8')))
    assert.ok(bill.length, file)
    assert.ok(
      bill.every((r) => Number.isFinite(r.quantity) && r.quantity > 0 && r.elements.length),
      file,
    )
  }
  assert.equal(project(readFileSync('examples/points.arq', 'utf8')).query('tiling').length, 2)
})
