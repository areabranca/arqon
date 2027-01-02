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
  assert.equal(b!.areaOnly, false)
  assert.deepEqual([b!.pieces, b!.cuts], [12, 6])
  assert.ok(b!.pieces > Math.ceil(floor.quantity - 2.1 * 2.1))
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

test('triangular floor excludes cells touching only at a corner and never pairs angled cuts', async () => {
  const { arrangeTiles, defaultPattern } = await import('../sdk/tile-layout.js')
  const template = billOfQuantities(finishStudy(facing), {}).find((r) => r.item === 'floor_finish')!
    .layouts![0]!
  const source = {
    ...template,
    widthMm: 3000,
    heightMm: 3000,
    tileWidthMm: 1000,
    tileHeightMm: 1000,
  }
  const boundary: [number, number][] = [
    [0, 0],
    [3000, 0],
    [0, 3000],
  ]
  for (const ring of [boundary, [...boundary].reverse()]) {
    const drawing: import('../sdk/tile-layout.js').TileRegion[] = []
    const l = arrangeTiles({ ...source, boundary: ring }, defaultPattern, true, drawing)
    assert.equal(l.areaOnly, false)
    assert.equal(l.pieces, 6)
    assert.equal(l.cuts, 3)
    assert.equal(l.reused, 0)
    assert.equal(drawing.filter((r) => r.polygon).length, 3)
    for (const r of drawing) for (const [x, y] of r.polygon?.flat() ?? []) assert.ok(x + y <= 3000)
  }
})
test('oblique concave rooms preserve disconnected fragments of one tile and stair voids', async () => {
  const { arrangeTiles, defaultPattern } = await import('../sdk/tile-layout.js')
  const template = billOfQuantities(finishStudy(facing), {}).find((r) => r.item === 'floor_finish')!
    .layouts![0]!
  const boundary: [number, number][] = [
    [0, 0],
    [3000, 0],
    [2800, 2000],
    [2000, 2000],
    [2000, 800],
    [1000, 800],
    [1000, 2000],
    [0, 2000],
  ]
  const face = {
    ...template,
    widthMm: 3000,
    heightMm: 2000,
    tileWidthMm: 3000,
    tileHeightMm: 1000,
    boundary,
  }
  // The upper row is split into two separate arms. The lower piece is notched.
  const l = arrangeTiles(face, defaultPattern, true)
  assert.deepEqual([l.pieces, l.cuts, l.reused], [3, 3, 0])
  const well = arrangeTiles(
    { ...face, holes: [{ left: 0, right: 1000, bottom: 1000, top: 2000 }] },
    defaultPattern,
    true,
  )
  assert.deepEqual([well.pieces, well.cuts], [2, 2])
})
test('oblique cuts align with a rotated tile grid and fractional joints', async () => {
  const { arrangeTiles, defaultPattern } = await import('../sdk/tile-layout.js')
  const template = billOfQuantities(finishStudy(facing), {}).find((r) => r.item === 'floor_finish')!
    .layouts![0]!
  const boundary: [number, number][] = [
    [0, 0],
    [2002, 0],
    [1000, 1000],
    [0, 1000],
  ]
  const l = arrangeTiles(
    { ...template, widthMm: 2002, heightMm: 1000, tileWidthMm: 1000, tileHeightMm: 500, boundary },
    { ...defaultPattern, rotation: 90, jointMm: 1.5, xMm: 200 },
    false,
  )
  assert.equal(l.areaOnly, false)
  assert.equal(l.pieces, 5)
  assert.equal(l.cuts, 4)
  assert.equal(l.tileWidthMm, 500)
})

test('45° tangencies neither split whole pieces nor buy zero-area corners', async () => {
  const { defaultPattern } = await import('../sdk/tile-layout.js')
  const m = model(house('', 'room A { at (0 m,0 m) size (1.2 m,1.2 m) finish Tile }'))
  const floor = (rotation: number, jointMm = 0) =>
    billOfQuantities(m, {
      patterns: new Map([['Ground.A/floor', { ...defaultPattern, rotation, jointMm }]]),
      reuseCompatibleCuts: true,
    }).find((r) => r.item === 'floor_finish')!
  assert.equal(floor(0).pieces, 27)
  for (const degrees of [45, -45, 405]) {
    const row = floor(degrees)
    const l = row.layouts![0]!
    // One finished square metre with 200 mm tiles. Eighteen whole diamonds
    // and 22 boundary pieces. Four tips sit exactly on the lower edge.
    assert.deepEqual([l.pieces, l.cuts, l.reused], [40, 22, 0])
    assert.deepEqual([row.quantity, row.pieces, row.purchaseArea, row.costEUR], [1, 42, 1.68, 16.8])
  }
  assert.equal(floor(45, 1.5).layouts![0]!.cuts, 22)
})

test('wall alignment starts at the same finished corner in either winding', async () => {
  const { floorAlignments } = await import('../sdk/tile-angle.js')
  const { arrangeTiles, defaultPattern, floorLayout } = await import('../sdk/tile-layout.js')
  const floor = model(house('')).floors[0]!
  // Exactly 2 m by 1 m at atan(3/4), translated away from the plan origin.
  const ring: [number, number][] = [
    [3.6, -2],
    [5.2, -0.8],
    [4.6, 0],
    [3, -1.2],
  ]
  for (const points of [ring, [...ring].reverse()]) {
    const edges = points.map((from, i) => {
      const to = points[(i + 1) % points.length]!
      return { from, to, length: Math.hypot(to[0] - from[0], to[1] - from[1]), openings: [] }
    })
    const l = floorLayout(floor, 'A', edges, [1, 0.5], false)
    const quarter = arrangeTiles(l, { ...defaultPattern, rotation: -90 }, false)
    assert.equal(quarter.tileWidthMm, 500)
    const p = floorAlignments(edges, [1000, 500], 0)[points === ring ? 0 : 2]!
    assert.deepEqual([p.xMm, p.yMm], [600, 0])
    close(p.rotation, (Math.atan2(3, 4) * 180) / Math.PI)
    const aligned = arrangeTiles(quarter, p, false)
    assert.deepEqual(
      [aligned.tileWidthMm, aligned.tileHeightMm, aligned.pieces, aligned.cuts],
      [1000, 500, 4, 0],
    )
    assert.deepEqual(arrangeTiles(aligned, defaultPattern, false), l)
    for (const rotation of [NaN, Infinity, -Infinity]) {
      assert.throws(() => arrangeTiles(l, { ...p, rotation }, false), RangeError)
    }
  }
})

test('diagonal wall cuts exclude openings and update the order only on that face', async () => {
  const { defaultPattern } = await import('../sdk/tile-layout.js')
  const m = model(
    house(
      'wall S { side A south } door D { host S offset 1 m width 1 m height 2 m } tiling T { room A material Tile }',
    ),
  )
  const get = (patterns: Map<string, typeof defaultPattern>) =>
    billOfQuantities(m, { patterns, marginPercent: 7 }).find((r) => r.item === 'wall_tiles')!
  const original = get(new Map())
  const tilted = get(
    new Map([['Ground.T/1', { ...defaultPattern, rotation: -27.5, jointMm: 1.5 }]]),
  )
  const first = tilted.layouts![0]!
  assert.equal(first.areaOnly, false)
  assert.equal(first.topTrimMm, 0)
  assert.equal(first.holes.length, 1)
  assert.ok(first.cuts > original.layouts![0]!.cuts)
  assert.equal(tilted.quantity, original.quantity)
  assert.deepEqual(tilted.layouts!.slice(1), original.layouts!.slice(1))
  assert.equal(tilted.pieces, Math.ceil(tilted.layouts!.reduce((n, l) => n + l.pieces, 0) * 1.07))
  assert.notEqual(tilted.pieces, original.pieces)
})

test('linked flooring follows the current wall and flags a missing side', async () => {
  const { floorAlignments } = await import('../sdk/tile-angle.js')
  const template = (y: number) =>
    model(house('', `room A { boundary [(0 m,0 m),(4 m,0 m),(4 m,${y} m),(0 m,4 m)] finish Tile }`))
  const floor = template(2).floors[0]!
  const original = floorAlignments(roomSurfaces(floor, floor.rooms[0]!).edges, [200, 200], 2)[2]!
  const m = template(3)
  const run = (p: typeof original) =>
    billOfQuantities(m, { patterns: new Map([['Ground.A/floor', p]]) }).find(
      (r) => r.item === 'floor_finish',
    )!.layouts![0]!
  const updated = run(original)
  assert.equal(updated.pattern.alignSide, 3)
  assert.equal(updated.pattern.jointMm, 2)
  assert.notEqual(updated.pattern.rotation, original.rotation)
  assert.notEqual(updated.pattern.yMm, original.yMm)
  const [a, b] = [updated.boundary![2]!, updated.boundary![3]!]
  close(updated.pattern.rotation, (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI)
  const manual = { ...updated.pattern }
  delete manual.alignSide
  const free = run(manual)
  assert.equal(updated.pieces, free.pieces)
  assert.equal(updated.cuts, free.cuts)
  const missing = run({ ...original, alignSide: 5 })
  assert.equal(missing.alignmentMissing, true)
  assert.equal(missing.pattern.rotation, original.rotation)
  assert.throws(() => run({ ...original, alignSide: 0 }), RangeError)
})

test('wall finish rectangles may touch but must fit the finished face in both directions', () => {
  const part = (dims: string, id = 'A1') =>
    `tiling ${id} { room A side south ${dims} material Tile }`
  const left = part('width 2 m height 1 m')
  model(house(left + part('offset 2 m width 1800 mm', 'B1') + part('width 2 m base 1 m', 'C1')))
  assert.equal(code(left + part('offset 1999 mm base 999 mm', 'B1')), 'T006')
  assert.equal(code(part('offset 2 m') + part('width 2001 mm', 'B1')), 'T006')
  for (const dims of [
    'offset -1 mm',
    'width 0 mm',
    'offset 3800 mm',
    'offset 2 m width 1801 mm',
    'width 3801 mm',
  ])
    assert.equal(code(part(dims)), 'T007')
  assert.equal(
    code('tiling Wrap { room A side [north, west] width 2801 mm material Tile }'),
    'T007',
  )
  const old = model(house(part(''))).floors[0]!.tiling![0]!
  assert.ok(!('offset' in old || 'width' in old))
})

test('one window shared by three finishes is deducted once, in zone-local coordinates', () => {
  const m = model(
    house(`
    wall S { side A south }
    window W { host S offset 1100 mm width 1600 mm height 1 m sill 1 m }
    tiling Base { room A side south height 1500 mm material Oak }
    tiling Left { room A side south width 2 m base 1500 mm material Tile }
    tiling Right { room A side south offset 2 m base 1500 mm material Tile }
  `),
  )
  const rows = billOfQuantities(m, {
    marginPercent: 0,
    patterns: new Map([
      ['Ground.Left/1', { xMm: 0, yMm: 0, rotation: 45, jointMm: 2 }],
      ['Ground.Right/1', { xMm: 0, yMm: 0, rotation: 90, jointMm: 1 }],
    ]),
  }).filter((r) => r.item === 'wall_tiles')
  const tile = rows.find((r) => r.material === 'Tile')!
  close(tile.quantity, 3.8 * 1.5 - 0.8)
  close(
    rows.reduce((n, r) => n + r.quantity, 0),
    3.8 * 3 - 1.6,
  )
  const [a, b] = tile.layouts!
  assert.deepEqual(
    [a!.widthMm, b!.widthMm, a!.offsetMm, b!.offsetMm, b!.baseMm],
    [2000, 1800, 0, 2000, 1500],
  )
  assert.deepEqual(a!.holes, [{ left: 1200, right: 2000, bottom: 0, top: 500 }])
  assert.deepEqual(b!.holes, [{ left: 0, right: 800, bottom: 0, top: 500 }])
  assert.deepEqual([a!.pattern.rotation, b!.pattern.rotation], [45, 90])
  assert.equal(tile.pieces, a!.pieces + b!.pieces)
  close(tile.costEUR!, Number((tile.pieces! * 0.04 * 10).toFixed(2)))
})

test('partial finishes and a door remove only the union of their lengths from skirting', () => {
  // Door is between 1.9 and 2.9 m in the interior elevation.
  const body = `wall S { side A south } door D { host S offset 1 m width 1 m height 2 m }
    tiling Panel { room A side south offset 900 mm width 1400 mm material Tile }
    tiling Above { room A side south offset 2300 mm base 1 m material Oak }`
  close(row(house(body), 'skirting').quantity, 13.2 - 2)
  close(row(house(body), 'wall_tiles').quantity, 1.4 * 3 - 0.4 * 2)
})

test('offsets on a sloping plan edge have the same physical endpoints in either winding', async () => {
  const { tiledSurfaces } = await import('../sdk/surfaces.js')
  const ring = ['(0 m,0 m)', '(4 m,0 m)', '(4 m,2 m)', '(0 m,4 m)']
  const coordinates = []
  for (const points of [ring, [...ring].reverse()]) {
    const rooms = 'room A { boundary [' + points.join(',') + '] }'
    const side = points === ring ? 'edge3' : 'edge1'
    const panel = (width: number) =>
      `tiling Panel { room A side ${side} offset 300 mm width ${width} mm material Tile }`
    const f = model(house(panel(900), rooms)).floors[0]!
    const wall = roomSurfaces(f, f.rooms[0]!).edges[points === ring ? 2 : 0]!
    const width = Math.round(wall.length * 1000) - 300
    model(house(panel(width), rooms))
    assert.equal(code(panel(width + 1), rooms), 'T007')
    const { edge, area } = tiledSurfaces(f, f.tiling![0]!)[0]!
    close(edge.length, 0.9)
    close(area, 2.7)
    coordinates.push(
      [edge.from, edge.to]
        .sort((a, b) => a[0] - b[0])
        .flat()
        .map((x) => Math.round(x * 1e6)),
    )
  }
  assert.deepEqual(coordinates[0], coordinates[1])
})
