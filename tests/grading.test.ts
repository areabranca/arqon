import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile, terrainReview, billOfQuantities } from '../sdk/index.js'
import { grade, grading, stations, terrainMesh, earthworks } from '../sdk/terrain-grid.js'
import { editPad } from '../sdk/grading-edit.js'
import { exportIFC } from '../sdk/ifc.js'

const example = readFileSync('examples/terrain-grading.arq', 'utf8')
const pad = 'pad Home at (4 m,4 m) size (2 m,2 m) level 1 m cut 1 fill 1'
const walls = ['west', 'north', 'east', 'south']
  .map((s) => ' retain ' + s + ' thickness 200 mm')
  .join('')
const axes = 'x [0 m,10 m] y [0 m,10 m]'
function flat(design: string, kind = 'tin') {
  return (
    example.slice(0, example.indexOf('    tin {')) +
    [
      kind === 'tin' ? '' : axes,
      kind === 'grid'
        ? ''
        : 'tin { points [(0 m,0 m),(10 m,0 m),(10 m,10 m),(0 m,10 m)] faces [(0,1,2),(0,2,3)] }',
      'existing [0 m,0 m,0 m,0 m]',
      'proposed [0 m,0 m,0 m,0 m]',
      design,
      'buried Pipe water diameter 100 mm path [(1 m,5 m,-2 m),(9 m,5 m,-2 m)]',
      '}',
      '}',
    ].join('\n')
  )
}
function model(source: string) {
  const r = compile(source)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return r.model
}
const terrain = (src: string) => model(src).routingMm!.terrain!
function close(n: number, value: number) {
  assert.ok(Math.abs(value - n) < 1e-8, n + ' vs ' + value)
}
test('a square frustum integrates exactly inside coarse faces on TIN, grid and mixed surfaces', () => {
  for (const kind of ['tin', 'grid', 'mixed'])
    for (const sign of [-1, 1]) {
      const src = flat(pad.replace('level 1', 'level ' + sign), kind)
      const m = model(src),
        g = m.routingMm!.terrain!
      const s = terrainReview(m)!
      close(s.areaM2, 100)
      close(s.fillM3, sign === 1 ? 28 / 3 : 0)
      close(s.cutM3, sign === -1 ? 28 / 3 : 0)
      close(s.pads[0]!.changedM2, 16)
      assert.equal(s.pads[0]!.edge, false)
      close(grade(g, 5000, 5000)!, 1000 * sign)
      close(grade(g, 3500, 3500)!, 500 * sign)
      close(grade(g, 3500, 3500, 'existing')!, 0)
      const pts = stations(g, [1000, 5000, 0], [9000, 5000, 0])
      for (const x of [3000, 4000, 6000, 7000])
        assert.ok(pts.some((p) => Math.abs(p[0] - x) < 1e-6))
      close(s.runs[0]!.worst!.cover!, sign === 1 ? 1950 : 950)
      assert.deepEqual(terrainMesh(g, 'existing'), terrainMesh(terrain(flat('', kind)), 'existing'))
    }
})
test('vertical sides measure exposed profiles separately from earthwork and bound the platform', async () => {
  const m = model(flat(pad + walls)),
    g = m.routingMm!.terrain!
  const s = terrainReview(m)!
  close(s.fillM3, 4)
  close(s.pads[0]!.changedM2, 4)
  for (const w of s.pads[0]!.walls) {
    close(w.areaM2, 2)
    close(w.volumeM3, 0.4)
    close(w.maxHeightM, 1)
    close(w.lengthM, 2)
  }
  close(grade(g, 4000, 5000)!, 1000)
  close(grade(g, 4000, 5000, 'proposed', true)!, 0)
  close(grade(g, 3999, 5000)!, 0)
  close(
    billOfQuantities(m)
      .filter((r) => r.item === 'pad_wall')
      .reduce((n, r) => n + r.quantity, 0),
    1.6,
  )
  const ifc = await exportIFC(m)
  assert.match(ifc, /IFCWALL\(.*Terrain\/Site\/Pad\/Home\/west.*USERDEFINED/)
  assert.match(ifc, /Graded TIN/)
  for (const wall of grading(g)!.pads[0]!.walls)
    for (const mesh of wall.pieces) {
      const edges = new Set<string>()
      for (const f of mesh.faces)
        for (let k = 0; k < 3; k++) {
          const a = f[k],
            b = f[(k + 1) % 3]
          if (!edges.delete(b + '/' + a)) edges.add(a + '/' + b)
        }
      assert.equal(edges.size, 0)
    }
})
test('slopes stop against one wall and return at each end', () => {
  const s = terrainReview(model(flat(pad + ' retain west thickness 250 mm')))!
  const w = s.pads[0]!.walls[0]!
  close(w.lengthM, 4)
  close(w.areaM2, 3)
  close(w.volumeM3, 0.75)
  close(s.fillM3, 4 + 3 + 2 / 3)
})
test('graded triangles agree with design elevations, survey and quantities after serialization', () => {
  const m = JSON.parse(JSON.stringify(model(example)))
  const g = m.routingMm.terrain
  const q = earthworks(g)
  close(q.cutM3, 11.783856777493606)
  close(q.fillM3, 3.41625)
  close(q.areaM2, 168)
  const mesh = terrainMesh(g, 'proposed')
  for (const face of mesh.faces) {
    const [x, y, z] = [0, 1, 2].map((k) =>
      face.reduce((s, i) => s + (mesh.vertices[i]![k]! * 1000) / 3, 0),
    ) as [number, number, number]
    close(grade(g, x, y)!, z)
  }
  const pregraded = flat(pad).replace('proposed [0 m,0 m,0 m,0 m]', 'proposed [1 m,1 m,1 m,1 m]')
  const s = terrainReview(model(pregraded))!
  close(s.fillM3, 100)
  close(s.pads[0]!.fillM3, 0)
})
test('no extrapolation or double counting across conflicting designs', () => {
  for (const design of [
    pad.replace('4 m', '-1 m'),
    pad.replace('cut 1', 'cut 0'),
    pad.replace('2 m', '0 mm'),
    pad + walls + ' retain west thickness 200 mm',
    pad + '\n' + pad.replace('Home', 'Other'),
    pad + '\n' + pad.replace('Home', 'Other').replace('4 m', '7 m'),
  ]) {
    const r = compile(flat(design))
    assert.ok(
      !r.success && r.diagnostics[0]!.code === 'P073',
      design + JSON.stringify(r.diagnostics),
    )
  }
  const r = compile(flat(pad, 'mixed').replace('x [0 m', 'x [-1 m'))
  assert.ok(!r.success && r.diagnostics[0]!.code === 'P073')
  const q = terrainReview(model(flat(pad.replace('fill 1', 'fill 6'))))!
  assert.equal(q.pads[0]!.edge, true)
  close(q.areaM2, 100)
  const two = terrainReview(
    model(
      flat(pad.replace('4 m', '2 m') + '\n' + pad.replace('Home', 'Other').replace('4 m', '7 m')),
    ),
  )!
  close(two.fillM3, 56 / 3)
})
test('Studio source edits preserve comments, the base proposal, TIN and services', () => {
  const s = flat(pad + ' // keep'),
    g = terrain(s)
  const input = { ...g.pads![0]!, level: -500 }
  const edited = editPad(s, g, 'Home', input)
  const g2 = terrain(edited)
  assert.match(edited, /fill 1 \/\/ keep/)
  assert.deepEqual(g2.buried, g.buried)
  assert.deepEqual(g2.tin, g.tin)
  assert.deepEqual(g2.proposed, g.proposed)
  assert.equal(g2.pads![0]!.level, -500)
  const removed = editPad(edited, g2, 'Home', null)
  assert.match(removed, /\/\/ keep/)
  assert.ok(!terrain(removed).pads?.length)
  assert.equal(terrain(editPad(removed, terrain(removed), '', input)).pads![0]!.level, -500)
  assert.throws(() => editPad(s.replace(' // keep\n', ' '), g, 'Home', null), /Isolate/)
})
test('a change to a deserialized pad invalidates its mesh and volume together', () => {
  const g = terrain(flat(pad))
  close(earthworks(g).fillM3, 28 / 3)
  g.pads![0]!.level = -1000
  close(earthworks(g).cutM3, 28 / 3)
  close(earthworks(g).fillM3, 0)
  close(Math.min(...terrainMesh(g, 'proposed').vertices.map((p) => p[2])), -1)
})
test('a slope cannot override a neighbouring pad that already lies at the ungraded level', () => {
  const low = pad.replace('Home', 'Low').replace('level 1 m', 'level 0 m').replace('4 m', '6.5 m')
  for (const design of [
    [pad, low],
    [low, pad],
  ]) {
    const r = compile(flat(design.join('\n')))
    assert.ok(!r.success && r.diagnostics[0]!.code === 'P073')
  }
})
