import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  compile,
  previewTerrainSurvey,
  terrainReview,
  billOfQuantities,
  checkSource,
  type TerrainSurvey,
} from '../sdk/index.js'
import { earthworks, grade, gridContours, stations, terrainMesh } from '../sdk/terrain-grid.js'
import { Ajv } from 'ajv'
const isResult = new Ajv({ strict: true }).compile(
  JSON.parse(readFileSync('schema/result.schema.json', 'utf8')),
)

const read = (name: string) => readFileSync('examples/' + name, 'utf8')
const source = read('terrain.arq'),
  example = read('terrain-tin.arq')
const options: TerrainSurvey = {
  storage: 'tin',
  text: read('topography.dxf'),
  date: '2026-12-10',
  origin: [50000, 150000],
  vertical: 'absolute',
  radiusM: 8,
  dxfLayers: [
    { layer: 'COTAS', role: 'points' },
    { layer: 'CURVAS', role: 'contour' },
    { layer: 'TALUDE', role: 'breakline' },
  ],
  controls: { text: read('topography-controls.csv'), date: '2026-12-11' },
}
function model(s: string) {
  const r = compile(s)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  assert.ok(isResult(r))
  return r.model
}
const terrain = (s: string) => model(s).routingMm!.terrain!
function close(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' vs ' + expected)
}

test('DXF survives compile, serialization and re-import with the original proposed grid and services', async () => {
  const p = await previewTerrainSurvey(source, options)
  const s = p.apply(source)
  assert.equal(s, example)
  assert.ok((await checkSource(s)).valid)
  assert.equal(p.report.storage, 'tin')
  assert.equal(p.report.controls!.grid, null)
  assert.equal(p.report.controls!.tin!.maxMm, 20)
  assert.equal(p.report.tin!.gridLineMaxMm, null)
  const g = terrain(s),
    old = terrain(source)
  assert.equal(g.tin!.points.length, 15)
  assert.deepEqual(g.tin!.faces, p.report.tin!.faces)
  assert.deepEqual(g.tin!.contours, [
    [6, 7, 8],
    [9, 10, 11],
  ])
  assert.deepEqual(g.tin!.breaklines, [[12, 13, 14]])
  assert.deepEqual(g.buried, old.buried)
  assert.deepEqual(terrainMesh(g, 'proposed'), terrainMesh(old, 'proposed'))
  assert.equal(grade(g, 3000, 0, 'existing'), 350)
  assert.equal(grade(g, 3000, 0), -100)
  const q = terrainReview(JSON.parse(JSON.stringify(model(s))))!
  close(q.areaM2, 168)
  close(q.cutM3, 41.055)
  close(q.fillM3, 16.38)
  close(q.vents[0]!.clearMm!, -580)
  const bill = billOfQuantities(model(s))
  close(bill.find((x) => x.item === 'site_cut')!.quantity, 41.055)
  assert.equal((await previewTerrainSurvey(s, options)).apply(s), s)
  await assert.rejects(previewTerrainSurvey(s, { ...options, storage: 'grid' }), /flatten/)
  assert.throws(() => p.apply(s), /Stale/)
})
test('new native surface has no artificial rectangle, and shares topology with the editable proposal', async () => {
  const plain = source.slice(0, source.indexOf('  terrain Site')) + '}\n'
  const { controls: _, ...survey } = options
  const p = await previewTerrainSurvey(plain, {
    ...survey,
    create: { floor: 'Ground', datumM: 125, coverMm: 200, separationMm: 100 },
  })
  const native = p.apply(plain),
    g = terrain(native)
  assert.ok((await checkSource(native)).valid)
  assert.deepEqual(g.xs, [])
  assert.deepEqual(g.proposed, g.existing)
  assert.deepEqual(terrainMesh(g, 'existing'), terrainMesh(g, 'proposed'))
  assert.equal(p.report.after!.cutM3, 0)
  const changed = native.replace(
    /proposed \[.*?\]/,
    'proposed [' + g.proposed.map((z) => z + 200 + ' mm').join(',') + ']',
  )
  close(earthworks(terrain(changed)).fillM3, 33.6)
  assert.equal((await previewTerrainSurvey(changed, survey)).apply(changed), changed)
  await assert.rejects(
    previewTerrainSurvey(changed, { ...survey, dxfLayers: survey.dxfLayers!.slice(0, 2) }),
    /topology/,
  )
})
const square = `tin {
 points [(0 m,0 m),(1 m,0 m),(1 m,1 m),(0 m,1 m)]
 faces [(0,1,3),(1,3,2)]
 contour [1,3]
 breakline [0,1,2]
}
existing [0 m,1 m,0 m,1 m]
proposed [0 m,0 m,0 m,0 m]`
const withSurface = (s: string) => source.slice(0, source.indexOf('    x [')) + s + '\n  }\n}\n'
test('native ridge controls interpolation, profile stations, derived contours and exact signed volumes', () => {
  const g = terrain(withSurface(square))
  close(grade(g, 500, 500, 'existing')!, 1000)
  assert.equal(grade(g, 1100, 500), null)
  const pts = stations(g, [0, 500, 0], [1000, 500, 0])
  assert.ok(pts.some(([x]) => x === 500))
  close(earthworks(g).cutM3, 2 / 3)
  assert.ok(gridContours(g, 500).segments.length)
  const level = earthworks({ ...g, proposed: [500, 500, 500, 500] })
  close(level.fillM3, 1 / 24)
  close(level.cutM3, 5 / 24)
})
test('opposite diagonals with the same corner heights have different volumes; clip to common footprint', () => {
  const g = terrain(
    withSurface(
      'x [0 m,1 m] y [0 m,1 m] ' +
        square.replace('proposed [0 m,0 m,0 m,0 m]', 'proposed [0 m,1 m,1 m,0 m]'),
    ),
  )
  const q = earthworks(g)
  close(q.cutM3, 1 / 3)
  close(q.fillM3, 0)
  close(q.areaM2, 1)
  const partial = earthworks({ ...g, xs: [500, 2000], proposed: [1000, 1000, 1000, 1000] })
  close(partial.areaM2, 0.5)
  close(partial.existingAreaM2, 1)
  close(partial.proposedAreaM2, 1.5)
  close(partial.fillM3, 1 / 6)
})
test('concave survey gaps remain outside even between supported endpoints', () => {
  const g = terrain(
    withSurface(`tin {
  points [(0 m,0 m),(2 m,0 m),(2 m,2 m),(1 m,1 m),(0 m,2 m)]
  faces [(0,1,3),(1,2,3),(0,3,4)]
 } existing [0 m,0 m,0 m,0 m,0 m] proposed [1 m,1 m,1 m,1 m,1 m]`),
  )
  close(earthworks(g).fillM3, 3)
  assert.equal(grade(g, 1000, 1500), null)
  assert.ok(stations(g, [0, 1500, 0], [2000, 1500, 0]).some(([x, y]) => grade(g, x, y) === null))
})
test('compiler rejects non-surface topology, absent edges, variable contours and incorrect Z counts', () => {
  for (const [a, b] of [
    ['(1 m,1 m)', '(1 m,0 m)'],
    ['(1,3,2)', '(1,3,4)'],
    ['(1,3,2)', '(1,1,2)'],
    ['(1,3,2)', '(0,1,3)'],
    [',(1,3,2)', ''],
    ['(1 m,1 m)', '(100 mm,100 mm)'],
    ['contour [1,3]', 'contour [0,1]'],
    ['contour [1,3]', 'contour [1,3,1]'],
    ['breakline [0,1,2]', 'breakline [0,2]'],
    ['breakline [0,1,2]', 'breakline [0,9]'],
    ['existing [0 m,', 'existing ['],
    ['proposed [0 m,', 'proposed ['],
  ] as const) {
    const r = compile(withSurface(square.replace(a, b)))
    assert.equal(r.success, false, b)
    assert.match(r.diagnostics[0]!.code, /P07[12]/)
  }
})
