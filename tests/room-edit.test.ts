import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile, proposeRoomEdit, Arqon } from '../sdk/index.js'
import { roomTarget } from '../sdk/room-edit.js'
import { point, delta, resize, preview } from '../studio/handles.js'
const studios = readFileSync('examples/components.arq', 'utf8')
const plain =
  'building A { floor F { height 3 m room R { at (-2 m, 30 cm) size (4200 mm, 3 m) } } }'
function getTarget(source: string, key: string) {
  const r = compile(source)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  const target = roomTarget(source, r.model, key)
  assert.ok(target)
  return target
}

test('simultaneous placement and dimension changes preserve literal units and surrounding text', () => {
  const proposal = proposeRoomEdit(plain, 'F.R', { width: 5.125, depth: 2.9, x: 0.3, y: -1.234 })
  assert.equal(
    proposal.source,
    plain.replace('-2 m, 30 cm', '0.3 m, -123.4 cm').replace('4200 mm, 3 m', '5125 mm, 2.9 m'),
  )
  assert.equal(proposal.edits.length, 4)
  assert.equal(proposal.model.floors[0]?.rooms[0]?.x, 0.3)
  assert.deepEqual(proposeRoomEdit(plain, 'F.R', { width: 4.2 }).edits, [])
})
test('new overrides are local to the intended instance, with no change to self expressions', () => {
  const r = Arqon.proposeRoomEdit(studios, 'Ground.West', { width: 4.5, depth: 3.75 })
  assert.equal(
    r.source,
    studios.replace('at (0 m, 0 m) }', 'at (0 m, 0 m) width 4.5 m depth 3.75 m }'),
  )
  const windows = r.model.floors[0]!.walls.flatMap((w) => w.openings).filter(
    (o) => o.kind === 'window',
  )
  assert.equal(windows.find((w) => w.id === 'West_View')?.width, 3.3)
  assert.equal(windows.find((w) => w.id === 'East_View')?.width, 3.8)
  const edited = proposeRoomEdit(r.source, 'Ground.West', { width: 5 })
  assert.equal(edited.source, r.source.replace('width 4.5 m', 'width 5 m'))
})
test('comments, multiline overrides and floor-qualified lookups are preserved', () => {
  const text = studios
    .replace('width 5 m }', 'width 5 m // keep width 5 m\n    }')
    .replace(
      'roof flat thickness 200 mm',
      '} floor Upstairs { height 3 m instance East of Studio { at (6 m,0 m) }',
    )
    .replaceAll('\n', '\r\n')
  const r = proposeRoomEdit(text, 'Ground.East', { width: 5.25, depth: 4 })
  assert.ok(r.source.includes('width 5.25 m // keep width 5 m'))
  assert.doesNotMatch(r.source, /(?<!\r)\n/)
  assert.equal(r.model.floors[1]!.rooms[0]?.width, 4)
  assert.equal(r.model.floors[0]!.rooms[1]?.depth, 4)
})
test('rejects invalid numbers, missing elements, polygon edits, collisions and openings that no longer fit', () => {
  for (const value of [0, -1, Infinity, NaN, 1.00001, 100001])
    assert.throws(() => proposeRoomEdit(plain, 'F.R', { width: value }))
  assert.throws(() => proposeRoomEdit(studios, 'Ground.East', { x: 3 }), /A008/)
  assert.throws(() => proposeRoomEdit(studios, 'Ground.East', { width: 1 }), /W005|D002/)
  assert.throws(() => proposeRoomEdit(plain, 'F.Missing', { x: 3 }), /rectangular/)
  assert.throws(
    () =>
      proposeRoomEdit(readFileSync('examples/materials.arq', 'utf8'), 'Ground.LivingKitchen', {
        depth: 2,
      }),
    /rectangular/,
  )
  assert.throws(() => proposeRoomEdit('broken', 'F.R', { x: 2 }), /Expected/)
})
test('expression fields and anchors stay linked while independent fields remain editable', () => {
  const text = studios.replace('at (6 m, 0 m) width 5 m', 'at west West width West.width + 1 m')
  const t = getTarget(text, 'Ground.East')
  assert.equal(t.slots.x, undefined)
  assert.equal(t.slots.width, undefined)
  assert.throws(() => proposeRoomEdit(text, 'Ground.East', { width: 6 }), /linked/)
  assert.throws(() => proposeRoomEdit(text, 'Ground.East', { x: 5 }), /linked/)
  assert.ok(
    proposeRoomEdit(text, 'Ground.East', { depth: 4 }).source.includes(
      'width West.width + 1 m depth 4 m',
    ),
  )
  const calculated = plain.replace('4200 mm', '(2 m + 2 m)').replace('30 cm', '(1 m / 2)')
  assert.throws(() => proposeRoomEdit(calculated, 'F.R', { width: 6 }), /linked/)
  assert.ok(proposeRoomEdit(calculated, 'F.R', { depth: 4 }).source.includes('(2 m + 2 m), 4 m'))
})
test('orthographic pointer deltas invert rotated views and reject edge-on projections', () => {
  const p = { origin: { x: 5, y: 2 }, east: { x: 36, y: -12 }, north: { x: -7, y: -21 } }
  const moved = point(p, 2, -3)
  assert.deepEqual(delta(p, { x: moved.x - 5, y: moved.y - 2 }), { x: 2, y: -3 })
  assert.equal(delta({ ...p, north: p.east }, moved), undefined)
  const t = getTarget(studios.replace('at (6 m, 0 m)', 'at west West'), 'Ground.East')
  const changes = resize(t, 'width', { x: -0.674, y: 1 }, 0.1)
  assert.equal(changes.width, 5.7)
  assert.equal(preview(t, changes).x, -5.7)
  assert.equal(resize(t, 'width', { x: -0.674, y: 1 }, 0.01).width, 5.67)
})
test('drag snapping preserves off-grid positions on the untouched axis', () => {
  const t = getTarget(plain.replace('30 cm', '31.5 cm'), 'F.R')
  assert.deepEqual(resize(t, 'move', { x: 0.22, y: 0 }, 0.1), { x: -1.8, y: 0.315 })
})

import { snapWall } from '../studio/handles.js'
test('wall snap ranks corners, projections and axis guides in screen pixels', () => {
  const plane = { origin: { x: 100, y: 50 }, east: { x: 0, y: 100 }, north: { x: -100, y: 0 } }
  const paths: [number, number][][] = [
    [
      [0, 0],
      [2, 2],
    ],
  ]
  assert.deepEqual(snapWall(plane, [0.02, 0.04], paths), { xy: [0, 0], mode: 'vertex' })
  assert.deepEqual(snapWall(plane, [0.95, 1.05], paths), { xy: [1, 1], mode: 'wall' })
  assert.deepEqual(snapWall(plane, [2.05, 4], paths), { xy: [2, 4], mode: 'axis' })
  assert.equal(snapWall(plane, [0.02, 0.04], paths, 0).mode, 'grid')
})
