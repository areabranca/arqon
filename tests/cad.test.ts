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
