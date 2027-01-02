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

const finishStudy = (work: string, width = '2.6 m', height = '3 m') =>
  model(`
building Finish {
  material Panel { price 50 EUR/m2 tile (1200 mm, 2800 mm) waste 12 }
  floor Ground {
    height ${height} thickness 200 mm
    room Bath { at (0 m,0 m) size (${width},3 m) finish Panel }
    wall Front { side Bath south }
    ${work}
  }
}`)
const facing = 'tiling Face { room Bath side south material Panel }'

test('purchases keep net measurements, add 5% after cutting and price the order', () => {
  const m = finishStudy(facing)
  const [wall] = billOfQuantities(m, {}).filter((r) => r.item === 'wall_tiles')
  assert.deepEqual(
    wall!.layouts?.map((l) => [l.room, l.edge, l.topTrimMm, l.cuts, l.pieces]),
    [['Bath', 0, 200, 2, 4]],
  )
  assert.equal(wall!.quantity, 7.2)
  assert.equal(wall!.marginPercent, 5)
  assert.equal(wall!.withWaste, 7.56)
  assert.equal(wall!.pieces, 5)
  assert.equal(wall!.purchaseArea, 16.8)
  assert.equal(wall!.costEUR, 840)
  // Two top strips both need the original lower edge. The second requires fresh stock.
  const order = billOfQuantities(m, { marginPercent: 0, reuseCompatibleCuts: true }).find(
    (r) => r.item === 'wall_tiles',
  )!
  assert.equal(order.pieces, 4)
  assert.equal(order.layouts![0]!.reused, 0)
  assert.equal(
    billOfQuantities(m, { useMaterialWaste: true }).find((r) => r.item === 'wall_tiles')!
      .marginPercent,
    12,
  )
  assert.equal(
    billOfQuantities(m, { marginPercent: 7.5 }).find((r) => r.item === 'wall_tiles')!.withWaste,
    7.74,
  )
  for (const n of [-1, 101, NaN, Infinity])
    assert.throws(() => billOfQuantities(m, { marginPercent: n }), RangeError)
})
test('only opposite edges that fit may share a panel alongside an opening', () => {
  function beside(offset: number, width: number, reuse: boolean) {
    const m = finishStudy(
      `door D { host Front offset ${offset} mm width ${width} mm height 2.1 m } ${facing.replace('material Panel', 'height 2.1 m material Panel')}`,
    )
    const rows = billOfQuantities(m, { marginPercent: 0, reuseCompatibleCuts: reuse })
    assert.equal(rows.find((r) => r.item === 'door')!.withWaste, 1)
    return rows.find((r) => r.item === 'wall_tiles')!
  }
  // Full-height strips next to the opening each need an opposite factory edge.
  const full = (width: number, reuse: boolean) => {
    const m = finishStudy(
      `door D { host Front offset 500 mm width ${width} mm height 2.8 m } ${facing.replace('material Panel', 'height 2.8 m material Panel')}`,
    )
    return billOfQuantities(m, { marginPercent: 0, reuseCompatibleCuts: reuse }).find(
      (r) => r.item === 'wall_tiles',
    )!
  }
  assert.equal(full(1600, false).pieces, 2)
  assert.equal(full(1600, true).pieces, 1)
  assert.equal(full(1600, true).layouts![0]!.reused, 1)
  assert.equal(full(900, true).pieces, 2)
  // Each corner requires cuts in two directions and cannot be paired as a full strip.
  assert.equal(beside(500, 1600, true).pieces, 2)
})
test('top strips use visible, tiled height and keep the specified purchase extent', () => {
  const layout = (s: string) =>
    billOfQuantities(finishStudy(s), {}).find((r) => r.item === 'wall_tiles')!.layouts![0]!
  assert.equal(layout('ceiling Low { room Bath height 2.8 m } ' + facing).topTrimMm, 0)
  const l = layout('ceiling Low { room Bath height 2.9 m } ' + facing)
  assert.equal(l.topTrimMm, 100)
  assert.equal(l.heightMm, 3000)
  assert.equal(layout(facing.replace('material Panel', 'base 200 mm material Panel')).topTrimMm, 0)
  assert.equal(layout(facing.replace('material Panel', 'height 1.2 m material Panel')).topTrimMm, 0)
})
test('a notched piece remains single, and fully open cells do not consume stock', () => {
  const m = finishStudy(
    'window View { host Front offset 300 mm width 500 mm height 1 m sill 1 m } ' + facing,
  )
  const r = billOfQuantities(m, { marginPercent: 0 }).find((r) => r.item === 'wall_tiles')!
  assert.equal(r.layouts![0]!.pieces, 4)
  close(r.quantity, 6.7)
  const door = finishStudy('door D { host Front offset 100 mm width 1.2 m height 2.8 m } ' + facing)
  const d = billOfQuantities(door, { marginPercent: 0 }).find((r) => r.item === 'wall_tiles')!
  assert.equal(d.pieces, 3)
})
test('floor tile layout respects an orthogonal recess and keeps integer millimetres', () => {
  const m = model(`building Ground {
    material Stone { tile (1 m,1 m) }
    floor Main { height 3 m thickness 200 mm
      room A { boundary [(0 m,0 m),(3.2 m,0 m),(3.2 m,2.2 m),(2.2 m,2.2 m),(2.2 m,3.2 m),(0 m,3.2 m)] finish Stone }
    }
  }`)
  const floor = billOfQuantities(m, { marginPercent: 0 }).find((r) => r.item === 'floor_finish')!
  assert.equal(floor.quantity, 8)
  assert.equal(floor.layouts![0]!.pieces, 8)
  assert.equal(floor.pieces, 8)
})
test('a shared finish includes stock for both orthogonal and oblique rooms', () => {
  const m = model(`building Ground {
    material Stone { tile (1 m,1 m) }
    floor Main { height 3 m thickness 200 mm
      room A { at (0 m,0 m) size (2.3 m,2.3 m) finish Stone }
      room B { boundary [(4 m,0 m),(8 m,0 m),(7 m,3 m),(4 m,3 m)] finish Stone }
    }
  }`)
  const floor = billOfQuantities(m, { marginPercent: 0 }).find((r) => r.item === 'floor_finish')!
  const [a, b] = floor.layouts!
  assert.equal(a!.pieces, 9)
  assert.equal(b!.areaOnly, true)
  assert.equal(b!.pieces, Math.ceil(floor.quantity - 2.1 * 2.1))
  assert.equal(floor.pieces, 9 + b!.pieces)
})

test('joint dimensions, centring and rotation affect the selected surface and the order', async () => {
  const { centredOrigin, tileEnds, arrangeTiles, defaultPattern } = await import(
    '../sdk/tile-layout.js'
  )
  const m = finishStudy(facing)
  const pattern = { ...defaultPattern, jointMm: 2 }
  const patterns = new Map([['Ground.Face/1', pattern]])
  const bill = billOfQuantities(m, { patterns, marginPercent: 0 })
  const wall = bill.find((r) => r.item === 'wall_tiles')!.layouts![0]!
  assert.equal(wall.topTrimMm, 198)
  assert.equal(bill.find((r) => r.item === 'floor_finish')!.layouts![0]!.pattern.jointMm, 0)
  const yMm = centredOrigin(3000, 2800, 2)
  assert.equal(yMm, 1501)
  assert.deepEqual(tileEnds(3000, 2800, yMm, 2), { first: 1499, last: 1499 })
  const shifted = arrangeTiles(wall, { ...pattern, yMm }, true)
  assert.equal(shifted.topTrimMm, 1499)
  assert.equal(shifted.reused, 0)
  const rotated = arrangeTiles(wall, { ...pattern, rotation: 90 }, false)
  assert.equal(rotated.tileHeightMm, 1200)
  assert.equal(rotated.tileWidthMm, 2800)
  assert.equal(rotated.topTrimMm, 596)
  assert.equal(rotated.pieces, 3)
  assert.deepEqual(arrangeTiles(rotated, pattern, false), wall)
  assert.equal(centredOrigin(2402, 1200, 2), 0)
  assert.equal(centredOrigin(800, 1200, 1.5), 0)
  assert.deepEqual(tileEnds(3000, 2800, 0, 1.5), { first: 2800, last: 198.5 })
})

test('grout between complete tiles is not charged as an extra piece', () => {
  const m = model(house('', 'room A { at (0 m,0 m) size (602 mm,602 mm) finish Tile }'))
  const patterns = new Map([
    ['Ground.A/floor', { rotation: 0 as const, xMm: 0, yMm: 0, jointMm: 2 }],
  ])
  const order = billOfQuantities(m, { patterns, marginPercent: 0 }).find(
    (r) => r.item === 'floor_finish',
  )!
  assert.equal(order.pieces, 4)
  assert.equal(order.layouts![0]!.cuts, 0)
  assert.equal(order.purchaseArea, 0.16)
  assert.equal(order.costEUR, 1.6)
  assert.equal(billOfQuantities(m, { patterns }).find((r) => r.item === 'floor_finish')!.pieces, 5)
})

test('offset grids keep opposite factory edges, and openings face the room', async () => {
  const { arrangeTiles, defaultPattern } = await import('../sdk/tile-layout.js')
  const m = finishStudy(
    'window Side { host Front offset 300 mm width 500 mm height 1 m sill 1 m } ' + facing,
  )
  const wall = billOfQuantities(m, {}).find((r) => r.item === 'wall_tiles')!.layouts![0]!
  assert.deepEqual(wall.holes, [{ left: 1700, right: 2200, bottom: 1000, top: 2000 }])
  const face = { ...wall, widthMm: 1600, heightMm: 2800, visibleHeightMm: 2800, holes: [] }
  const p = { ...defaultPattern, xMm: 200 }
  const fresh = arrangeTiles(face, p, false)
  assert.equal(fresh.pieces, 3)
  assert.equal(fresh.cuts, 2)
  assert.equal(arrangeTiles(face, p, true).reused, 1)
  assert.equal(arrangeTiles(face, { ...p, xMm: 1400 }, true).reused, 1)
  assert.throws(() => arrangeTiles(face, { ...p, jointMm: -1 }, true), RangeError)
  assert.throws(() => arrangeTiles(face, { ...p, xMm: NaN }, true), RangeError)
})

test('compressed bands match enumerating an offset grid with fractional joints', async () => {
  const { arrangeTiles } = await import('../sdk/tile-layout.js')
  const wall = billOfQuantities(finishStudy(facing), {}).find((r) => r.item === 'wall_tiles')!
    .layouts![0]!
  const source = { ...wall, tileWidthMm: 200, tileHeightMm: 150 }
  for (const rotation of [0, 90] as const)
    for (const jointMm of [0, 1.5, 2])
      for (const xMm of [0, 1, 92.4, 400, 700.2]) {
        const yMm = 202.5
        const l = arrangeTiles(source, { xMm, yMm, jointMm, rotation }, false)
        let pieces = 0,
          cuts = 0
        const w = l.tileWidthMm * 10,
          h = l.tileHeightMm * 10,
          g = jointMm * 10
        for (let x = xMm * 10 - 10 * (w + g); x < 24000; x += w + g)
          for (let y = yMm * 10 - 10 * (h + g); y < 30000; y += h + g) {
            if (x + w <= 0 || y + h <= 0) continue
            pieces++
            if (x < 0 || y < 0 || x + w > 24000 || y + h > 30000) cuts++
          }
        assert.deepEqual([l.pieces, l.cuts], [pieces, cuts])
      }
})
