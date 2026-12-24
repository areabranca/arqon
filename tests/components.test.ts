import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile, project, detailSchedule } from '../sdk/index.js'
import { idsFromModel } from '../sdk/arq.js'
const source = readFileSync('examples/components.arq', 'utf8')
function model(text: string) {
  const result = compile(text)
  assert.ok(result.success, JSON.stringify(result.diagnostics))
  return result.model
}
function reject(text: string, code: string) {
  const result = compile(text)
  assert.ok(!result.success)
  assert.equal(result.diagnostics[0]?.code, code)
  assert.ok(result.diagnostics[0]!.line > 0)
}

test('resizing East changes only its own geometry, finishes and opening schedule plus the combined roof', () => {
  const original = model(source)
  const resized = model(source.replace('width 5 m', 'width 6 m'))
  const west = (m: typeof original) => ({
    room: m.floors[0]!.rooms[0],
    walls: m.floors[0]!.walls.filter((w) => w.id.startsWith('West')),
    quantities: m.quantities.filter((q) => q.source.startsWith('West')),
    details: detailSchedule(m).filter((d) => d.id.startsWith('West')),
  })
  assert.deepEqual(west(original), west(resized))
  assert.deepEqual(idsFromModel(original), idsFromModel(resized))
  assert.equal(west(original).room?.area, 14)
  assert.equal(west(original).walls.length, 4)
  assert.equal(west(original).details.length, 2)
  const east = resized.floors[0]!.walls.find((w) => w.id === 'East_north')!
  assert.equal(east.end - east.start, 6)
  assert.equal(east.openings[0]?.width, 4.8)
  assert.equal(resized.quantities.find((q) => q.source === 'East' && q.kind === 'finish')?.area, 21)
  assert.equal(detailSchedule(resized).find((r) => r.kind === 'roof')?.grossArea, 35)
})

test('shared defaults update both rooms, while width overrides and SDK IDs survive', () => {
  const p = project(source.replace('4 m, 3.5 m', '4.5 m, 4 m').replace('600 mm', '500 mm'))
  assert.equal(p.getRoom('Ground.West')?.area, 18)
  assert.equal(p.getRoom('Ground.East')?.area, 20)
  assert.equal(p.getWall('Ground.West_north')?.openings[0]?.width, 3.5)
  assert.equal(p.getWall('Ground.East_north')?.openings[0]?.width, 4)
  assert.ok(p.dependencies('Ground.East_south').some((d) => d.id === 'Ground.East_Entry'))
})

test('instance placement, named overrides, multiple openings and shared sides use normal geometry', () => {
  const text = source
    .replace('at (6 m, 0 m) width 5 m', 'at east West depth West.depth width West.width + 1 m')
    .replace(
      'window View',
      'door Side { side south offset 2 m width 900 mm height 2 m } window View',
    )
  const floor = model(text).floors[0]!
  assert.equal(floor.rooms[1]?.x, 4)
  assert.equal(floor.rooms[1]?.width, 5)
  assert.equal(floor.walls.filter((w) => w.sides.length === 2).length, 1)
  assert.equal(floor.walls.find((w) => w.id === 'East_south')?.openings.length, 2)
  assert.ok(
    floor.walls.every((w) =>
      w.joints.every((j) => floor.walls.some((other) => other.id === j.wall)),
    ),
  )
})

test('component inputs are scoped to a building and floor', () => {
  const text = source.replace(
    'roof flat thickness 200 mm',
    '} floor Upper { height 3 m instance West of Studio { at (0 m, 0 m) depth 6 m }',
  )
  const p = project(text)
  assert.equal(p.getRoom('Ground.West')?.depth, 3.5)
  assert.equal(p.getRoom('Upper.West')?.depth, 6)
  reject(source.replace('width 5 m', 'width self.width'), 'E003')
})

test('instances reject missing definitions, recursion and invalid or repeated overrides', () => {
  reject(source.replace('of Studio', 'of Cabin'), 'C004')
  reject(
    source.replace('door Entry', 'instance Nested of Studio { at (0 m,0 m) } door Entry'),
    'C008',
  )
  reject(source.replace('width 5 m', 'width 0 m'), 'C002')
  reject(source.replace('width 5 m', 'width 2'), 'A004')
  reject(source.replace('width 5 m', 'width 5 m width 3 m'), 'C003')
  reject(source.replace('floor Ground', 'component Studio { size (1 m,1 m) } floor Ground'), 'C001')
})

test('generated entities reject collisions and invalid walls or openings', () => {
  reject(source.replace('instance East', 'instance West'), 'A007')
  reject(source.replace('instance East', 'instance West_Entry'), 'W001')
  reject(source.replace('window View', 'window Entry'), 'C006')
  reject(source.replace('side north', 'side up'), 'C007')
  reject(source.replace('roof flat', 'wall Conflict { side West north } roof flat'), 'C005')
  reject(source.replace('at (6 m', 'at (3 m'), 'A008')
  reject(source.replace('width 5 m', 'width 1.31 m').replace('frame 60 mm', 'frame 10 mm'), 'W005')
})
