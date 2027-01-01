import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile, terrainReview, billOfQuantities, foundationEarthworks } from '../sdk/index.js'
import { grade, grading, stations, terrainMesh, earthworks } from '../sdk/terrain-grid.js'
import { editPad, editExcavation } from '../sdk/grading-edit.js'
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
    lShape + ' edge 1 cut 1 fill 2 edge 1 cut 2 fill 3',
    lShape + ' retain edge 2 thickness 200 mm heights (-10 mm,0 mm)',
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

const multiExample = readFileSync('examples/terrain-multislope.arq', 'utf8')
test('vertex levels give exact signed triangular volumes for every starting corner and winding', () => {
  const ring = ['(2 m,2 m)', '(8 m,2 m)', '(8 m,8 m)', '(2 m,8 m)']
  const levels = [0, 1000, 0, -500]
  for (const order of [
    [0, 1, 2, 3],
    [1, 2, 3, 0],
    [2, 1, 0, 3],
    [3, 2, 1, 0],
  ]) {
    const src = flat(
      'pad Patio boundary [' +
        order.map((i) => ring[i]) +
        '] levels [' +
        order.map((i) => levels[i] + ' mm') +
        '] cut 1 fill 1' +
        retained +
        ' retain edge 3 thickness 200 mm',
    )
    const g = terrain(src),
      q = terrainReview(model(src))!
    // The diagonal is (2,2) to (8,8). Each half has area 18 and two zero heights.
    close(q.cutM3, 3)
    close(q.fillM3, 6)
    close(grade(g, 5000, 5000)!, 0)
    close(grade(g, 6000, 4000)!, 1000 / 3)
    close(grade(g, 4000, 6000)!, -500 / 3)
    close(grade(g, 8000, 2000, 'existing')!, 0)
    close(q.pads[0]!.changedM2, 36)
    assert.equal(q.pads[0]!.slope, null)
    assert.equal(q.pads[0]!.faces!.length, 2)
    close(
      q.pads[0]!.walls.reduce((s, w) => s + w.areaM2, 0),
      9,
    )
    checkFaces(src)
  }
})
test('re-entrant sides accept independent normal cut and fill slopes on planar and faceted pads', () => {
  for (const level of [1, -1])
    for (const kind of ['grid', 'tin', 'mixed'])
      for (const single of [true, false]) {
        const z = level + ' m'
        const design = lShape.replace(
          'level 1 m',
          single ? 'level ' + z : 'levels [' + Array(6).fill(z) + ']',
        )
        const src = flat(design + ' edge 2 cut 3 fill 2 edge 3 cut 2 fill 0.5', kind)
        const g = terrain(src)
        close(grade(g, 7000, 4500)!, level > 0 ? 750 : -1000 + 500 / 3)
        close(grade(g, 4250, 7000)!, level > 0 ? 500 : -875)
        close(grade(g, 6000, 6000)!, level > 0 ? 0 : -1000 / 3)
        close(grade(g, 3000, 3000)!, level * 1000)
        checkFaces(src)
      }
})
test('concave multi-slope pad preserves survey, all XYZ corners and the specified edge profile', () => {
  const g = terrain(multiExample),
    q = terrainReview(model(multiExample))!,
    p = q.pads[0]!
  assert.equal(p.faces!.length, 4)
  assert.deepEqual(p.vertexLevels, [-100, -70, -130, -40, -110, -90])
  for (const [x, y, z] of p.boundary) close(grade(g, x, y)!, z)
  close(grade(g, 3000, -1500)!, -100)
  close(grade(g, 2900, -1500)!, -60)
  close(grade(g, 1500, -1100)!, 15)
  close(q.cutM3, 13.855684372433343)
  close(q.fillM3, 4.376673436498749)
  close(p.footprintM2, 61)
  assert.deepEqual(g.tin, terrain(polygonExample).tin)
  checkFaces(multiExample)
})
test('reject missing, mixed, contradictory or extra pad levels before changing the model', () => {
  for (const invalid of [
    lShape.replace('level 1 m', 'levels [0 m,1 m]'),
    tri.replace('level 100 mm', 'levels [0 m,1 m,2 m]'),
    tri.replace('slope (10,0)', 'levels [0 m,1 m,2 m]'),
    tri.replace('level 100 mm slope (10,0)', 'levels [0 m,1 m,2 m,3 m]'),
    pad.replace('level 1 m', 'levels [0 m,0 m,0 m,0 m]'),
    lShape.replace('level 1 m', 'levels [0 m,0 m,0 m,0 m,0 m,0 m] level 1 m'),
    lShape.replace('level 1 m', 'levels [0 m,0 m,0 m,0 m,10 m,0 m]') + ' edge 2 cut 10 fill 10',
  ])
    assert.equal(compile(flat(invalid)).success, false, invalid)
  const g = terrain(multiExample),
    p = g.pads![0]!
  assert.throws(
    () => editPad(multiExample, g, p.id, { ...p, vertexLevels: [42] }),
    /one local level/,
  )
})

test('a change in level along a straight side keeps its own Z, side treatments and wall quantities', () => {
  const shape =
    'pad Court boundary [(2 m,2 m),(5 m,2 m),(8 m,2 m),(8 m,8 m),(2 m,8 m)] levels [0 m,0.6 m,0 m,0 m,0 m] cut 1 fill 1'
  const slopes = flat(shape + ' edge 0 cut 1 fill 2 edge 1 cut 1 fill 0.5')
  const g = terrain(slopes)
  close(grade(g, 5000, 2000)!, 600)
  close(grade(g, 3500, 1900)!, 250)
  close(grade(g, 6500, 1900)!, 100)
  checkFaces(slopes)
  const one = shape + ' retain edge 0 thickness 200 mm'
  checkFaces(flat(one))
  const both = flat(one + ' retain edge 1 thickness 300 mm')
  const walls = terrainReview(model(both))!.pads[0]!.walls
  for (const w of walls) {
    close(w.lengthM, 3)
    close(w.areaM2, 0.9)
  }
  checkFaces(both)
  for (const x of ['9 m', '2 m', '8 m'])
    assert.equal(compile(flat(shape.replace('5 m', x))).success, false)
  assert.equal(compile(flat(shape.replace(/levels \[.*?\]/, 'level 1 m'))).success, false)
})

const wallExample = readFileSync('examples/terrain-walls.arq', 'utf8')
const inset = ' retain edge 2 thickness 200 mm'
test('a finite retaining edge follows adjacent slopes in the notch and leaves the other arm intact', () => {
  for (const kind of ['tin', 'grid', 'mixed'])
    for (const sign of [1, -1]) {
      const src = flat(lShape.replace('level 1 m', 'level ' + sign + ' m') + inset, kind)
      const g = terrain(src),
        q = terrainReview(model(src))!,
        w = q.pads[0]!.walls[0]!
      close(grade(g, 3000, 6000)!, 1000 * sign)
      close(grade(g, 6000, 4000)!, 1000 * sign)
      close(grade(g, 6000, 4001)!, 0)
      close(grade(g, 4500, 4000, 'proposed', true)!, sign === 1 ? 500 : -1000)
      close(grade(g, 6000, 4000, 'proposed', true)!, sign === 1 ? 0 : -1000)
      close(w.lengthM, 4)
      close(w.returnLengthM, 0)
      close(w.areaM2, 3)
      close(w.volumeM3, 0.6)
      close(w.maxHeightM, 1)
      close(q.fillM3, sign === 1 ? 32 : 0)
      close(q.cutM3, sign === 1 ? 0 : 32)
      checkFaces(src)
    }
})
test('directed minimum heights cross the ground difference without changing the graded surface', () => {
  const base = flat(lShape + inset)
  const src = flat(lShape + inset + ' heights (500 mm,1500 mm)')
  const q = terrainReview(model(src))!,
    w = q.pads[0]!.walls[0]!
  assert.deepEqual(terrainMesh(terrain(base), 'proposed'), terrainMesh(terrain(src), 'proposed'))
  close(w.areaM2, 25 / 6)
  close(w.volumeM3, 5 / 6)
  close(w.maxHeightM, 1.5)
  close(w.profile[0]!.topM, 1.5)
  close(w.profile.at(-1)!.topM, 2.5)
  assert.ok(w.profile.some((p) => Math.abs(p.distanceM - 2 / 3) < 1e-8))
  const reversed = lShape.replace(
    /\[.*\]/,
    '[(2 m,8 m),(4 m,8 m),(4 m,4 m),(8 m,4 m),(8 m,2 m),(2 m,2 m)]',
  )
  const flipped = flat(reversed + inset + ' heights (1.5 m,0.5 m)')
  const other = terrainReview(model(flipped))!
  close(other.fillM3, q.fillM3)
  close(other.pads[0]!.walls[0]!.volumeM3, w.volumeM3)
  checkFaces(flipped)
})
test('automatic toe and crown switch across a cut/fill transition and a zero-height end stays closed', () => {
  const design =
    pad.replace('level 1 m', 'level -200 mm slope (20,0)') +
    walls.replace('south thickness 200 mm', 'south thickness 200 mm heights (0 mm,100 mm)')
  const w = terrainReview(model(flat(design)))!.pads[0]!.walls.find((w) => w.side === 'south')!
  assert.ok(
    w.profile.some((p) => Math.abs(p.distanceM - 1) < 1e-8 && Math.abs(p.topM - 0.05) < 1e-8),
  )
  const flatPad = pad.replace('level 1 m', 'level 0 m')
  const level = flat(flatPad + ' retain north thickness 250 mm heights (0 m,1 m)')
  const r = terrainReview(model(level))!,
    wall = r.pads[0]!.walls[0]!
  close(r.cutM3 + r.fillM3, 0)
  close(wall.lengthM, 2)
  close(wall.areaM2, 1)
  close(wall.volumeM3, 0.25)
  const none = terrainReview(model(flat(flatPad + ' retain north thickness 250 mm')))!
  close(none.pads[0]!.walls[0]!.volumeM3, 0)
  for (const h of ['(-1 mm,0 m)', '(1 m)', '(1 m,2 m,3 m)', '(1,2)', '(0 m,1 m) heights (0 m,2 m)'])
    assert.equal(compile(flat(lShape + inset + ' heights ' + h)).success, false)
})
test('adjacent re-entrant walls have mitred closed solids and net quantities', async () => {
  const all =
    lShape + [0, 1, 2, 3, 4, 5].map((i) => ' retain edge ' + i + ' thickness 200 mm').join('')
  const m = model(flat(all)),
    q = terrainReview(m)!
  close(q.fillM3, 20)
  close(
    q.pads[0]!.walls.reduce((sum, w) => sum + w.volumeM3, 0),
    24 * 0.2 - 0.2 * 0.2,
  )
  close(
    billOfQuantities(m)
      .filter((r) => r.item === 'pad_wall')
      .reduce((n, r) => n + r.quantity, 0),
    4.76,
  )
  for (const src of [flat(all), wallExample, flat(lShape + inset)]) {
    for (const w of grading(terrain(src))!.pads[0]!.walls) {
      let volume = 0
      for (const mesh of w.pieces) {
        const open = new Set<string>()
        for (const [i, j, k] of mesh.faces) {
          for (const [a, b] of [
            [i, j],
            [j, k],
            [k, i],
          ]) {
            assert.notEqual(a, b)
            if (!open.delete(b + '/' + a)) open.add(a + '/' + b)
          }
          const [a, b, c] = mesh.vertices[i]!,
            [d, e, f] = mesh.vertices[j]!,
            [g, h, kz] = mesh.vertices[k]!
          volume += (a * (e * kz - f * h) + b * (f * g - d * kz) + c * (d * h - e * g)) / 6
        }
        assert.equal(open.size, 0)
      }
      close(volume, w.volumeM3)
    }
    checkFaces(src)
  }
  const ifc = await exportIFC(model(wallExample))
  assert.match(ifc, /Terrain\/Site\/Pad\/House\/edge0/)
  assert.match(ifc, /MinHeightEnd/)
})

test('two separated walls on a common line do not join across an open courtyard', () => {
  const shape =
    'pad Court boundary [(2 m,2 m),(8 m,2 m),(8 m,8 m),(6 m,8 m),(6 m,4 m),(4 m,4 m),(4 m,8 m),(2 m,8 m)] level 1 m cut 1 fill 1'
  const src = flat(shape + ' retain edge 2 thickness 200 mm retain edge 6 thickness 200 mm')
  const g = terrain(src)
  for (const w of terrainReview(model(src))!.pads[0]!.walls) {
    close(w.returnLengthM, 0)
    close(w.lengthM, 2)
  }
  close(grade(g, 4500, 8100)!, 500)
  close(grade(g, 3000, 8001)!, 0)
  checkFaces(src)
})

const wallDetails = readFileSync('examples/terrain-wall-details.arq', 'utf8')
const detail =
  ' footing (800 mm,300 mm) inset 200 mm embed 300 mm membrane outside thickness 4 mm drain outside diameter 100 mm gravel 75 mm fall 1 geotextile'
const detailedPad = pad + walls.replace('west thickness 200 mm', 'west thickness 200 mm' + detail)
test('strip footing, stem, membrane and pitched pipe are independent of pad earthworks', () => {
  for (const kind of ['grid', 'tin', 'mixed']) {
    const src = flat(detailedPad, kind)
    const m = model(src)
    const g = m.routingMm!.terrain!
    const wall = terrainReview(m)!.pads[0]!.walls[0]!,
      q = wall.construction!
    assert.deepEqual(
      terrainMesh(g, 'proposed'),
      terrainMesh(terrain(flat(pad + walls, kind)), 'proposed'),
    )
    close(q.footingTopM!, -0.3)
    close(q.footingM3, 0.8 * 0.3 * 2)
    close(q.embeddedM3, 0.2 * 0.3 * 2)
    close(wall.volumeM3, 0.2 * 1.3 * 2)
    close(q.membraneM2, 2 * 1.3)
    close(q.membraneM3, q.membraneM2 * 0.004)
    close(q.drainM, Math.hypot(2, 0.02))
    close(q.drainStartM![0], 4 - 0.2 - 0.004 - 0.125)
    close(q.drainStartM![2] - q.drainEndM![2], 0.02)
    close(q.gravelM3, (0.25 ** 2 - Math.PI * 0.05 ** 2) * q.drainM)
    close(q.fabricM2, 4 * 0.25 * q.drainM)
    assert.ok(
      q.issues.includes('drain-face') &&
        q.issues.includes('membrane-face') &&
        q.issues.includes('outlet'),
    )
    for (const [item, quantity] of [
      ['pad_wall', 1.72],
      ['pad_footing', 0.48],
      ['pad_membrane', 2.6],
      ['pad_drain', 2],
      ['drain_gravel', 0.109],
      ['geotextile', 2],
    ] as const)
      close(billOfQuantities(m).find((r) => r.item === item)!.quantity, quantity)
    checkFaces(src)
  }
})
test('corner trim, offset drain cover and wall detail geometry agree with net measures', () => {
  const g = terrain(wallDetails),
    study = grading(g)!.pads[0]!
  const [a, b] = study.walls.map((w) => w.construction!)
  close(
    billOfQuantities(model(wallDetails)).find((row) => row.item === 'pad_footing')!.quantity,
    0.888,
  )
  close(a!.footingM3 + b!.footingM3, (3 * 0.85 + 0.8 - 0.65 * 0.6) * 0.3)
  close(a!.minCoverM!, 0.4162749934379999)
  close(b!.minCoverM!, 0.18004783239591143)
  assert.deepEqual(a!.issues, ['outlet'])
  assert.deepEqual(b!.issues, ['outlet', 'cover'])
  assert.ok(b!.drainStartM![2] < b!.drainEndM![2])
  assert.deepEqual(terrainMesh(g, 'proposed'), terrainMesh(terrain(wallExample), 'proposed'))
  for (const w of study.walls.slice(0, 2)) {
    const q = w.construction!
    for (const [name, target] of [
      ['footing', q.footingM3],
      ['membrane', q.membraneM3],
      ['wall', w.volumeM3],
      ['drain', 0.25 ** 2 * q.drainM],
    ] as const) {
      const parts =
        name === 'wall'
          ? w.pieces
          : name === 'drain'
            ? [...w.layers.drain, ...w.layers.gravel]
            : w.layers[name]
      let v = 0
      for (const mesh of parts) {
        const open = new Set<string>()
        for (const [i, j, k] of mesh.faces) {
          for (const [a, b] of [
            [i, j],
            [j, k],
            [k, i],
          ]) {
            assert.notEqual(a, b)
            if (!open.delete(b + '/' + a)) open.add(a + '/' + b)
          }
          const [a, b, c] = mesh.vertices[i]!,
            [d, e, f] = mesh.vertices[j]!,
            [g, h, kz] = mesh.vertices[k]!
          v += (a * (e * kz - f * h) + b * (f * g - d * kz) + c * (d * h - e * g)) / 6
        }
        assert.equal(open.size, 0)
      }
      close(v, target)
    }
  }
})
test('drain fall direction, open ends, cover, optional gravel and missing survey remain explicit', () => {
  const review = (src: string) => terrainReview(model(flat(src)))!.pads[0]!.walls[0]!.construction!
  const bare = review(
    detailedPad.replace(detail, ' drain inside diameter 100 mm gravel 0 mm fall 0'),
  )
  // The open ends coincide with the two adjoining walls. The service
  // check uses the lower surface at each discontinuity.
  assert.deepEqual(bare.issues, ['outlet', 'fall', 'exposed'])
  close(bare.minCoverM!, -0.1)
  close(bare.drainM, 2)
  close(bare.gravelM3 + bare.fabricM2 + bare.embeddedM3, 0)
  assert.equal(bare.footingTopM, null)
  const reversed = review(detailedPad.replace('fall 1', 'fall -1'))
  close(reversed.drainEndM![2] - reversed.drainStartM![2], 0.02)
  assert.ok(review(detailedPad.replace('embed 300 mm', 'embed 0 mm')).issues.includes('exposed'))
  assert.ok(review(detailedPad.replace('(4 m,4 m)', '(0 m,4 m)')).issues.includes('outside'))
  const returned = review(pad + ' retain west thickness 250 mm' + detail)
  close(returned.footingM3, 4 * 0.8 * 0.3)
})
test('reject invalid retaining construction and details without a solid host', () => {
  for (const [before, after] of [
    ['800 mm', '100 mm'],
    ['300 mm', '0 mm'],
    ['inset 200 mm', 'inset 700 mm'],
    ['embed 300 mm', 'embed -1 mm'],
    ['outside thickness 4 mm', 'west thickness 4 mm'],
    ['thickness 4 mm', 'thickness 0 mm'],
    ['diameter 100 mm', 'diameter -1 mm'],
    ['gravel 75 mm', 'gravel 0 mm'],
    ['fall 1', 'fall -101'],
    ['level 1 m', 'level 0 m'],
  ] as const)
    assert.equal(compile(flat(detailedPad.replace(before, after))).success, false, after)
})

const excavationExample = readFileSync('examples/terrain-excavation.arq', 'utf8')
const seatPad =
  pad.replace('level 1 m', 'level 0 m') +
  ' retain west thickness 200 mm heights (1 m,1 m) footing (800 mm,300 mm) inset 200 mm embed 300 mm'
const seatDrain = ' drain outside diameter 100 mm gravel 75 mm fall 0'

test('working clearances and contained trenches give analytical excavation and backfill', () => {
  for (const kind of ['grid', 'tin', 'mixed']) {
    const src = flat(seatPad + seatDrain, kind)
    const m = model(src)
    const s = terrainReview(m)!
    close(s.cutM3, 0)
    close(s.fillM3, 0)
    const a = s.excavation!
    close(a.footingM3, 2 * 0.8 * 0.6)
    close(a.trenchM3, 2 * 0.25 * 0.3)
    close(a.overlapM3, a.trenchM3)
    close(a.excavationM3, a.footingM3)
    close(a.occupiedM3, 2 * (0.8 * 0.3 + 0.2 * 0.3 + 0.25 ** 2))
    close(a.backfillM3, 0.235)
    const next = editExcavation(src, m.routingMm!.terrain!, [100, 100, 50])
    const wide = model(next)
    const b = terrainReview(wide)!.excavation!
    close(b.excavationM3, 2.2 * 1 * 0.65)
    close(b.backfillM3, 0.705)
    close(b.trenchM3, 2.2 * 0.45 * 0.35)
    close(b.overlapM3, b.trenchM3)
    close(b.occupiedM3, a.occupiedM3)
    assert.equal(b.outside, false)
    const bill = billOfQuantities(wide)
    close(bill.find((r) => r.item === 'site_excavation')!.quantity, 1.43)
    close(bill.find((r) => r.item === 'site_backfill')!.quantity, 0.705)
    assert.deepEqual(
      terrainMesh(wide.routingMm!.terrain!, 'proposed'),
      terrainMesh(m.routingMm!.terrain!, 'proposed'),
    )
  }
})
test('overlapping corners, triple intersections, solids and displayed volumes share geometry', () => {
  const m = model(excavationExample)
  const { report, excavation, shared, backfill } = foundationEarthworks(m)!
  const signed = (mesh: typeof excavation) =>
    mesh.faces.reduce((sum, f) => {
      const a = mesh.vertices[f[0]]!,
        b = mesh.vertices[f[1]]!,
        c = mesh.vertices[f[2]]!
      return (
        sum +
        (a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) +
          a[1]! * (b[2]! * c[0]! - b[0]! * c[2]!) +
          a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)) /
          6
      )
    }, 0)
  close(signed(excavation), report.excavationM3)
  close(signed(backfill), report.backfillM3)
  close(signed(shared), report.overlapM3)
  close(report.excavationM3 + report.overlapM3, report.footingM3 + report.trenchM3)
  close(report.backfillM3 + report.occupiedM3, report.excavationM3)
  assert.equal(report.sources.length, 4)
  assert.ok(report.overlapM3 > report.trenchM3)
  assert.equal(JSON.stringify(terrainReview(m)!.excavation).includes('vertices'), false)
  m.routingMm!.terrain!.pads![0]!.walls.reverse()
  const reversed = foundationEarthworks(m)!.report
  close(reversed.excavationM3, report.excavationM3)
  close(reversed.backfillM3, report.backfillM3)
  m.routingMm!.terrain!.excavation = [0, 0, 0]
  assert.ok(foundationEarthworks(m)!.report.excavationM3 < report.excavationM3)
})
test('temporary cuts stop at daylight and survey edge and do not infer cuts from a pad alone', () => {
  assert.equal(foundationEarthworks(model(flat(pad))), null)
  const g = model(flat('excavation (5 m,0 m,0 m) ' + seatPad))
  const e = terrainReview(g)!.excavation!
  assert.equal(e.outside, true)
  close(e.sources[0]!.surveyedM2, 9.2 * 10)
  close(e.excavationM3, 9.2 * 10 * 0.6)
  const src = flat(
    seatPad.replace('embed 300 mm', 'embed 0 mm').replace('inset 200 mm', 'inset 0 mm'),
  )
  const daylight = model(src.replace('proposed [0 m,0 m,0 m,0 m]', 'proposed [-4 m,6 m,6 m,-4 m]'))
  close(terrainReview(daylight)!.excavation!.excavationM3, 0.3 * 0.3)
})
test('strip and pad foundations with perimeter drains use terrain coordinates and surface clipping', () => {
  const src = readFileSync('examples/terrain.arq', 'utf8')
  const m = model(src)
  const q = foundationEarthworks(m)!.report
  close(q.footingM3, 0.6 * 6 * 1.2)
  assert.equal(q.sources.length, 4)
  assert.ok(q.overlapM3 > 0 && q.backfillM3 > 0)
  const f = m.routingMm!.foundations![0]!
  f.members.find((v) => v.kind === 'strip')!.kind = 'pad'
  close(foundationEarthworks(m)!.report.footingM3, q.footingM3)
  const g = m.routingMm!.terrain!
  g.excavation = [0, 2000, 0]
  assert.equal(foundationEarthworks(m)!.report.outside, true)
})
test('excavation writer preserves all other declarations, line endings and trailing comments', () => {
  const src = flat(seatPad)
    .replace('proposed [0 m,0 m,0 m,0 m]', 'proposed [0 m,0 m,0 m,0 m] // excavation (ignore)')
    .replaceAll('\n', '\r\n')
  const next = editExcavation(src, terrain(src), [300, 150, 50])
  assert.equal(next.replace('excavation (300 mm,150 mm,50 mm)\r\n', ''), src)
  assert.deepEqual(terrain(next).excavation, [300, 150, 50])
  const changed = editExcavation(next, terrain(next), [0, 0, 10])
  assert.equal(changed, next.replace('300 mm,150 mm,50 mm', '0 mm,0 mm,10 mm'))
  assert.throws(() => editExcavation(src, terrain(src), [-1, 0, 0]))
  assert.throws(() => editExcavation(src, terrain(src), [0, 0.1, 0]))
  assert.equal(compile(next.replace('300 mm,150 mm,50 mm', '300 mm,-1 mm,50 mm')).success, false)
})

test('mixed survey without pads clips the foundation to measured land only', () => {
  const m = model(readFileSync('examples/terrain.arq', 'utf8')),
    g = m.routingMm!.terrain!
  g.tin = {
    points: [
      [0, -7000],
      [10000, -7000],
      [10000, 7000],
      [0, 7000],
    ],
    faces: [
      [0, 1, 2],
      [0, 2, 3],
    ],
    contours: [],
    breaklines: [],
  }
  g.existing = [0, 0, 0, 0]
  const e = foundationEarthworks(m)!.report
  close(e.footingM3, 0.5 * 6 * 1.2)
  assert.ok(e.outside && e.sources[0]!.outside)
  close(e.sources[0]!.surveyedM2, 3)
})
test('crossing sloped trenches integrate the shallower common part through the crossing plane', () => {
  const m = model(readFileSync('examples/terrain.arq', 'utf8')),
    f = m.routingMm!.foundations![0]!
  f.members = []
  f.liners = []
  const one = f.perimeter![0]!
  f.perimeter = [
    {
      ...one,
      path: [
        [-1000, 0, -500],
        [9000, 0, -1500],
      ],
    },
    {
      ...one,
      path: [
        [4000, -5000, -500],
        [4000, 5000, -1500],
      ],
    },
  ]
  const e = foundationEarthworks(m)!.report
  // The mean of min(x,y) on a centred square of width w is -w/6.
  close(e.overlapM3, 0.3 ** 2 * (0.9 + 0.15 * Math.hypot(1, 0.1) - (0.1 * 0.3) / 6))
  f.perimeter.reverse()
  const reversed = foundationEarthworks(m)!.report
  close(e.backfillM3, reversed.backfillM3)
  close(e.excavationM3, reversed.excavationM3)
})
