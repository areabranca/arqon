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

import { connectionEdits, hostedParts } from '../sdk/index.js'
import { billOfQuantities } from '../sdk/bill.js'
const connected = readFileSync('examples/connections.arq', 'utf8')
const roofs = readFileSync('examples/roofs.arq', 'utf8')
test('T connection preserves host layers and branch opening placement', () => {
  const detached = connected.replace('join start Entrance', '')
  const [edit] = connectionEdits(detached, compile)
  assert.ok(edit && !edit.remove)
  assert.ok(Math.abs(edit.deltaM3 + 0.05488) < 1e-8)
  const joined = detached.slice(0, edit.start) + edit.text + detached.slice(edit.end)
  const a = build(detached),
    b = build(joined)
  assert.equal(wallIntersections(a).length, 1)
  assert.deepEqual(wallIntersections(b), [])
  assert.deepEqual(a.floors[0]!.forms![1], b.floors[0]!.forms![1])
  const panel = (m: typeof a) => hostedParts(m.floors[0]!.forms![3]!)[0]!.panel
  assert.deepEqual(panel(a), panel(b))
  assert.equal(connectionEdits(joined, compile)[0]!.remove, true)
  assert.equal(reconcileEnvelope(b).balanced, true)
})
test('hosted details follow segmented walls and replace masonry for the bearing span', async () => {
  const model = build(connected)
  const alcove = model.floors[0]!.forms!.at(-1)!
  const [ribbon] = hostedParts(alcove)
  assert.ok(ribbon?.lintel && ribbon.panel.vertices.length > 16)
  assert.equal(ribbon.frame.length, 4)
  const entrance = model.floors[0]!.forms![1]!
  const noLintel = build(connected.replaceAll(' lintel 160 mm bearing 140 mm', ''))
  assert.ok(
    Math.abs(
      noLintel.floors[0]!.forms![1]!.volume - entrance.volume - 0.16 * 0.28 * (5.2 + 6 * 0.14),
    ) < 1e-8,
  )
  const rows = billOfQuantities(model)
  for (const [item, count] of [
    ['door', 2],
    ['window', 4],
    ['lintel', 6],
  ] as const)
    assert.equal(
      rows.filter((r) => r.item === item).reduce((n, r) => n + r.quantity, 0),
      count,
    )
  const step = await exportIFC(model)
  assert.equal(step.match(/IFCRELFILLSELEMENT\(/g)?.length, 6)
  assert.equal(step.match(/IFCRELVOIDSELEMENT\(/g)?.length, 6)
  assert.equal(step.match(/IFCRELCONNECTSELEMENTS\(/g)?.length, 1)
  assert.equal(step.match(/\.LINTEL\./g)?.length, 6)
})
test('hip and valley roofs have closed faces and correct signed volume', () => {
  for (const size of ['(8 m,6 m)', '(6 m,8 m)', '(6 m,6 m)']) {
    for (const roof of build(roofs.replaceAll('(8 m,6 m) eaves', size + ' eaves')).floors[0]!
      .forms!) {
      const { vertices, faces } = formMesh(roof)
      const edges = new Set<string>()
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
        ])
          edges.add(pair.join(','))
      }
      assert.equal(edges.size, faces.length * 3)
      for (const key of edges) assert.ok(edges.has(key.split(',').reverse().join(',')))
      assert.ok(Math.abs(roof.volume - volume) < 1e-8)
    }
  }
})
test('reject invalid bearings, fills, roofs and unresolved wall joins', () => {
  for (const [a, b] of [
    ['join start Entrance', 'join start Missing'],
    ['join start Entrance', 'join start Entrance join start Entrance'],
    ['3.1 m,', '2.1 m,'],
    ['frame 60 mm', 'frame 1 m'],
    ['depth 80 mm', 'depth 300 mm'],
    ['fill window', 'fill door'],
    ['bearing 140 mm', 'bearing 800 mm'],
    ['lintel 160 mm', 'lintel 1 m'],
  ] as const)
    assert.equal(compile(connected.replaceAll(a, b)).success, false, b)
  assert.equal(compile(roofs.replace('rise 2 m', 'rise 0 mm')).success, false)
})

import { editableDimensions, openingCenter, previewAuthoring, roofDrainage } from '../sdk/index.js'
const patio = readFileSync('examples/parametric.arq', 'utf8')
test('compound trim conforms to both roof types with closed faces and exact takeoffs', () => {
  for (const s of [
    patio,
    patio.replace('roof hip', 'roof cross').replace(' gutter 140 mm downpipe 90 mm', ''),
  ]) {
    const m = build(s)
    assert.deepEqual(wallIntersections(m), [])
    assert.equal(reconcileEnvelope(m).balanced, true)
    for (const g of m.floors[0]!.forms!.filter((g) => g.detailing?.trim)) {
      for (const layer of [undefined, ...g.detailing!.layers.keys()]) {
        const { vertices, faces } = formMesh(g, layer)
        const edges = new Set<string>()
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
          ])
            edges.add(pair.join(','))
        }
        assert.equal(edges.size, faces.length * 3)
        for (const edge of edges) assert.ok(edges.has(edge.split(',').reverse().join(',')), edge)
        assert.ok(
          Math.abs(volume - (layer === undefined ? g.volume : g.detailing!.layers[layer]!.volume)) <
            1e-8,
        )
      }
    }
  }
})
test('overhang, runoff components and angled connections propagate to IFC and bill', async () => {
  const model = build(patio),
    cover = model.floors[0]!.forms![0]!
  assert.equal(roofDrainage(cover).length, 8)
  const bill = billOfQuantities(model)
  assert.equal(bill.find((r) => r.item === 'downpipe')?.quantity, 11.44)
  assert.equal(bill.find((r) => r.item === 'gutter')?.quantity, 31.76)
  const step = await exportIFC(model)
  assert.equal(step.match(/IFCPIPESEGMENT\(/g)?.length, 8)
  assert.equal(connectionEdits(patio.replace('join start Front', ''), compile).length, 1)
  assert.equal(model.floors[0]!.forms![1]!.detailing!.openings[0]!.hosted!.swing, 'left')
})
test('authoring projects the surface click, validates new cuts and preserves expressions', () => {
  const form = build(patio).floors[0]!.forms![1]!
  assert.equal(openingCenter(form, [3.98, 0.14]), 3980)
  const key = 'Ground.Front'
  const input = {
    kind: 'window',
    center: 3980,
    width: 900,
    sill: 900,
    height: 1200,
    id: 'Added',
  } as const
  const p = previewAuthoring(patio, key, input, compile)
  assert.ok(p.next.includes('opening Added at 3530 mm'))
  assert.throws(() => previewAuthoring(patio, key, { ...input, center: 1800 }, compile))
  assert.throws(() => previewAuthoring(patio, key, { ...input, id: 'Bad }' }, compile))
  assert.throws(() => previewAuthoring(patio, key, { ...input, center: 3000 }, compile))
  const expression = patio.replace('width 2 m', 'width 1 m + 1 m')
  assert.ok(!editableDimensions(expression, key).some((f) => f.name === 'Light.width'))
  const edited = previewAuthoring(expression, key, { field: 'Light.sill', mm: 950 }, compile)
  assert.equal(edited.next, expression.replace('850 mm', '950 mm'))
  const change = previewAuthoring(patio, 'Ground.Cover', { field: 'rise', mm: 1500 }, compile)
  assert.ok(reconcileEnvelope(change.model).wallM3 < reconcileEnvelope(build(patio)).wallM3)
  assert.throws(() =>
    previewAuthoring(patio, 'Ground.Cover', { field: 'size.x', mm: 5000 }, compile),
  )
})
test('unsupported drainage, swing and compound clearances fail at compile time', () => {
  for (const [a, b] of [
    ['roof hip', 'roof cross'],
    ['downpipe 90', 'downpipe 180'],
    ['overhang 400', 'overhang -1'],
    ['swing left', 'swing wrong'],
    ['fill door', 'fill window'],
    ['eaves 3 m', 'eaves 1 m'],
  ] as const)
    assert.equal(compile(patio.replace(a, b)).success, false, b)
})

import { planSection } from '../web/section.js'

test('plan cuts preserve layered piers, hosted openings and curved frames above the slab', () => {
  function area(mesh: ReturnType<typeof formMesh>, height = 1.2) {
    const { vertices, faces } = planSection(mesh, height)
    return faces.reduce((sum, [i, j, k]) => {
      const [x, y, z] = vertices[i]!,
        [u, v] = vertices[j]!,
        [s, t] = vertices[k]!
      assert.equal(z, height)
      return sum + ((u - x) * (t - y) - (s - x) * (v - y)) / 2
    }, 0)
  }
  const forms = build(connected).floors[0]!.forms!
  const wall = forms[1]!
  const layers = wall.detailing!.layers.map((_, i) => formMesh(wall, i))
  for (const [height, length] of [
    [0.5, 6.8],
    [0.85, 2.8],
    [1.2, 2.8],
  ] as const) {
    const total = layers.reduce((sum, mesh) => sum + area(mesh, height), 0)
    assert.ok(Math.abs(total - length * 0.28) < 1e-7, String(total))
  }
  for (const form of [wall, forms.at(-1)!]) {
    const { frame, panel, lintel } = hostedParts(form)[0]!
    assert.equal(area(lintel!), 0)
    assert.ok(area(panel) > 0)
    assert.equal(frame.filter((piece) => area(piece) > 0).length, 2)
  }
  const gallery = build(readFileSync('examples/advanced.arq', 'utf8')).floors[0]!.forms!
  // Through opening, window void and half-depth recess.
  assert.ok(Math.abs(area(formMesh(gallery[0]!)) - (4.5 * 0.24 - 1.5 * 0.12)) < 1e-7)
  const west = planSection(formMesh(gallery[2]!), 1.2)
  assert.ok(Math.abs(Math.min(...west.vertices.map((p) => p[0])) - 0.08) < 1e-7)
})

import { wallEndpoints, swingConflicts, rainConnections } from '../sdk/index.js'

test('endpoint moves preserve joins, comments and expressions and reject collapsed paths', () => {
  const key = 'Ground.Divider'
  const s = patio.replace('(4.5 m,3.8 m)', '// retain this\n (450 cm,3800 mm)')
  assert.deepEqual(
    wallEndpoints(s, key).map((p) => [p.x, p.y]),
    [
      [3000, 0],
      [4500, 3800],
    ],
  )
  const move = { endpoint: 'end' as const, x: 4200, y: 3700 }
  const p = previewAuthoring(s, key, move, compile)
  assert.equal(p.next, s.replace('(450 cm,3800 mm)', '(4200 mm, 3700 mm)'))
  assert.ok(p.deltaM3 < 0)
  assert.throws(() => previewAuthoring(s, key, { ...move, x: 3000, y: 0 }, compile))
  assert.throws(() => previewAuthoring(s, key, { ...move, x: NaN }, compile))
  assert.deepEqual(
    wallEndpoints(s.replace('450 cm', '400 cm + 50 cm'), key).map((p) => p.endpoint),
    ['start'],
  )
  assert.deepEqual(wallEndpoints(connected, 'Ground.Alcove'), [])
  const shifted = previewAuthoring(patio, 'Ground.Front', { field: 'Light.at', mm: 4300 }, compile)
  assert.equal(shifted.next, patio.replace('Light at 4.8 m', 'Light at 4300 mm'))
})
test('quarter swing uses hinge orientation and ignores walls beyond the leaf', () => {
  const blocked = patio
    .replace('(4.5 m,3.8 m)', '(2 m,0.5 m)')
    .replace('join start Front', '')
    .replace('(3 m,0 m)', '(1 m,0.5 m)')
  assert.deepEqual(swingConflicts(build(patio)), [])
  const hits = swingConflicts(build(blocked))
  assert.ok(hits[0]!.height >= 0 && hits[0]!.height <= 2.14)
  assert.equal(swingConflicts(build(blocked.replace('height 2.7 m', 'height 350 mm'))).length, 1)
  assert.deepEqual(
    hits.map(({ wall, door, obstacle }) => ({ wall, door, obstacle })),
    [{ wall: 'Ground.Front', door: 'Entry', obstacle: 'Ground.Divider' }],
  )
  assert.deepEqual(swingConflicts(build(blocked.replace('swing left', 'swing right'))), [])
})
test('drain coordination checks typed ends, diameter, elevation and duplicate matches', () => {
  const s = patio.replace(
    'form Cover',
    'pipe Drain { system rain_water at (-515 mm,-515 mm) vertical length 1 m diameter 90 mm elevation -1 m }\n form Cover',
  )
  const m = build(s)
  assert.deepEqual(
    rainConnections(m).map((r) => r.status),
    ['aligned', 'open', 'open', 'open'],
  )
  const members = m.floors[0]!.members!,
    pipe = members[0]!
  members.push({ ...pipe, id: 'Second' })
  assert.equal(rainConnections(m)[0]!.status, 'ambiguous')
  members.pop()
  pipe.elevation += 0.002
  assert.equal(rainConnections(m)[0]!.status, 'open')
  assert.equal(
    rainConnections(
      build(s.replaceAll('-515 mm', '-520 mm').replace('diameter 90 mm', 'diameter 100 mm')),
    )[0]!.status,
    'diameter',
  )
  assert.equal(rainConnections(build(s.replace('rain_water', 'cold_water')))[0]!.status, 'open')
})
