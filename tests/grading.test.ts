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

const polygonExample = readFileSync('examples/terrain-polygon.arq', 'utf8')
const lShape =
  'pad Garden boundary [(2 m,2 m),(8 m,2 m),(8 m,4 m),(4 m,4 m),(4 m,8 m),(2 m,8 m)] level 1 m cut 1 fill 1'
const tri =
  'pad Apron boundary [(2 m,2 m),(8 m,2 m),(2 m,8 m)] level 100 mm slope (10,0) cut 1 fill 1'
const retained = [0, 1, 2].map((n) => ' retain edge ' + n + ' thickness 200 mm').join('')
function checkFaces(src: string) {
  const t = terrain(src),
    mesh = terrainMesh(t, 'proposed')
  let area = 0
  for (const face of mesh.faces) {
    const a = mesh.vertices[face[0]]!,
      b = mesh.vertices[face[1]]!,
      c = mesh.vertices[face[2]]!
    const signed = ((b[0]! - a[0]!) * (c[1]! - a[1]!) - (c[0]! - a[0]!) * (b[1]! - a[1]!)) / 2
    assert.ok(signed > 0)
    area += signed
    const [x, y, z] = [0, 1, 2].map((k) =>
      face.reduce((s, j) => s + (mesh.vertices[j]![k]! * 1000) / 3, 0),
    ) as [number, number, number]
    close(grade(t, x, y)!, z)
  }
  close(area, earthworks(t).existingAreaM2)
}
test('inclined triangular pad has the analytic prism volume in either winding', () => {
  for (const boundary of [tri, tri.replace('(8 m,2 m),(2 m,8 m)', '(2 m,8 m),(8 m,2 m)')]) {
    const src = flat(boundary + retained)
    const g = terrain(src),
      s = terrainReview(model(src))!
    close(s.pads[0]!.footprintM2, 18)
    close(s.fillM3, 5.4)
    close(s.cutM3, 0)
    close(grade(g, 4000, 3000)!, 300)
    close(grade(g, 7000, 7000)!, 0)
    close(s.pads[0]!.walls[1]!.lengthM, Math.sqrt(72))
    checkFaces(src)
  }
})
test('on a slope, separate cut and fill at the zero line even inside the footprint', () => {
  const src = flat(pad.replace('level 1 m', 'level -100 mm slope (10,0)') + walls)
  const t = terrain(src)
  close(earthworks(t).cutM3, 0.1)
  close(earthworks(t).fillM3, 0.1)
  close(grade(t, 5700, 5100)!, 70)
  checkFaces(src)
})
test('concave offset uses the L-shaped footprint, including its reentrant corner', () => {
  for (const shape of [
    lShape,
    lShape.replace(/\[.*\]/, '[(4 m,4 m),(8 m,4 m),(8 m,2 m),(2 m,2 m),(2 m,8 m),(4 m,8 m)]'),
  ]) {
    const src = flat(shape)
    const t = terrain(src),
      s = terrainReview(model(src))!
    close(s.pads[0]!.footprintM2, 20)
    close(grade(t, 7000, 7000)!, 0)
    close(grade(t, 4500, 4500)!, 500)
    close(grade(t, 7000, 3000)!, 1000)
    close(s.pads[0]!.changedM2, 48)
    close(s.fillM3, 20 + 12 + 4 / 3)
    checkFaces(src)
  }
  const insideNotch = 'pad Other at (6 m,6 m) size (1 m,1 m) level 100 mm cut 1 fill 1'
  assert.equal(terrain(flat(lShape + '\n' + insideNotch)).pads!.length, 2)
  assert.equal(
    compile(flat(lShape + '\n' + insideNotch.replace('(6 m,6 m)', '(4.5 m,6 m)'))).success,
    false,
  )
})
test('numbered edge slopes and walls are local to the directed boundary', () => {
  const square =
    'pad Home boundary [(4 m,4 m),(6 m,4 m),(6 m,6 m),(4 m,6 m)] level 1 m cut 1 fill 1 edge 0 cut 3 fill 2'
  const src = flat(square),
    g = terrain(src)
  close(earthworks(g).fillM3, 11)
  close(grade(g, 5000, 3000)!, 500)
  close(grade(g, 5000, 7000)!, 0)
  close(grade(terrain(flat(square.replace('level 1', 'level -1'))), 5000, 2500)!, -500)
  const w = terrain(flat(square + ' retain edge 3 thickness 150 mm'))
  close(grade(w, 3900, 5000)!, 0)
  checkFaces(src)
})
test('reject self intersections, out-of-range vertices, ambiguous slope and wall rules', () => {
  for (const bad of [
    tri.replace('10,0', '101,0'),
    tri.replace('2 m,2 m', '-1 m,2 m'),
    tri.replace('(8 m,2 m)', '(8 m,8 m),(8 m,2 m)'),
    tri + ' edge 3 cut 1 fill 2',
    tri + ' edge 0 cut 0 fill 2',
    tri + retained + ' edge 1 cut 3 fill 1',
    lShape + ' edge 1 cut 1 fill 2',
    lShape + ' retain edge 2 thickness 200 mm',
    tri + '\n' + pad.replace('4 m,4 m', '3 m,3 m'),
  ])
    assert.equal(compile(flat(bad)).success, false, bad)
})
test('polygon source edits preserve multi-line surveys and services; inclination reaches the TIN and IFC', async () => {
  const original = terrain(polygonExample)
  const input = { ...original.pads![0]!, level: -150 }
  const edited = editPad(polygonExample, original, 'House', input)
  const g = terrain(edited)
  assert.deepEqual(g.tin, original.tin)
  assert.deepEqual(g.proposed, original.proposed)
  assert.deepEqual(g.buried, original.buried)
  assert.deepEqual(g.pads![0]!.boundary, input.boundary)
  assert.deepEqual(g.pads![0]!.slope, [1, -0.5])
  close(grade(g, 3000, 4000)!, -145)
  const q = terrainReview(model(polygonExample))!
  close(q.pads[0]!.footprintM2, 61)
  close(q.cutM3, 14.06945956911954)
  close(q.fillM3, 5.903535909981998)
  assert.equal(q.pads[0]!.edge, true)
  checkFaces(polygonExample)
  const ifc = await exportIFC(model(edited))
  assert.match(ifc, /Terrain\/Site\/Pad\/House\/edge5/)
  assert.match(ifc, /Graded TIN/)
  const invalid = polygonExample.replace('250 mm\n    buried', '250 mm buried')
  assert.throws(() => editPad(invalid, terrain(invalid), 'House', null), /Isolate/)
})
test('the specified side ratio is perpendicular to the edge, including on an inclined plane', () => {
  for (const level of [1, -1]) {
    const src = flat(
      pad.replace('level 1 m cut 1 fill 1', 'level ' + level + ' m slope (5,-2) cut 2 fill 2'),
    )
    const t = terrain(src)
    close(grade(t, 6500, 5000)!, grade(t, 6000, 5000)! - level * 250)
    close(grade(t, 3500, 5000)!, grade(t, 4000, 5000)! - level * 250)
    close(grade(t, 5000, 3500)!, grade(t, 5000, 4000)! - level * 250)
    checkFaces(src)
  }
  const concave = terrain(flat(lShape.replace('cut 1', 'slope (5,-2) cut 1')))
  close(grade(concave, 8200, 3000)!, grade(concave, 8000, 3000)! - 200)
  const r = compile(flat(pad.replace('cut 1', 'slope (50,0) cut 2')))
  assert.ok(!r.success && r.diagnostics[0]!.code === 'P073')
})
