import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile, previewTerrainSurvey, surveyDxfLayers, type TerrainSurvey } from '../sdk/index.js'
import { readSurveyDxf } from '../sdk/survey-dxf.js'
import { surveyTin } from '../sdk/survey-tin.js'
import type { Point } from '../sdk/terrain-grid.js'

const read = (name: string) => readFileSync('examples/' + name, 'utf8')
const source = read('terrain.arq'),
  text = read('topography.dxf')
const options: TerrainSurvey = {
  text,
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
test('DXF model space, explicit roles, legacy and lightweight contours and 3D breakline', async () => {
  const inv = surveyDxfLayers(text.replaceAll('\n', '\r\n'))
  assert.equal(inv.unit, 'm')
  assert.deepEqual(
    inv.layers.map((l) => [l.layer, l.points, l.lines, l.other]),
    [
      ['COTAS', 6, 0, 0],
      ['CURVAS', 0, 2, 0],
      ['TALUDE', 0, 1, 0],
      ['LEGENDA', 0, 0, 1],
    ],
  )
  const preview = await previewTerrainSurvey(source, options)
  const { tin, controls, cells, missing } = preview.report
  assert.ok(tin && controls)
  assert.deepEqual(
    [tin.vertices.length, tin.faces.length, tin.omitted, tin.edges.length, missing],
    [15, 16, 1, 6, 0],
  )
  assert.deepEqual(
    tin.paths.map((p) => p.indices.map((i) => tin.vertices[i]![2])),
    [
      [400, 400, 400],
      [-400, -400, -400],
      [100, 350, 100],
    ],
  )
  assert.equal(cells[4]!.observation!.z, 200)
  assert.ok(Math.abs(tin.gridLineMaxMm! - 250 / 3) < 1e-8)
  assert.deepEqual(
    controls.checks.map((p) => [p.tinDeltaMm, p.gridDeltaMm]),
    [
      [-20, -28],
      [0, 33],
      [null, null],
    ],
  )
  assert.equal(controls.tin!.rmsMm, Math.sqrt(200))
  assert.equal(controls.grid!.maxMm, 33)
  const before = compile(source),
    after = compile(preview.apply(source))
  assert.ok(before.success && after.success)
  const a = before.model.routingMm!.terrain!,
    b = after.model.routingMm!.terrain!
  assert.deepEqual({ ...a, existing: b.existing }, b)
  assert.throws(() => preview.apply(source + ' '), /Stale/)
  const { controls: _, ...without } = options
  const other = await previewTerrainSurvey(source, without)
  assert.equal(other.report.candidateRevision, preview.report.candidateRevision)
  assert.deepEqual(other.report.tin, tin)
})
test('DXF layer choice and radius determine grid coverage; control points never fill gaps', async () => {
  for (const patch of [{ radiusM: 3 }, { dxfLayers: options.dxfLayers!.slice(1) }]) {
    const p = await previewTerrainSurvey(source, { ...options, ...patch })
    assert.ok(p.report.missing > 0)
    assert.equal(p.report.controls!.grid, null)
    assert.ok(p.report.controls!.tin)
    assert.equal(p.report.candidateRevision, null)
    assert.throws(() => p.apply(source), /Missing/)
  }
  await assert.rejects(
    previewTerrainSurvey(source, {
      ...options,
      controls: { text: '50003 150000 125.35', date: options.date, unit: 'm' },
    }),
    /overlaps/,
  )
  await assert.rejects(
    previewTerrainSurvey(source, {
      ...options,
      controls: { text: '50006 150000 124.9', date: options.date },
    }),
    /units/,
  )
  const single = await previewTerrainSurvey(source, {
    ...options,
    controls: { text: '5000600 15000000 12490', date: options.date, unit: 'cm' },
  })
  assert.equal(single.report.controls?.tin?.rmsMm, 0)
})
test('DXF cannot silently flatten invalid selected geometry or infer heights', async () => {
  for (const [data, reason] of [
    [text.replace('38\n125.4\n', ''), /elevation/],
    [text.replace('38\n125.4', '38\n125.4\n42\n0.1'), /straight/],
    [text.replace('38\n125.4', '38\n125.4\n230\n-1'), /straight/],
    [text.replace('SEQEND', 'END'), /SEQEND/],
    [text.replace('50010', '49998'), /Conflicting XY/],
    [text.replace('EOF', ''), /DXF|EOF/],
    [text.replace('70\n6', '70\n1'), /units/],
    [text.replace('70\n6', '70\n0'), /units/],
  ] as const)
    await assert.rejects(previewTerrainSurvey(source, { ...options, text: data }), reason)
  await assert.rejects(previewTerrainSurvey(source, { ...options, unit: 'mm' }), /units/)
  await assert.rejects(previewTerrainSurvey(source, { ...options, dxfLayers: [] }), /Select DXF/)
  await assert.rejects(
    previewTerrainSurvey(source, { ...options, dxfLayers: [{ layer: 'TALUDE', role: 'contour' }] }),
    /Variable elevation.*TALUDE/,
  )
  const hidden = text.replace('38\n125.4', '38\n125.4\n42\n1')
  const p = await previewTerrainSurvey(source, {
    ...options,
    text: hidden,
    dxfLayers: [options.dxfLayers![0]!],
  })
  assert.equal(p.report.tin!.omitted, 4)
})
test('LINE and closed paths share a layer with points; ignore paper space and blocks', () => {
  const data = [
    '0',
    'SECTION',
    2,
    'BLOCKS',
    0,
    'POINT',
    8,
    'A',
    0,
    'ENDSEC',
    0,
    'SECTION',
    2,
    'ENTITIES',
    0,
    'POINT',
    8,
    'A',
    67,
    1,
    0,
    'POINT',
    8,
    'A',
    10,
    1000,
    20,
    2000,
    30,
    500,
    0,
    'LINE',
    8,
    'A',
    10,
    1000,
    20,
    2000,
    30,
    500,
    11,
    1000,
    21,
    3000,
    31,
    600,
    0,
    'LWPOLYLINE',
    8,
    'A',
    90,
    3,
    70,
    1,
    38,
    500,
    10,
    1000,
    20,
    2000,
    10,
    2000,
    20,
    2000,
    10,
    2000,
    20,
    3000,
    0,
    'ENDSEC',
    0,
    'EOF',
  ].join('\n')
  const r = readSurveyDxf(
    data,
    [
      { layer: 'A', role: 'points' },
      { layer: 'A', role: 'breakline' },
    ],
    { vertical: 'relative', unit: 'mm', origin: [1, 2], rotationDeg: 90, offsetM: 0.1 },
    0,
  )
  assert.equal(r.inventory.paper, 1)
  assert.equal(r.duplicates, 2)
  assert.deepEqual(r.points[1], [1000, 0, 700])
  assert.deepEqual(r.paths[1]!.indices, [0, 2, 3, 0])
})
test('forcing a non-Delaunay ridge changes the interpolated elevation', () => {
  const vertices: Point[] = [
    [0, 500, 0],
    [1000, 500, 0],
    [500, 0, 1000],
    [500, 1500, 1000],
  ]
  const path = { role: 'breakline' as const, layer: 'ridge', indices: [2, 3] }
  assert.equal(surveyTin(vertices, []).sample(500, 500)?.z, 0)
  const constrained = surveyTin(vertices, [path])
  assert.equal(constrained.sample(500, 500)?.z, 1000)
  assert.equal(constrained.sample(250, 500)?.z, 500)
  assert.equal(constrained.sample(250, 500, 500), null)
  assert.equal(constrained.sample(1000, 1000), null)
  assert.throws(() => surveyTin(vertices, [path, { ...path, indices: [0, 1] }]), /Crossing/)
  assert.throws(() => surveyTin([...vertices, [500, 500, 0]], [path]), /Elevation conflict/)
  assert.deepEqual(surveyTin([...vertices, [500, 500, 1000]], [path]).edges, [
    [2, 4],
    [4, 3],
  ])
})
test('new terrain comes from the same constrained TIN and compiles', async () => {
  const plain = source.slice(0, source.indexOf('  terrain Site')) + '}\n'
  const p = await previewTerrainSurvey(plain, {
    ...options,
    create: { floor: 'Ground', datumM: 125, rows: 3, columns: 13, coverMm: 200, separationMm: 100 },
  })
  const result = compile(p.apply(plain))
  assert.ok(result.success)
  const g = result.model.routingMm!.terrain!
  assert.deepEqual(g.existing, g.proposed)
  assert.equal(g.existing[18], 350)
  assert.ok(p.report.tin!.gridLineMaxMm! < 1e-8)
})

import { gridContours, grade } from '../sdk/terrain-grid.js'
test('contours follow the existing mesh diagonals and absolute datum even on flat edges', () => {
  const model = compile(source)
  assert.ok(model.success)
  const g = {
    ...model.model.routingMm!.terrain!,
    datum: 125050,
    existing: [-550, -50, -50, -550, -50, 550, -550, 350, 550],
  }
  const { segments } = gridContours(g, 100)
  assert.ok(segments.length > 0)
  for (const [a, b] of segments) {
    assert.equal(a[2], b[2])
    assert.equal((a[2] + g.datum) % 100, 0)
    const z = grade(g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 'existing')
    assert.ok(z !== null && Math.abs(z - a[2]) < 1e-8)
  }
  assert.deepEqual(gridContours({ ...g, existing: Array(9).fill(0) }, 100).segments, [])
})
