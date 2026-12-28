import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile } from '../sdk/index.js'
import { importDXF, exportDXF, floorPlan, type Drawing } from '../sdk/cad.js'
const drawing: Drawing = {
  unit: 'mm',
  origin: [-12000, 5000],
  omitted: {},
  entities: [
    { layer: 'A-WALL', kind: 'LINE', from: [0, 0], to: [4, 0] },
    { layer: 'A-PORTÃO', kind: 'ARC', center: [4, 1], radius: 1, start: 315, end: 40 },
    { layer: 'A-POST', kind: 'CIRCLE', center: [2, 2], radius: 0.1 },
    {
      layer: 'A-SPACE',
      kind: 'LWPOLYLINE',
      closed: true,
      points: [
        [0, 0],
        [4, 0],
        [4, 3],
        [0, 3],
      ],
    },
  ],
}
const raw = exportDXF(drawing).replaceAll('\r', '')
test('CAD preserves world coordinates, layers, CCW angles and explicit units', () => {
  for (const unit of ['mm', 'cm', 'm', 'in', 'ft'] as const) {
    const r = importDXF(exportDXF(drawing, unit), drawing.origin)
    assert.equal(r.unit, unit)
    const rounded = (obj: unknown) =>
      JSON.parse(JSON.stringify(obj, (_, v) => (typeof v === 'number' ? +v.toFixed(7) : v)))
    assert.deepEqual(rounded(r.entities), rounded(drawing.entities))
  }
  assert.deepEqual(importDXF(raw).entities[0], {
    layer: 'A-WALL',
    kind: 'LINE',
    from: [-12000, 5000],
    to: [-11996, 5000],
  })
})
test('CAD reports lost entities without flattening unsupported geometry', () => {
  const text = raw
    .replace('AcDbLine\n', 'AcDbLine\n30\n2\n')
    .replace('30\n0\n11', '11')
    .replace('AcDbArc\n', 'AcDbArc\n67\n1\n')
    .replace('AcDbPolyline\n', 'AcDbPolyline\n42\n0.5\n')
    .replace('0\nCIRCLE\n', '0\nINSERT\n')
  const r = importDXF(text)
  assert.deepEqual(r.omitted, { NON_PLANAR: 1, PAPER_SPACE: 1, WIDTH_OR_BULGE: 1, INSERT: 1 })
  assert.throws(() => exportDXF(r))
})
test('CAD rejects unitless, malformed, binary and ambiguous input', () => {
  for (const text of [
    raw.replace('INSUNITS', 'OTHER'),
    raw.replace('INSUNITS\n70\n4', 'INSUNITS\n70\n0'),
    raw.replace('90\n4', '90\n5'),
    raw.replace('EOF', ''),
    raw + '0\nEOF\n',
    raw.replace('40\n100\n', '40\nNaN\n'),
    '\0',
  ])
    assert.throws(() => importDXF(text))
  assert.throws(() =>
    exportDXF({
      ...drawing,
      entities: [{ kind: 'CIRCLE', center: [0, 0], radius: 1, layer: 'A\n0\nLINE' }],
    }),
  )
})
for (const name of ['courtyard', 'connections']) {
  test('CAD plan exchange ' + name, () => {
    const result = compile(readFileSync('examples/' + name + '.arq', 'utf8'))
    assert(result.success)
    const plan = floorPlan(result.model.floors[0]!)
    const next = importDXF(exportDXF(plan))
    assert.equal(next.entities.length, plan.entities.length)
    assert.deepEqual(next.omitted, {})
    for (const layer of ['A-WALL', 'A-DOOR', name === 'connections' ? 'A-WINDOW' : 'A-SPACE'])
      assert(next.entities.some((e) => e.layer === layer))
    if (name === 'connections') assert.equal(plan.omitted.FORM_ROOF, 1)
  })
}
test('CAD preserves opening spans instead of exporting individual construction stations', () => {
  const r = compile(readFileSync('examples/connections.arq', 'utf8'))
  assert(r.success)
  const f = r.model.floors[0]!
  const apertures = f.forms!.flatMap((g) => g.detailing?.openings ?? [])
  const plan = floorPlan(f)
  assert.equal(
    plan.entities.filter((e) => ['A-DOOR', 'A-WINDOW', 'A-OPENING'].includes(e.layer)).length,
    apertures.length,
  )
})

import { inferPlan, planSource, planDefaults } from '../sdk/cad.js'
const example = () => importDXF(readFileSync('examples/conversion.dxf', 'utf8'))
test('BIM proposal recovers spans, holes, room and reversed pairs through a second export', () => {
  const d = example()
  const line = d.entities[7]!
  assert(line.kind === 'LINE')
  ;[line.from, line.to] = [line.to, line.from]
  const r = inferPlan(d)
  assert.deepEqual(r, inferPlan(d))
  assert.deepEqual(
    r.unresolved.map((u) => u.sources),
    [[9]],
  )
  assert.equal(r.candidates.length, 7)
  const ids = r.candidates.map((c) => c.id)
  const built = compile(planSource(d, ids))
  assert(built.success)
  const floor = built.model.floors[0]!
  assert.equal(floor.walls.length, 4)
  assert.equal(floor.rooms.length, 1)
  assert(floor.walls.every((w) => w.thickness === 0.2))
  for (const unit of ['mm', 'ft', 'in', 'm'] as const) {
    const again = importDXF(exportDXF(floorPlan(floor), unit))
    const second = inferPlan(again)
    assert.equal(second.candidates.length, 7)
    assert.deepEqual(second.unresolved, [])
    assert(
      compile(
        planSource(
          again,
          second.candidates.map((c) => c.id),
        ),
      ).success,
    )
  }
  assert.throws(() => planSource(d, ['Wall1']), /joining/)
  assert.throws(() => planSource(d, ['Window5']), /host/)
  assert.throws(() => planSource(d, ids, { ...planDefaults, sill: 2000 }), /exceeds/)
  assert.throws(() => planSource(d, ['Wall6', 'Wall6']))
  assert.throws(() => planSource(d, []))
})
test('ambiguity, orphan openings, duplicate hosts and conflicting labels remain unresolved', () => {
  const d = example()
  d.entities = d.entities.slice(7, 9)
  d.entities.push({ kind: 'LINE', layer: 'A-WALL', from: [0, 4], to: [6, 4] })
  assert.equal(inferPlan(d).candidates.length, 0)
  const [, , door, , wall, win] = example().entities
  d.entities = [wall!, wall!, win!, door!]
  assert.equal(inferPlan(d).candidates.length, 0)
  d.entities = [{ ...wall!, layer: 'Window_Door' }]
  assert.equal(inferPlan(d).candidates.length, 0)
  d.entities = Array(513).fill(wall)
  assert.throws(() => inferPlan(d), /512/)
})
test('INSERT is evidence only and cannot supply executable names or missing geometry', () => {
  const d = example()
  d.entities = d.entities.slice(4, 6)
  d.entities[1]!.layer = '0'
  const text = exportDXF(d).replace(
    /0\r?\nENDSEC(?=\s+0\s+EOF)/,
    '0\nINSERT\n8\n0\n2\nJanela_100\n10\n6000\n20\n2000\n0\nENDSEC',
  )
  const parsed = importDXF(text)
  assert.equal(parsed.omitted.INSERT, 1)
  assert.equal(inferPlan(parsed).candidates[1]?.kind, 'window')
  assert(!planSource(parsed, ['Wall0', 'Window1']).includes('Janela'))
  parsed.entities.pop()
  assert.equal(inferPlan(parsed).candidates.length, 1)
})
test('four enclosing walls give clear internal dimensions, never span a partition or an open side', () => {
  const d = example()
  d.entities.shift()
  const room = inferPlan(d).candidates.find((c) => c.kind === 'room')
  assert(room?.kind === 'room')
  assert.deepEqual(room.size, [5800, 3800])
  assert.deepEqual(room.at, [100, 100])
  d.entities.push({
    kind: 'LWPOLYLINE',
    layer: 'Wall',
    closed: true,
    points: [
      [3, 0],
      [3.1, 0],
      [3.1, 4],
      [3, 4],
    ],
  })
  assert(!inferPlan(d).candidates.some((c) => c.kind === 'room'))
  d.entities.splice(5, 1)
  d.entities.pop()
  assert(!inferPlan(d).candidates.some((c) => c.kind === 'room'))
})

import { architecturalSheet, type SheetOptions } from '../sdk/drawings.js'
function drawingModel(name = 'physical') {
  const result = compile(readFileSync('examples/' + name + '.arq', 'utf8'))
  assert(result.success)
  return result.model
}
const sheetOptions: SheetOptions = {
  floor: 'Ground',
  paper: 'A3',
  scale: 50,
  view: 'plan',
  cut: 1.2,
}
test('scaled sheet labels, escaped title and model-space DXF dimensions', () => {
  const model = drawingModel()
  const sheet = architecturalSheet(model, { ...sheetOptions, project: '<A&B>' })
  assert.match(sheet.svg, /width="420mm" height="297mm"/)
  assert.match(sheet.svg, /&lt;A&amp;B&gt;/)
  assert.match(sheet.svg, />8250</)
  assert.match(sheet.svg, />5250</)
  assert.match(sheet.svg, /Office/)
  const dxf = sheet.dxf()
  assert.match(dxf, /\r\nTEXT\r\n/)
  const original = importDXF(dxf)
  assert(original.entities.some((e) => e.layer === 'A-DOOR'))
  assert(original.entities.some((e) => e.layer === 'A-WINDOW'))
  const walls = (scale: 50 | 100 | 200) =>
    importDXF(architecturalSheet(model, { ...sheetOptions, scale }).dxf()).entities.filter(
      (e) => e.layer === 'A-WALL',
    )
  assert.deepEqual(walls(50), walls(200))
  const data = new TextDecoder().decode(sheet.pdf())
  assert(data.startsWith('%PDF-1.4'))
  assert.equal(data.indexOf('xref'), Number(data.split('startxref\n')[1]!.split('\n')[0]))
  assert(
    !architecturalSheet(model, { ...sheetOptions, cut: 2.6 })
      .dxf()
      .includes('A-WINDOW'),
  )
})
test('section through entry retains head, elevations project only the facing opening in PDF paint order', () => {
  const model = drawingModel()
  const section = architecturalSheet(model, { ...sheetOptions, view: 'x', cut: 1.5 })
  const walls = importDXF(section.dxf()).entities.filter((e) => e.layer === 'A-WALL')
  assert(walls.some((e) => e.kind === 'LWPOLYLINE' && e.points[0]![1] === 2.2))
  assert.match(section.svg, /\+0.000 m/)
  assert.throws(() => architecturalSheet(model, { ...sheetOptions, view: 'y', cut: 800 }), /Empty/)
  assert.throws(() => architecturalSheet(model, { ...sheetOptions, cut: -1 }), /outside/)
  assert.throws(
    () => architecturalSheet(model, { ...sheetOptions, paper: 'A4', portrait: true }),
    /larger/,
  )
  for (const paper of ['A0', 'A1', 'A2', 'A3', 'A4'] as const) {
    const s = architecturalSheet(model, { ...sheetOptions, scale: 200, paper, portrait: true })
    assert(s.height > s.width)
  }
})
test('profiled walls, hosted parts and roof generate sections and four projected views', () => {
  const m = drawingModel('connections')
  for (const view of ['x', 'y', 'north', 'south', 'east', 'west', 'plan'] as const) {
    const sheet = architecturalSheet(m, { ...sheetOptions, view })
    const edges = importDXF(sheet.dxf()).entities.filter((e) => e.layer === 'A-FORM')
    assert(edges.length > 0 && edges.length < 1500)
  }
})
