import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile, detailSchedule, type Result } from '../sdk/index.js'
function valid(result: Result) {
  assert.ok(result.success, JSON.stringify(result.diagnostics))
  return result
}
function failed(result: Result) {
  assert.equal(result.success, false)
  assert.ok(result.diagnostics.length)
  return result.diagnostics[0]!
}

const source = readFileSync('examples/courtyard.arq', 'utf8')
test('touching rooms and unit conversion', () => {
  const model = valid(compile(source)).model.floors[0]!
  assert.equal(model.rooms[2]!.width, 3.6)
  assert.equal(
    model.rooms.reduce((n, r) => n + r.area, 0),
    68,
  )
  assert.deepEqual(compile(source.replace('360 cm', '3600 mm')), compile(source))
})
for (const [from, to, code] of [
  ['Kitchen', 'Living', 'A007'],
  ['25 m2', '31 m²', 'A009'],
  ['at east Living', 'at (5 m, 0 m)', 'A008'],
  ['2.8 m', '0 m', 'A006'],
  ['360 cm', '2 m2', 'A004'],
  ['360 cm', '0.1 mm', 'A005'],
  ['2.8', 'NaN', 'A003'],
  ['Courtyard', '"x"', 'A002'],
] as const)
  test(code, () => assert.equal(failed(compile(source.replace(from, to))).code, code))
test('incomplete edits recover', () => {
  for (let i = 0; i < source.lastIndexOf('}'); i++)
    assert.equal(compile(source.slice(0, i)).success, false)
  assert.ok(compile(source).success)
  assert.equal(compile(source + 'extra').success, false)
})

const model = valid(compile(source)).model.floors[0]!
test('shared edge has one wall and two owners', () => {
  const link = model.walls.filter((w) => w.sides.includes('Kitchen.west'))
  assert.equal(link.length, 1)
  assert.deepEqual(link[0]!.sides, ['Kitchen.west', 'Living.east'])
  assert.equal(link[0]!.id, 'Link')
})
test('partial adjacency splits at both T junctions', () => {
  const text =
    'building A { floor B { height 3 m room C { at (0 m,0 m) size (3 m,6 m) } room D { at (3 m,1 m) size (3 m,4 m) } wall Shared { side C east at 2 m } } }'
  const runs = valid(compile(text)).model.floors[0]!.walls.filter((w) => w.sides.includes('C.east'))
  assert.deepEqual(
    runs.map((r) => [r.start, r.end]),
    [
      [0, 1],
      [1, 5],
      [5, 6],
    ],
  )
  assert.equal(runs[1]!.id, 'Shared')
})
test('door and window voids subtracted from elevations', () => {
  for (const w of model.walls) {
    const area = w.solids.reduce((n, s) => n + (s.end - s.start) * (s.top - s.bottom), 0)
    const voids = w.openings.reduce((n, o) => n + o.width * o.height, 0)
    assert.ok(Math.abs(area + voids - (w.solidEnd - w.solidStart) * model.height) < 1e-8)
  }
})
test('relative rooms follow edits', () => {
  const moved = valid(compile(source.replace('6 m, 5 m', '7 m, 5 m'))).model.floors[0]!
  assert.equal(moved.rooms[1]!.x, 7)
  assert.equal(moved.walls.find((w) => w.id === 'Link')!.axis, 7)
})
for (const [a, b, code] of [
  ['east Living', 'east Missing', 'A011'],
  ['door D2', 'door Entry', 'W001'],
  ['side Office south', 'side Living north', 'W002'],
  ['side Office south', 'side Living east', 'W003'],
  ['host Front', 'host Unknown', 'W004'],
  ['1.7 m', '3.2 m', 'W005'],
  ['Front offset 2 m', 'Front offset 1 m', 'W006'],
  ['150 mm', '0 mm', 'W007'],
  ['2.4 m, 3 m', '2.3 m, 3 m', 'W008'],
] as const)
  test(code, () => assert.equal(failed(compile(source.replace(a, b))).code, code))
test('v0.1 absolute placement and default thickness still compile', () => {
  const r = compile('building A { floor B { height 3 m room C { at (0 m,0 m) size (2 m,3 m) } } }')
  assert.equal(valid(r).model.floors[0]!.walls.length, 4)
  assert.ok(valid(r).model.floors[0]!.walls.every((w) => w.thickness === 0.15))
})
test('wall IDs survive translation without topology changes', () => {
  const moved = valid(compile(source.replace('(0 m, 0 m)', '(-5 m, -2 m)'))).model.floors[0]!
  assert.deepEqual(
    moved.walls.map((w) => w.id),
    model.walls.map((w) => w.id),
  )
})

const house = readFileSync('examples/house.arq', 'utf8')
const levels = valid(compile(house)).model.floors
test('two-storey house with a straight stair and a garage', () => {
  assert.deepEqual(
    levels.map((f) => f.elevation),
    [0, 3.05],
  )
  assert.equal(levels[1]!.stair!.rise, 3.05)
  assert.equal(levels[1]!.stair!.steps, 18)
  assert.equal(levels[1]!.rooms.filter((r) => r.name.startsWith('Bedroom')).length, 4)
  assert.ok(levels[0]!.rooms.some((r) => r.name === 'Garage'))
})
test('building parameter changes both floors, glazing and stair', () => {
  const next = valid(compile(house.replace('12 m\n  let hall', '14 m\n  let hall'))).model.floors
  for (const f of next)
    assert.equal(
      f.rooms.reduce((n, r) => n + r.area, 0),
      140,
    )
  assert.equal(next[1]!.stair!.x, 7)
  assert.equal(next[0]!.walls.find((w) => w.id === 'South')!.openings[0]!.width, 4.3)
})
test('relative storey follows ceiling and slab changes', () => {
  const f = valid(compile(house.replace('250 mm', '300 mm').replace('2.8 m', '3 m'))).model.floors
  assert.equal(f[1]!.elevation, 3.3)
  assert.equal(f[1]!.stair!.rise, 3.3)
})
test('units, precedence, signed terms and scalar ratios', () => {
  const f = valid(compile(source.replace('360 cm', '-400 mm + 1 m * (8 m / 2 m)'))).model.floors[0]!
  assert.equal(f.rooms[2]!.width, 3.6)
})
for (const [a, b, code] of [
  ['let hall', 'let span', 'E001'],
  ['wing = (span', 'wing = (unknown', 'E003'],
  ['hall = 2.6 m', 'hall = 2.6 m + 2', 'E004'],
  ['/ 2', '/ 0', 'E005'],
  ['floor First', 'floor Ground', 'F001'],
  ['above Ground', 'above First', 'F002'],
  ['250 mm', '0 m', 'F003'],
  ['above Ground', 'elevation 2.9 m', 'F004'],
  ['steps 18', 'steps 3.5', 'S001'],
  ['wing + 1.3 m', 'wing + 2 m', 'S002'],
  ['at (wing +', 'at (Living.width +', 'E003'],
] as const)
  test(code + ' rejects ' + b, () => assert.equal(failed(compile(house.replace(a, b))).code, code))
test('deep parentheses fail gracefully', () => {
  assert.equal(failed(compile(source.replace('360 cm', '('.repeat(80) + '360 cm'))).code, 'E002')
})

const geometry = (body: string) =>
  compile('building Test { floor Site { height 3 m ' + body + ' } }')
const ring = (points: readonly (readonly number[])[]) =>
  'boundary [' + points.map(([x, y]) => '(' + x + ' m,' + y + ' m)').join(',') + ']'
const lShape = [
  [0, 0],
  [6, 0],
  [6, 2],
  [2, 2],
  [2, 6],
  [0, 6],
]
const poly = 'room L { ' + ring(lShape) + ' } '
const pad = 'terrace Base { at (-2 m,-2 m) size (8 m,8 m) } '
test('concave area, centroid and perimeter are independent of winding', () => {
  for (const points of [lShape, [...lShape].reverse(), [...lShape, lShape[0]!]]) {
    const r = valid(geometry('room A { ' + ring(points) + ' }')).model.floors[0]!.rooms[0]!
    assert.equal(r.area, 20)
    assert.equal(r.perimeter, 24)
    assert.deepEqual(r.centroid, [2.2, 2.2])
  }
})
test('concavity accepts a room in the notch and shares two edges', () => {
  const f = valid(geometry(poly + 'room B { at (2 m,2 m) size (4 m,4 m) }')).model.floors[0]!
  assert.equal(f.walls.filter((w) => w.sides.length === 2).length, 2)
})
test('diagonal shared wall has one host and a true diagonal length', () => {
  const a = ring([
    [0, 0],
    [3, 0],
    [0, 4],
  ])
  const b = ring([
    [0, 4],
    [3, 0],
    [3, 4],
  ])
  const result = geometry(
    'room A { ' +
      a +
      ' } room B { ' +
      b +
      ' } wall Diag { side A edge2 } door Exit { host Diag offset 1 m width 1 m height 2 m }',
  )
  const wall = valid(result).model.floors[0]!.walls.find((w) => w.id === 'Diag')
  assert.ok(wall)
  assert.equal(wall.end - wall.start, 5)
  assert.deepEqual(wall.sides, ['A.edge2', 'B.edge1'])
})
for (const [points, code] of [
  [
    [
      [0, 0],
      [1, 1],
    ],
    'P001',
  ],
  [
    [
      [0, 0],
      [1, 0],
      [2, 0],
      [0, 2],
    ],
    'P002',
  ],
  [
    [
      [0, 0],
      [3, 3],
      [0, 3],
      [3, 0],
    ],
    'P003',
  ],
  [
    [
      [0, 0],
      [4, 0],
      [4, 4],
      [2, 0],
      [0, 4],
    ],
    'P003',
  ],
] as const)
  test('invalid boundary ' + JSON.stringify(points), () => {
    assert.equal(failed(geometry('room A { ' + ring(points) + ' }')).code, code)
  })
for (const other of [
  'at (1 m,1 m) size (3 m,3 m)',
  'at (0 m,0 m) size (1 m,1 m)',
  ring(lShape),
  'at (-1 m,1 m) size (8 m,1 m)',
]) {
  test('positive intersection ' + other, () =>
    assert.equal(failed(geometry(poly + 'room B { ' + other + ' }')).code, 'A008'),
  )
}
const crossing =
  pad +
  'wall A { from (0 m,0 m) to (4 m,4 m) height 2 m thickness 20 cm } wall B { from (4 m,0 m) to (0 m,4 m) }'
test('X junctions retain local positions on both walls', () => {
  const walls = valid(geometry(crossing)).model.floors[0]!.walls
  assert.equal(walls[0]!.thickness, 0.2)
  assert.equal(walls[0]!.height, 2)
  for (const w of walls) assert.ok(Math.abs(w.joints[0]!.offset - Math.sqrt(8)) < 1e-10)
})
test('T junction on a boundary', () => {
  const f = valid(geometry(poly + 'wall Return { from (1 m,0 m) to (1 m,1 m) }')).model.floors[0]!
  assert.equal(f.walls.find((w) => w.id === 'Return')!.joints[0]!.offset, 0)
})
for (const [body, code] of [
  [pad + 'wall Zero { from (1 m,0 m) to (1 m,0 m) }', 'W009'],
  [poly + 'wall Copy { from (1 m,0 m) to (2 m,0 m) }', 'W010'],
  [crossing + ' door Entry { host A offset 2 m width 1 m height 2 m }', 'W011'],
  [crossing + ' window Tall { host A offset 1 m width 1 m height 2 m sill 1 m }', 'W005'],
  [poly.replace(' }', ' min_area 21 m2 }'), 'A009'],
] as const)
  test('geometry rejects ' + code, () => assert.equal(failed(geometry(body)).code, code))
test('Quinta acceptance model', () => {
  const floors = valid(compile(readFileSync('examples/quinta.arq', 'utf8'))).model.floors
  assert.deepEqual(
    floors.map((f) => f.elevation),
    [-3.05, 0, 3.05],
  )
  const spaces = floors.flatMap((f) => f.rooms)
  assert.equal(spaces.filter((r) => r.name.startsWith('Bedroom')).length, 4)
  assert.equal(spaces.find((r) => r.kind === 'pool')!.area, 24)
  assert.equal(spaces.find((r) => r.name === 'LivingKitchen')!.area, 81)
  assert.equal(
    spaces.filter((r) => r.kind === 'room').reduce((n, r) => n + r.area, 0),
    394,
  )
})
test('a standalone wall needs no placeholder room', () => {
  const f = valid(geometry('wall Screen { from (3 m,4 m) to (0 m,0 m) }')).model.floors[0]!
  assert.equal(f.walls.length, 1)
  assert.deepEqual(f.walls[0]!.from, [3, 4])
  assert.equal(f.rooms.length, 0)
})

const takeoff = `building Test {
 material Core { density 1000 kg/m3 price 200 EUR/m3 }
 material Paint { price 5 EUR/m² }
 assembly Sandwich { layers { Paint 10 mm Core 18 cm Paint 10 mm } }
 floor Ground { height 3 m
 wall W { from (0 m,0 m) to (4 m,0 m) assembly Sandwich }
 door D { host W offset 1 m width 1 m height 2 m }
 }
}`
test('12 m² minus 2 m² door, 1.8 m³ core, 1800 kg and EUR 460', () => {
  const { model } = valid(compile(takeoff))
  const wall = model.floors[0]!.walls[0]!
  assert.equal(wall.thickness, 0.2)
  assert.equal(wall.netArea, 10)
  assert.equal(model.quantities.length, 3)
  assert.equal(model.quantities[1]!.volume, 1.8)
  assert.equal(model.quantities[1]!.mass, 1800)
  assert.equal(
    model.quantities.reduce((n, r) => n + (r.cost ?? 0), 0),
    460,
  )
})
test('unpriced layers stay unknown', () => {
  const { model } = valid(compile(takeoff.replace('price 5 EUR/m²', '')))
  assert.equal(model.quantities[0]!.cost, null)
  assert.equal(model.quantities[0]!.mass, null)
})
test('zero prices remain explicit', () =>
  assert.equal(valid(compile(takeoff.replace('price 5', 'price 0'))).model.quantities[0]!.cost, 0))
for (const [a, b, c] of [
  ['material Paint', 'material Core', 'M001'],
  ['price 5', 'roughness 1 roughness 0 price 5', 'M002'],
  ['price 5', 'color #123 price 5', 'M003'],
  ['price 5', 'texture missing price 5', 'M004'],
  ['price 5', 'metalness 2 price 5', 'M005'],
  ['1000 kg', '0 kg', 'M006'],
  ['EUR/m3', 'EUR/ft3', 'M007'],
  ['price 5', 'weight 1 price 5', 'M008'],
  ['Core 18 cm', 'Core 0 cm', 'M010'],
  ['Core 18 cm', 'Unknown 10 mm', 'M011'],
  ['assembly Sandwich }', 'assembly Missing }', 'M013'],
] as const)
  test(c + ' invalid library', () => assert.equal(failed(compile(takeoff.replace(a, b))).code, c))
const finishes = readFileSync('examples/materials.arq', 'utf8')
test('stair deductions are applied to the correct faces', () => {
  const rows = valid(compile(finishes)).model.quantities.filter((r) => r.source === 'Hall')
  assert.deepEqual(
    rows.map((r) => r.area),
    [26, 20.75, 20.75, 20.5, 20.5, 26],
  )
})
test('surface finish refuses a volume price', () =>
  assert.equal(failed(compile(finishes.replace('48 EUR/m2', '48 EUR/m3'))).code, 'M012'))
test('shared partition counts once, openings deducted, both plaster skins retained', () => {
  const model = valid(compile(finishes)).model
  const shared = model.floors[1]!.walls.find((w) => w.id === 'Work')
  assert.ok(shared)
  assert.equal(shared.assembly, 'Partition')
  assert.equal(shared.netArea, 11.8)
  assert.equal(model.quantities.filter((r) => r.source === 'Work').length, 3)
})
test('a reusable library may precede the building', () => {
  const library = readFileSync('examples/studio-library.arq', 'utf8')
  const r = compile(
    library +
      '\nbuilding B { floor A { height 3 m wall Panel { from (0 m,0 m) to (3 m,0 m) assembly Envelope } } }',
  )
  assert.equal(valid(r).model.floors[0]!.walls[0]!.thickness, 0.29)
  assert.equal(valid(r).model.quantities.length, 4)
})
test('unassigned geometry has no invented prices', () => {
  assert.deepEqual(valid(compile(source)).model.quantities, [])
})
test('example repricing updates only priced oak floor rows', () => {
  const total = (text: string) =>
    valid(compile(text)).model.quantities.reduce((n, r) => n + (r.cost ?? 0), 0)
  assert.equal(total(finishes).toFixed(2), '45374.16')
  assert.equal(
    (total(finishes.replace('48 EUR/m2', '50 EUR/m2')) - total(finishes)).toFixed(2),
    '512.70',
  )
})

test('SDK rejects sources over 256 KiB by UTF-8 byte length', () => {
  assert.throws(() => compile('é'.repeat(131073)), RangeError)
  assert.doesNotThrow(() => compile('é'.repeat(131072)))
})
test('untyped callers receive a TypeError for non-text input', () => {
  assert.throws(() => Reflect.apply(compile, undefined, [null]), TypeError)
})
test('repeated compilation preserves the previous result', () => {
  const first = valid(compile(source))
  const before = JSON.stringify(first)
  assert.ok(compile(finishes).success)
  assert.equal(JSON.stringify(first), before)
})

// Exercise the actual generated ESM validators without a runtime Ajv dependency.
const guardURL = new URL('../sdk/validate.js', import.meta.url)
const guards: { isModel: (data: unknown) => boolean; isResult: (data: unknown) => boolean } =
  await import(guardURL.href)
for (const example of ['courtyard', 'house', 'quinta', 'materials']) {
  test('generated contracts accept ' + example + ' and its diagnostics', () => {
    const text = readFileSync('examples/' + example + '.arq', 'utf8')
    const good = valid(compile(text))
    assert.ok(guards.isModel(good.model))
    assert.ok(guards.isResult(good))
    const bad = compile(text.slice(0, text.lastIndexOf('}')))
    assert.equal(bad.success, false)
    assert.ok(guards.isResult(bad))
    assert.equal(guards.isResult({ ...bad, model: good.model }), false)
  })
}
test('schema distinguishes the current model from invalid or extra fields', () => {
  const { model } = valid(compile(finishes))
  assert.equal(guards.isModel({ ...model, version: 3 }), false)
  assert.equal(guards.isModel({ ...model, extra: true }), false)
  assert.equal(guards.isModel({ ...model, floors: null }), false)
  assert.equal(
    guards.isModel({
      ...model,
      materials: model.materials.map((m) => ({ ...m, texture: 'invalid' })),
    }),
    false,
  )
})
test('nullable fields are required and tuples have fixed arity', () => {
  const { model } = valid(compile(source))
  const floor = model.floors[0]!
  assert.equal(guards.isModel({ ...model, floors: [{ ...floor, stair: undefined }] }), false)
  assert.equal(
    guards.isModel({
      ...model,
      floors: [{ ...floor, walls: [{ ...floor.walls[0], from: [1, 2, 3] }] }],
    }),
    false,
  )
})
test('a success envelope cannot include an error diagnostic', () => {
  const result = valid(compile(source))
  assert.equal(
    guards.isResult({ ...result, diagnostics: [{ line: 1, code: 'A001', message: 'test' }] }),
    false,
  )
  assert.equal(guards.isResult({ ...result, success: false }), false)
})

const detailed = readFileSync('fixtures/vite/courtyard.arq', 'utf8')
test('roof follows room polygons and opening stock excludes glazing', () => {
  const model = valid(compile(detailed)).model
  const rows = detailSchedule(model)
  assert.equal(rows.length, 9)
  const roof = rows.find((r) => r.kind === 'roof')
  assert.equal(roof?.grossArea, 68)
  assert.ok(Math.abs(roof!.volume - 13.6) < 1e-8)
  const window = rows.find((r) => r.id === 'South')
  assert.ok(window && window.kind === 'window')
  assert.equal(window.frame, 0.07)
  assert.ok(Math.abs(window.netArea - (3.4 - 0.21) * (1.7 - 0.14)) < 1e-8)
  assert.ok(Math.abs(window.frameLength * window.frame + window.netArea - window.grossArea) < 1e-8)
  assert.deepEqual(rows.flatMap((r) => (r.kind === 'door' && r.swing ? [r.swing] : [])).sort(), [
    'left',
    'right',
  ])
})
test('details leave legacy IR keys and priced quantities unchanged', () => {
  const plain = finishes.replace(/ swing left| frame 70 mm|roof flat thickness 200 mm/g, '')
  const old = valid(compile(plain)).model
  const current = valid(compile(finishes)).model
  assert.deepEqual(current.quantities, old.quantities)
  assert.ok(!JSON.stringify(old).match(/"roofThickness"|"swing"|"frame"/))
  assert.equal(detailSchedule(current).find((r) => r.kind === 'roof')?.grossArea, 120)
})
test('invalid swing, blocked glazing, and invalid roofs emit diagnostics', () => {
  for (const [text, code] of [
    [detailed.replace('swing left', 'swing up'), 'D001'],
    [detailed.replace('frame 70 mm', 'frame 1 m'), 'D002'],
    [detailed.replace('roof flat thickness 200 mm', 'roof flat thickness 0 mm'), 'D003'],
    [detailed.replace(/}\s*}\s*$/, '} floor More { } }'), 'D004'],
  ] as const)
    assert.equal(failed(compile(text)).code, code)
})
