import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Ajv } from 'ajv'
import { compile, exportIFC } from '../sdk/index.js'
import { planning } from '../sdk/planning.js'
import { reconcileEnvelope } from '../sdk/envelope.js'
import { slabs } from '../sdk/details.js'
const source = readFileSync('examples/envelope.arq', 'utf8')
const schema = new Ajv({ strict: true }).compile(
  JSON.parse(readFileSync('schema/result.schema.json', 'utf8')),
)
function build(s = source) {
  const r = compile(s)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  assert.ok(schema(r), JSON.stringify(schema.errors))
  return r.model
}
test('repeated slabs retain identity, depth, cut volume and gross planning area', async () => {
  const model = build(),
    r = reconcileEnvelope(model)
  assert.deepEqual(r.issues, [])
  assert.equal(r.slabM2, 84.625)
  assert.equal(r.slabM3, 17.398125)
  assert.equal(r.footprintM2, 43.3125)
  assert.equal(r.grossM2, 86.625)
  assert.equal(r.wallM3, 37.4164)
  assert.equal(model.floors[1]!.elevation, 3.24)
  const p = planning(source, model)
  assert.ok(p.municipal)
  assert.equal(p.footprintM2, r.footprintM2)
  assert.equal(p.grossM2, r.grossM2)
  assert.equal(p.edges[0]!.actualM, 4.875)
  const ifc = await exportIFC(model)
  assert.equal(ifc.match(/=IFCSLAB\(/g)?.length, 4)
  assert.match(ifc, /Upper\.@slab2/)
  assert.equal(ifc.match(/=IFCRELVOIDSELEMENT\(/g)?.length, 10)
})
test('overlap invalidates slabs and missing or undersized envelope withholds planning', () => {
  assert.equal(
    compile(source.replace('(4000 mm,-125 mm),(8125', '(3900 mm,-125 mm),(8125')).diagnostics[0]
      ?.code,
    'B010',
  )
  for (const s of [
    source.replace(/envelope boundary.*\n/, ''),
    source.replace('envelope boundary [(-125', 'envelope boundary [(125'),
  ]) {
    const m = build(s)
    assert.throws(() => planning(s, m), /footprint review/)
    assert.equal(reconcileEnvelope(m).grossM2, null)
  }
})
test('per-element discrepancies cannot cancel out', () => {
  const m = build()
  m.quantities[0]!.volume! += 1
  m.quantities[1]!.volume! -= 1
  m.floors[0]!.walls[0]!.solids[0]!.top += 1
  m.floors[1]!.extraSlabs![0]!.geometry.netArea++
  const r = reconcileEnvelope(m)
  assert.equal(r.balanced, false)
  assert.equal(r.issues.filter((i) => i.endsWith('.volume')).length, 2)
  assert.ok(r.issues.includes('Upper.@slab2'))
  assert.ok(r.issues.some((i) => i.endsWith('.solids')))
})
test('angled mitres taper each layer and reject incompatible widths', async () => {
  const s =
    source.split('  floor Ground')[0] +
    ' floor G { height 3 m construction explicit envelope boundary [(-1 m,-1 m),(6 m,-1 m),(8 m,4 m),(-1 m,4 m)] wall A { from (0 m,0 m) to (4 m,0 m) assembly Envelope } wall B { from (4 m,0 m) to (6 m,2 m) assembly Envelope } } }'
  const m = build(s)
  assert.ok(m.floors[0]!.walls[0]!.mitre)
  assert.ok(m.quantities[0]!.area > 12)
  assert.deepEqual(reconcileEnvelope(m).issues, [])
  assert.equal(
    compile(s.replace('(6 m,2 m) assembly Envelope', '(6 m,2 m) assembly Partition')).diagnostics[0]
      ?.code,
    'B006',
  )
  assert.match(await exportIFC(m), /IFCWALL\(/)
})
test('stair cuts the second plate only and the deepest plate sets storey spacing', () => {
  const room = 'room A { at (0 m,0 m) size (5 m,4 m) }'
  const m = build(
    'building Home { floor A { height 3 m ' +
      room +
      ' } floor B { height 3 m construction explicit slab 150 mm boundary [(-2 m,0 m),(0 m,0 m),(0 m,4 m),(-2 m,4 m)] slab 250 mm boundary [(0 m,0 m),(5 m,0 m),(5 m,4 m),(0 m,4 m)] ' +
      room +
      ' stair Flight { room A at (1 m,1 m) size (1 m,2 m) steps 17 } } }',
  )
  const f = m.floors[1]!
  assert.equal(f.elevation, 3.25)
  assert.deepEqual(
    slabs(f).map((p) => p.geometry.netArea),
    [8, 18],
  )
})
test('layer price, mass and orphaned takeoff rows are checked independently', () => {
  const m = build()
  const row = m.quantities[0]!
  row.cost! += 1
  row.mass! -= 1
  m.quantities.push({ ...row, source: 'Unknown' })
  const r = reconcileEnvelope(m)
  assert.equal(r.issues.length, 3)
  assert.ok(r.issues.includes('Ground.Unknown.unknownHost'))
  assert.ok(r.issues.some((i) => i.endsWith('.cost')))
  assert.ok(r.issues.some((i) => i.endsWith('.mass')))
})
test('overhanging storeys contribute only their uncovered projection', () => {
  const text = source.replace(
    'envelope boundary [(-125 mm,-125 mm),(8125 mm,-125 mm)',
    'envelope boundary [(-125 mm,-125 mm),(9125 mm,-125 mm)',
  )
  const m = build(text),
    r = reconcileEnvelope(m)
  assert.equal(r.footprintM2, 43.3125 + 5.25 / 2)
  assert.equal(planning(text, m).footprintM2, r.footprintM2)
  assert.equal(r.slabM2, 84.625)
})
test('opening families reconcile frame, clear and wall cut areas', async () => {
  const m = build(),
    r = reconcileEnvelope(m)
  assert.equal(r.openingSchedule.length, 8)
  const entry = r.openingSchedule.find((o) => o.id === 'Ground.Entry')!
  assert.equal(entry.family, 'double')
  assert.equal(entry.panelWidth, 0.44)
  const view = r.openingSchedule.find((o) => o.id === 'Ground.View')!
  assert.equal(view.panelWidth, 1.9)
  assert.ok(Math.abs(view.clearM2 - 1.9 * 1.4) < 1e-8)
  for (const o of r.openingSchedule) assert.ok(Math.abs(o.frameM2 + o.clearM2 - o.roughM2) < 1e-8)
  const ifc = await exportIFC(m)
  assert.match(ifc, /IFCLABEL\('double'\)/)
  assert.match(ifc, /ClearArea/)
  assert.equal(
    compile(source.replace('family double', 'family triple')).diagnostics[0]?.code,
    'D006',
  )
  assert.equal(
    compile(
      source.replace(
        'swing right frame 50 mm family single',
        'swing right frame 50 mm family double',
      ),
    ).diagnostics[0]?.code,
    'D005',
  )
})
test('continuous corners preserve the volume of each host pair and extend outer layers', () => {
  const wrapped = build(),
    simple = build(source.replaceAll('    wrap', ''))
  const wall = wrapped.floors[0]!.walls.find((w) => w.id === 'South')!
  assert.deepEqual(wall.mitre, [1, -1])
  assert.equal(simple.floors[0]!.walls.find((w) => w.id === 'South')!.mitre, undefined)
  assert.ok(Math.abs(reconcileEnvelope(wrapped).wallM3 - reconcileEnvelope(simple).wallM3) < 1e-8)
  assert.equal(reconcileEnvelope(wrapped).balanced, true)
})

import { formMesh, formSchedule } from '../sdk/index.js'
import { wallIntersections } from '../sdk/envelope.js'
const workshop = readFileSync('examples/detailing.arq', 'utf8')
test('layered runs retain oriented shells, mitred quantities and openings', async () => {
  const model = build(workshop),
    r = reconcileEnvelope(model)
  assert.deepEqual(r.issues, [])
  assert.equal(
    formSchedule(model).reduce((n, g) => n + g.openings, 0),
    5,
  )
  assert.ok(Math.abs(r.wallM3 - 22.10819445) < 1e-8)
  const forms = model.floors[0]!.forms!
  for (const g of forms) {
    if (!g.detailing) continue
    for (const layer of [undefined, ...g.detailing.layers.keys()]) {
      const { vertices, faces } = formMesh(g, layer)
      const edges = new Map<string, number>()
      let volume = 0
      for (const [a, b, c] of faces) {
        const [x, y, z] = vertices[a]!,
          [u, v, w] = vertices[b]!,
          [i, j, k] = vertices[c]!
        volume += (x * (v * k - w * j) + y * (w * i - u * k) + z * (u * j - v * i)) / 6
        for (const pair of [
          [a, b],
          [b, c],
          [c, a],
        ]) {
          const key = pair.join(',')
          edges.set(key, (edges.get(key) ?? 0) + 1)
        }
      }
      for (const [key, n] of edges) {
        assert.equal(n, 1)
        assert.equal(edges.get(key.split(',').reverse().join(',')), 1)
      }
      assert.ok(
        Math.abs(volume - (layer === undefined ? g.volume : g.detailing.layers[layer]!.volume)) <
          1e-8,
        g.id,
      )
    }
  }
  const entrance = forms[1]!,
    corner = forms[2]!.detailing!
  assert.equal(entrance.volume, 6.0256)
  assert.equal(entrance.detailing?.trim, 'Canopy')
  assert.equal(corner.layers.length, 4)
  assert.ok(corner.layers[0]!.volume > corner.layers[3]!.volume)
  const step = await exportIFC(model)
  assert.match(step, /IFCVOLUMEMEASURE\(6.0256\)/)
  assert.equal(step.match(/IFCRELASSOCIATESMATERIAL\(/g)?.length, 3)
})
test('roof changes propagate to stock deductions in either direction', () => {
  const volume = (s: string) => build(s).floors[0]!.forms![1]!.volume
  const changed = workshop.replace('4 m,4.6 m', '4 m,4.38 m')
  assert.ok(Math.abs(volume(workshop) - volume(changed) - 0.2688) < 1e-7)
  assert.ok(
    Math.abs(
      volume(workshop) - volume(workshop.replace('[(0 m,0 m),(8 m,0 m)]', '[(8 m,0 m),(0 m,0 m)]')),
    ) < 1e-8,
  )
})
test('unsafe sweeps, short roofs and unsupported cuts are rejected', () => {
  for (const [a, b] of [
    ['trim Canopy', 'trim Missing'],
    ['depth 6.8 m', 'depth 100 mm'],
    ['segments 32', 'segments 1'],
    ['height 5 m trim', 'height 3 m trim'],
    ['Entry at 3.4 m', 'Entry at 2 m'],
    ['Ribbon at 1 m', 'Ribbon at 20 m'],
    ['(8 m,0 m)] assembly', '(0 m,0 m)] assembly'],
    ['assembly Screen height', 'assembly Missing height'],
  ] as const)
    assert.equal(compile(workshop.replace(a, b)).success, false, b)
})
test('wall intersections distinguish face contact and uncertain openings from prism overlaps', () => {
  const base = workshop.slice(0, workshop.indexOf('    form Canopy'))
  const two = (offset: number, cut = '') =>
    build(
      base +
        'form A { wall path [(0 m,0 m),(4 m,0 m)] assembly Shell height 3 m ' +
        cut +
        ' } form B { wall path [(0 m,' +
        offset +
        ' mm),(4 m,' +
        offset +
        ' mm)] assembly Shell height 2 m } } }',
    )
  assert.deepEqual(wallIntersections(two(280)), [])
  assert.ok(Math.abs(wallIntersections(two(180))[0]!.overlapM3! - 0.8) < 1e-8)
  assert.equal(
    wallIntersections(two(180, 'opening A at 1 m width 1 m sill 0 mm height 2 m'))[0]!.overlapM3,
    null,
  )
})
