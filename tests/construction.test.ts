import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile, exportIFC } from '../sdk/index.js'
import { Ajv } from 'ajv'
const isResult = new Ajv({ strict: true }).compile(
  JSON.parse(readFileSync('schema/result.schema.json', 'utf8')),
)

const read = (file: string) => readFileSync('examples/' + file + '.arq', 'utf8')
function model(s: string) {
  const r = compile(s)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  assert.ok(isResult(r))
  return r.model
}
const floor = (text: string) =>
  'building Sample { floor Level { height 3 m construction explicit ' + text + ' } }'
function fails(text: string, code: string) {
  const r = compile(floor(text))
  assert.equal(r.success, false)
  assert.equal(r.diagnostics[0]?.code, code)
}
const room = 'room A { at (0 m,0 m) size (5 m,4 m) }'
const base = 'slab 200 mm boundary [(0 m,0 m),(5 m,0 m),(5 m,5 m),(0 m,5 m)] '
const hole = 'void boundary [(1 m,1 m),(3 m,1 m),(3 m,3 m),(1 m,3 m)] '
test('construction is opt-in. The residential reference has no synthetic solids', async () => {
  const legacy = model(floor(room).replace('construction explicit', '')).floors[0]!
  assert.equal(legacy.walls.length, 4)
  assert.ok(!Object.hasOwn(legacy, 'construction'))
  const m = model(read('schependomlaan'))
  assert.ok(m.floors.every((f) => !f.walls.length && f.slab === 0 && f.construction?.netArea === 0))
  const step = await exportIFC(m)
  assert.doesNotMatch(step, /=IFC(?:WALL|SLAB)\(/)
  assert.equal(step.match(/=IFCSPACE\(/g)?.length, 100)
})
test('real panel has one concave slab and a through opening independent of rooms', async () => {
  const m = model(read('panel')),
    f = m.floors[0]!
  assert.equal(f.rooms.length, 0)
  assert.equal(f.construction?.netArea, 22.22305)
  assert.equal(f.construction?.voids.length, 1)
  const step = await exportIFC(m)
  assert.equal(step.match(/=IFCSLAB\(/g)?.length, 1)
  assert.equal(step.match(/=IFCRELVOIDSELEMENT\(/g)?.length, 1)
})
test('slab holes must be inside, disjoint and avoid concave notches', () => {
  fails('slab 200 mm ' + room, 'B001')
  fails(base + hole + hole, 'B002')
  fails(base + hole.replaceAll('1 m', '0 m'), 'B002')
  fails(base + hole + hole.replaceAll('1 m', '1.2 m').replaceAll('3 m', '2 m'), 'B002')
  fails(
    base.replace('(0 m,5 m)', '(2.5 m,5 m),(2.5 m,2 m),(2 m,2 m),(2 m,5 m),(0 m,5 m)') + hole,
    'B002',
  )
  assert.equal(
    model(floor(base + hole + hole.replaceAll('1 m', '3.5 m').replaceAll('3 m', '4 m'))).floors[0]!
      .construction?.netArea,
    20.75,
  )
})
test('L and T joints trim physical solids and layer quantities, preserving host offsets', async () => {
  const m = model(read('physical')),
    f = m.floors[0]!
  assert.equal(f.construction?.netArea, 42.3125)
  const [south, east, north, , divider] = f.walls
  assert.deepEqual([south!.solidStart, south!.solidEnd], [-0.125, 8.125])
  assert.deepEqual([east!.solidStart, east!.solidEnd], [0.125, 4.875])
  assert.deepEqual([divider!.solidStart, divider!.solidEnd], [0.125, 4.875])
  assert.deepEqual(north!.from, [8, 5])
  assert.equal(north!.openings[0]!.offset, 1)
  for (const w of f.walls) {
    const area = w.solids.reduce((n, s) => n + (s.end - s.start) * (s.top - s.bottom), 0)
    assert.ok(Math.abs(area - w.netArea) < 1e-8)
    const volume = m.quantities
      .filter((q) => q.source === w.id)
      .reduce((a, q) => a + (q.volume ?? 0), 0)
    assert.ok(Math.abs(volume - area * w.thickness) < 1e-8)
  }
  const ifc = await exportIFC(m)
  assert.equal(ifc.match(/=IFCRELFILLSELEMENT\(/g)?.length, 4)
  assert.equal(ifc.match(/=IFCMATERIALLAYERSETUSAGE\(/g)?.length, 5)
})
test('wall intersections and trimmed ends cannot silently invalidate openings', () => {
  const w = 'wall A { from (0 m,0 m) to (4 m,0 m) thickness 400 mm } '
  fails(w + 'wall B { from (2 m,-1 m) to (2 m,1 m) }', 'B006')
  fails(w + 'wall B { from (0 m,50 mm) to (4 m,50 mm) }', 'B008')
  fails(
    w +
      'wall B { from (2 m,0 m) to (2 m,3 m) } door D { host A offset 1.5 m width 1 m height 2 m }',
    'W011',
  )
  fails(
    w +
      'wall B { from (4 m,0 m) to (4 m,3 m) thickness 100 mm } door D { host B offset 80 mm width 1 m height 2 m }',
    'B009',
  )
  fails(room + 'wall Side { side A east }', 'B005')
})
test('stair automatically cuts the explicit arrival slab exactly once', () => {
  const s =
    'building Home { floor A { height 3 m ' +
    room +
    ' } floor B { height 3 m construction explicit ' +
    base +
    room +
    ' stair Flight { room A at (1 m,1 m) size (1 m,2 m) steps 17 } } }'
  assert.equal(model(s).floors[1]!.construction?.netArea, 23)
  assert.equal(compile(s.replace(base, base + hole)).diagnostics[0]?.code, 'B003')
})
test('measured wall samples keep their original origins and cut areas', async () => {
  const m = model(read('hosts'))
  const f = m.floors[0]!
  assert.equal(f.elevation, -0.09)
  assert.equal(f.rooms.length, 0)
  assert.equal(f.walls.length, 2)
  assert.equal(f.walls[0]!.openings[0]!.sill, 0.86)
  assert.equal(f.walls[1]!.openings[0]!.width, 0.975)
  assert.deepEqual(m.quantities.map((q) => q.volume!.toFixed(5)).sort(), ['0.76693', '1.35727'])
  const step = await exportIFC(m)
  assert.equal(step.match(/=IFCRELVOIDSELEMENT\(/g)?.length, 2)
  assert.equal(step.match(/=IFCRELFILLSELEMENT\(/g)?.length, 2)
})
