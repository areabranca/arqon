import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { compile, renderBrief } from '../sdk/index.js'

const source = readFileSync('examples/interiors.arq', 'utf8')
function model(text: string) {
  const r = compile(text)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return r.model
}

test('rendering brief names rooms, materials and keeps a declared study', () => {
  const brief = renderBrief(source, model(source))
  assert.equal(brief.building, 'Interiors')
  assert.equal(brief.rooms.find((r) => r.id === 'Ground.Living')?.area, 20)
  assert.ok(brief.materials.some((m) => m.id === 'Plasterboard' && m.color === '#F4F2EC'))
  assert.equal(brief.floors[0]!.slabs[0]!.id, 'Ground.@slab')
  assert.equal(brief.study, null)
  assert.match(brief.prompt, /Ground\.Living/)
  assert.match(brief.prompt, /Do not add or remove walls/)
  const studied =
    source +
    '\n// @study {"latitude":41.1,"longitude":-8.6,"north":12,"zone":"Europe/Lisbon","date":"2026-06-21","minute":780,"loadsKN":{},"responsible":{}}\n'
  const withStudy = renderBrief(studied, model(studied))
  assert.equal(withStudy.study?.north, 12)
  assert.match(withStudy.prompt, /North is 12 degrees/)
})

test('read_project returns walls, slabs, materials, elevation and the rendering brief', () => {
  const input =
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'read_project', arguments: {} },
    }) + '\n'
  const out = execFileSync(process.execPath, ['dist/sdk/mcp.js', 'examples/interiors.arq'], {
    input,
    encoding: 'utf8',
  })
  const read = JSON.parse(JSON.parse(out).result.content[0].text)
  const ground = read.floors[0]
  assert.equal(read.building, 'Interiors')
  assert.equal(ground.elevation, 0)
  assert.ok(ground.walls.length > 0)
  assert.equal(ground.slabs[0].id, '@slab')
  assert.ok(read.materials.some((m: { id: string }) => m.id === 'OakSlats'))
  assert.equal(read.render.rooms.length, 4)
  assert.equal(read.study, undefined)
})

test('MCP renders a deterministic floor PNG with roof and view options, rejecting paths and missing floors', () => {
  const frames = [
    {},
    {},
    { roof: true },
    { view: 'top' },
    { floor: 'absent' },
    { path: 'other.arq' },
    { view: 'bad' },
  ]
  const input =
    frames
      .map((args, id) =>
        JSON.stringify({
          id,
          jsonrpc: '2.0',
          method: 'tools/call',
          params: { name: 'render_project', arguments: args },
        }),
      )
      .join('\n') + '\n'
  const result = execFileSync(process.execPath, ['dist/sdk/mcp.js', 'examples/connections.arq'], {
    input,
    encoding: 'utf8',
    maxBuffer: 4000000,
  })
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line).result)
  for (const r of result.slice(0, 4)) {
    assert.equal(r.isError, false)
    const image = r.content[1]
    assert.equal(image.mimeType, 'image/png')
    const png = Buffer.from(image.data, 'base64')
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    assert.equal(png.readUInt32BE(16), 1024)
    assert.equal(png.readUInt32BE(20), 768)
  }
  assert.deepEqual(result[0], result[1])
  for (const r of result.slice(2, 4)) assert.notEqual(r.content[1].data, result[0].content[1].data)
  for (const r of result.slice(4)) assert.equal(r.isError, true)
})

import { sceneJob } from '../sdk/visual.js'
test('visual styles and scene context preserve the same compiled geometry', () => {
  const text = readFileSync('examples/connections.arq', 'utf8')
  const m = model(text)
  const a = sceneJob(m, text, { style: 'realistic' })
  const b = sceneJob(m, text, { style: 'clay', view: 'south', ground: false })
  const c = sceneJob(m, text, { style: 'depth', camera: a.camera })
  assert.deepEqual(a.groups, b.groups)
  assert.equal(a.geometryHash, c.geometryHash)
  assert.deepEqual(a.camera, c.camera)
  assert.equal(c.trees, false)
  assert.ok(a.groups.some((g) => g.texture === 'glass'))
  assert.notEqual(a.geometryHash, sceneJob(m, text, { roof: false }).geometryHash)
  assert.equal(
    new Set(
      ['south', 'east', 'west', 'north', 'top', 'axon'].map((view) =>
        JSON.stringify(sceneJob(m, text, { view }).camera.eye),
      ),
    ).size,
    6,
  )
})
test('named cameras, solar study and strict options', () => {
  const cam = { eye: [3, -8, 2], target: [2, 2, 1], lens: 42 }
  const text = source + '\n// @camera Garden ' + JSON.stringify(cam) + '\n'
  const m = model(text)
  assert.deepEqual(sceneJob(m, text, { view: 'Garden' }).camera, cam)
  for (const args of [
    { view: 'Missing' },
    { camera: { ...cam, lens: -2 } },
    { camera: cam, view: 'top' },
    { trees: 'true' },
    { lighting: 'study' },
    { output: 'a.png' },
    { style: 'depth', sky: true },
  ])
    assert.throws(() => sceneJob(m, text, args))
  const study =
    text +
    '// @study {"latitude":41,"longitude":-8,"north":0,"zone":"Europe/Lisbon","date":"2026-06-21","minute":780}\n'
  assert.ok(sceneJob(m, study, { lighting: 'study' }).sun[2]! > 0)
  assert.throws(() => sceneJob(m, study.replace('780', '0'), { lighting: 'study' }))
})
test('building coordinates include basement, upper roof and flights once', () => {
  const s = readFileSync('examples/materials.arq', 'utf8'),
    m = model(s)
  const j = sceneJob(m, s, { scope: 'building' })
  assert.deepEqual(
    j.storeys.map((f) => f.offset),
    [-3.05, 0, 3.05],
  )
  assert.equal(j.bounds[2], -3.3)
  assert.equal(j.bounds[5], 6.05)
  const each = m.floors.map((f) => sceneJob(m, s, { floor: f.name }))
  assert.equal(
    j.triangles,
    each.reduce((n, f) => n + f.triangles, 0),
  )
  assert.ok(each.every((f) => f.storeys[0]!.offset === 0))
  assert.ok(j.groups.some((g) => g.texture === 'glass'))
  assert.ok(
    j.groups.some(
      (g) =>
        g.color === 0xb67c53 &&
        g.faces.length === 12 * m.floors.reduce((n, f) => n + (f.stair?.steps ?? 0), 0),
    ),
  )
})
test('material and lighting settings preserve geometry, identify finishes and reject unsafe values', () => {
  const s = readFileSync('examples/cedar.arq', 'utf8'),
    m = model(s),
    args = JSON.parse(readFileSync('examples/views/garden.json', 'utf8'))
  const j = sceneJob(m, s, args)
  const raw = sceneJob(m, s, {
    scope: 'building',
    style: 'depth',
    resolution: '4k',
    view: 'Garden',
  })
  assert.deepEqual([j.width, j.height, raw.width, raw.height], [1920, 1080, 3840, 2160])
  assert.deepEqual(j.camera, raw.camera)
  assert.equal(j.geometryHash, raw.geometryHash)
  assert.equal(j.finishes.find((g) => g.id === 'Oak')?.rough, 0.4)
  assert.equal(raw.finishes.find((g) => g.id === 'Lime')?.texture, 'plaster')
  assert.notEqual(j.geometryHash, sceneJob(m, s, { scope: 'building', roof: false }).geometryHash)
  for (const options of [
    { floor: 'Upper', scope: 'building' },
    { materials: { Unknown: {} } },
    { materials: { Oak: { scale: 0 } } },
    { materials: { Oak: { url: 'x' } } },
    { exposure: 8 },
    { lights: [{ at: [1, 2], color: '#FFFFFF', watts: 20 }] },
    { resolution: '8k' },
    { treePositions: [[1, 2, -1]] },
  ])
    assert.throws(() => sceneJob(m, s, options))
})

test('Lounge preserves BIM geometry and camera across empty, furnished and clay views', () => {
  const s = readFileSync('examples/lounge.arq', 'utf8')
  const m = model(s),
    before = JSON.stringify(m)
  const settings = JSON.parse(readFileSync('examples/views/lounge.json', 'utf8'))
  const job = sceneJob(m, s, settings),
    bare = sceneJob(m, s, { ...settings, assets: [] })
  const clay = sceneJob(m, s, {
    profile: 'interior',
    view: 'Salon',
    resolution: '1080p',
    style: 'clay',
    assets: settings.assets,
  })
  assert.equal(job.assets.length, 10)
  assert.equal(job.assetHash, clay.assetHash)
  assert.notEqual(job.assetHash, bare.assetHash)
  assert.deepEqual(job.camera, bare.camera)
  assert.deepEqual(job.camera, clay.camera)
  assert.equal(clay.geometryHash, job.geometryHash)
  assert.equal(bare.geometryHash, job.geometryHash)
  assert.deepEqual(bare.groups, job.groups)
  assert.equal(JSON.stringify(m), before)
  assert.equal(sceneJob(m, s, { profile: 'interior' }).ground, false)
  assert.equal(sceneJob(m, s, { quality: 'final', profile: 'presentation' }).samples, 128)
})

test('asset IDs, placement limits and explicit lighting controls are checked before Blender starts', () => {
  const m = model(source),
    base = { id: 'chair', at: [1, 2, 0] }
  for (const bad of [
    { id: '../file.glb' },
    { path: 'a' },
    { at: [1, 1] },
    { rotation: 361 },
    { size: [0, 1, 1] },
    { color: 'red' },
  ])
    assert.throws(() => sceneJob(m, source, { assets: [{ ...base, ...bad }] }))
  for (const bad of [
    { assets: Array(49).fill(base) },
    { library: 'catalog.json' },
    { temperature: 0 },
    { profile: 'x' },
    { lights: [{ at: [1, 2, 3], target: [1, 2, 3], color: '#dddddd', watts: 20 }] },
  ])
    assert.throws(() => sceneJob(m, source, bad))
  assert.throws(() => sceneJob(m, source, { assets: [{ ...base, id: 'AB_stool' }] }))
  assert.equal(
    sceneJob(
      m,
      source,
      { assets: [{ ...base, id: 'AB_stool' }] },
      { models: ['AB_stool'], maps: {} },
    ).assets.length,
    1,
  )
})

import { readCatalogue, schedule, calibrate } from '../sdk/catalogue.js'
const settings36 = JSON.parse(readFileSync('examples/views/calibrated.json', 'utf8'))
test('Local catalogue binds product colours and integer prices without changing the model', () => {
  const s = readFileSync('examples/lounge.arq', 'utf8'),
    m = model(s),
    original = JSON.stringify(m)
  const j = sceneJob(m, s, settings36),
    plain = sceneJob(m, s, { view: 'Salon', resolution: '1080p' })
  assert.equal(j.proposal?.subtotalCents, 487500)
  assert.equal(j.proposal?.lines.length, 9)
  assert.equal(j.proposal?.lines.find((p) => p.asset === 'curtain')?.quantity, 2)
  assert.equal(j.assets[0]?.color, '#b2a08c')
  assert.equal(j.geometryHash, plain.geometryHash)
  assert.deepEqual(j.camera, plain.camera)
  assert.equal(j.enhance, true)
  assert.equal(plain.enhance, false)
  assert.equal(JSON.stringify(m), original)
  assert.throws(() => sceneJob(m, s, { style: 'depth', enhance: true }))
  assert.throws(() => sceneJob(m, s, { enhance: 1 }))
  assert.throws(() => sceneJob(m, s, { assets: settings36.assets }))
  assert.throws(() => sceneJob(m, s, { calibration: { Other: {} } }))
})
test('Import rejects duplicate references, incompatible placements and invalid prices', () => {
  const c = readCatalogue(settings36.catalogue),
    p = c.products[0]!
  for (const list of [
    [p, p],
    [{ ...p, unitCents: -1 }],
    [{ ...p, unitCents: 0.1 }],
    [{ ...p, color: 'not-hex' }],
  ])
    assert.throws(() => readCatalogue({ ...c, products: list }))
  assert.throws(() => schedule(c, [{ id: 'plant', sku: p.sku }]))
  assert.throws(() => schedule(c, [{ id: p.asset, sku: 'unknown' }]))
  assert.throws(() => schedule(c, [{ id: p.asset, sku: p.sku, color: '#123456' }]))
  const q = schedule({ ...c, products: [{ ...p, unitCents: null }] }, [
    { id: p.asset, sku: p.sku },
    { id: 'table' },
  ])
  assert.equal(q.unmatched, 1)
  assert.deepEqual(q.missing, [p.sku])
  assert.equal(q.complete, false)
})
test('Swatch calibration works in linear light and reports clipping', () => {
  assert.equal(calibrate('#a36237', '#616262', '#616262').color, '#a36237')
  assert.equal(calibrate('#888888', '#888888', '#998877').color, '#998877')
  assert.equal(calibrate('#ffffff', '#555555', '#dddddd').clipped, true)
  assert.throws(() => calibrate('#123456', '#000000', '#abcdef'))
})

import { facade, choices, systems } from '../sdk/facade.js'
import { sceneGeometry } from '../sdk/preview.js'
for (const kind of choices)
  test('Exterior variant ' + kind + ' keeps both storeys, openings and camera', () => {
    const source = readFileSync('examples/cedar.arq', 'utf8') + '\n// exterior Base\n'
    const before = model(source)
    const text = facade(source, kind)
    const next = model(text)
    assert.ok(text.endsWith('// exterior Base\n'))
    const dimensions = systems[kind].reduce((sum, [, mm]) => sum + mm, 0)
    assert.equal(
      dimensions,
      { masonry: 305, lsf: 297, icf: 315, concrete: 305, timber: 295, clt: 295 }[kind],
    )
    for (const [i, f] of next.floors.entries()) {
      assert.deepEqual(
        f.walls.map((w) => w.openings),
        before.floors[i]!.walls.map((w) => w.openings),
      )
      assert.ok(f.walls.every((w) => Math.abs(w.thickness * 1000 - dimensions) < 1e-6))
    }
    const opts = JSON.parse(readFileSync('examples/views/facade.json', 'utf8'))
    const job = sceneJob(next, text, opts)
    assert.equal(job.profile, 'exterior')
    assert.equal(job.storeys.length, 2)
    assert.deepEqual(job.camera.eye, [13, -20, 1.65])
    assert.ok(job.finishes.some((g) => g.id === 'ArqRenderCoat'))
    const { ids, triangles } = sceneGeometry(next, 'Ground', true, true)
    for (const [axis, coordinate, sign] of [
      [0, 0, -1],
      [0, 12, 1],
      [1, 0, -1],
      [1, 7, 1],
    ] as const) {
      for (const outside of [true, false]) {
        const plane = coordinate + (sign * (outside ? 1 : -1) * dimensions) / 2000
        const id = outside ? 'ArqRenderCoat' : 'Arq' + systems[kind].at(-1)![0]
        assert.ok(
          triangles.some(
            ([a, b, c], i) =>
              ids[i] === id && [a, b, c].every((p) => Math.abs(p[axis] - plane) < 1e-6),
          ),
        )
      }
    }
  })
test('Facade defaults support rooms, skip explicit geometry and avoid identifier collisions', () => {
  const s = readFileSync('examples/cedar.arq', 'utf8')
  const implicit = model(facade(readFileSync('examples/courtyard.arq', 'utf8'), 'lsf'))
  assert.ok(implicit.floors[0]!.walls.some((w) => w.assembly === 'ArqEnvelope'))
  assert.ok(implicit.floors[0]!.walls.some((w) => w.assembly !== 'ArqEnvelope'))
  assert.throws(
    () => facade(readFileSync('examples/connections.arq', 'utf8'), 'lsf'),
    /explicit walls/,
  )
  const v = facade(facade(s, 'icf'), 'lsf')
  assert.equal(model(v).floors[0]!.walls[0]!.assembly, 'ArqXEnvelope')
})

import { junction, detailBook, diagrams } from '../sdk/junctions.js'
test('Section through a Cedar opening measures the cantilever, jamb and flat roof', () => {
  const m = model(facade(readFileSync('examples/cedar.arq', 'utf8'), 'icf'))
  const f = m.floors[0]!,
    g = m.floors[1]!
  const d = junction(m, f, f.walls.find((w) => w.id === 'GardenWall')!, 'LightA')
  assert.equal(d.joints.filter((j) => j.kind === 'L').length, 2)
  assert.equal(d.foot[0]!.overlap, 0.1575)
  assert.equal(d.head[0]!.overlap, 0.315)
  assert.equal(d.head[0]!.thickness, 0.28)
  assert.equal(d.opening!.frameSection.depth, 0.085)
  assert.equal(Math.round(d.opening!.frameSection.reveal * 1000), 115)
  assert.equal(diagrams(d).length, 7)
  assert.ok(diagrams(d).every((x) => !x.svg.includes('NaN')))
  const roof = junction(m, g, g.walls.find((w) => w.id === 'Front')!, 'Ribbon')
  assert.equal(roof.head[0]!.id, '@roof')
  assert.equal(roof.head[0]!.thickness, 0.25)
  assert.ok(Math.abs(roof.head[0]!.bottom - roof.top) < 1e-6)
})
test('Declared sills use the same material and dimensions in section and render', () => {
  const m = model(readFileSync('examples/sills.arq', 'utf8')),
    f = m.floors[0]!
  const host = f.walls.find((w) => w.id === 'LivingSouth')!
  const d = junction(m, f, host, 'Garden')
  assert.equal(d.opening!.sillPiece?.depth, 0.32)
  assert.match(detailBook(m), /GardenSill/)
  const original = sceneGeometry(m, f.name, true, true)
  f.sills = []
  assert.equal(
    sceneGeometry(m, f.name, true, true).triangles.length + 60,
    original.triangles.length,
  )
  assert.throws(() => junction(m, f, host, 'wrong'))
})
test('Detail book escapes labels and keeps non-opening walls', () => {
  const m = model(readFileSync('examples/cedar.arq', 'utf8'))
  m.building = '<bad>'
  assert.match(detailBook(m), /&lt;bad&gt;/)
  assert.match(detailBook(m), /Living.west/)
})

import { physical } from '../sdk/physical.js'
test('Construction studies keep openings empty on both floors', () => {
  const source = readFileSync('examples/cedar.arq', 'utf8')
  assert.equal(physical(model(source)).count, 0)
  for (const kind of choices) {
    const text = facade(source, kind),
      m = model(text),
      p = physical(m)
    assert.equal(p.walls.length, 8)
    for (const item of p.walls) {
      assert.equal(item.system, kind)
      const wall = m.floors
        .find((f) => f.name === item.floor)!
        .walls.find((w) => w.id === item.wall)!
      assert.ok(item.parts.some((q) => q.phase === 0))
      for (const q of item.parts) {
        assert.ok(
          q.width > 0 &&
            q.depth > 0 &&
            q.height > 0 &&
            q.y >= 0 &&
            q.y + q.depth <= Math.round(1000 * wall.thickness) &&
            q.z >= 0 &&
            q.z + q.height <= Math.round(1000 * wall.height),
        )
        for (const o of wall.openings)
          assert.ok(
            q.x + q.width <= Math.round(o.offset * 1000) ||
              q.x >= Math.round((o.offset + o.width) * 1000) ||
              q.z + q.height <= Math.round(o.sill * 1000) ||
              q.z >= Math.round((o.sill + o.height) * 1000),
            kind + ' ' + item.id + ' ' + q.kind,
          )
      }
    }
    const hash = (constructionPhase: string) =>
      sceneJob(m, text, { scope: 'building', constructionPhase }).geometryHash
    assert.notEqual(hash('structure'), hash('finish'))
    assert.equal(hash('finish'), sceneJob(m, text, { scope: 'building' }).geometryHash)
    assert.throws(() => hash('unknown'))
  }
})

import { connections, footings } from '../sdk/supports.js'
const portico = readFileSync('examples/portico.arq', 'utf8')
test('Portico traces both columns, beam seats, front projection and roof', () => {
  for (const k of choices) {
    const text = facade(portico, k),
      m = model(text)
    const report = connections(m, footings(text))
    assert.equal(report.joints.length, 8)
    assert.deepEqual(
      report.points.map((q) => q.below),
      [['WestPad'], ['EastPad'], ['Ground/WestPost'], ['Ground/EastPost']],
    )
    const front = report.spans.filter((q) => q.id === 'Upper/Front')
    assert.deepEqual(
      front.filter((q) => q.state === 'transfer').map((q) => q.dx),
      [0.85, 0.85],
    )
    assert.ok(front.some((q) => q.below.includes('Ground/Transfer')))
    assert.ok(front.some((q) => q.above?.includes('Upper/@roof')))
    assert.ok(report.spans.some((q) => q.above?.includes('Upper/@slab/Studio')))
    assert.ok(
      !report.spans.some(
        (q) => q.id === 'Ground/GardenWall' && q.face === 'base' && q.x < 2.55 && q.x + q.dx > 1.15,
      ),
    )
  }
})
test('Missing east post breaks one beam seat and moving pad breaks column contact', () => {
  const text = portico.replace(/ *column EastPost.*\n/, '')
  const p = connections(model(text), footings(text))
  assert.deepEqual(
    p.points.filter((q) => q.state === 'gap').map((q) => [q.id, q.end]),
    [['Ground/Transfer', 1]],
  )
  const moved = connections(model(portico), footings(portico.replace('11.5,-1.5', '13.5,-1.5')))
  assert.deepEqual(
    moved.points.filter((q) => q.state === 'gap').map((q) => q.id),
    ['Ground/EastPost'],
  )
  assert.equal(connections(model(portico)).points.filter((q) => q.state === 'gap').length, 2)
})
test('Wall contacts split at slab voids and distinguish unknown foundations', () => {
  const m = model(portico)
  const f = m.floors[0]!
  f.construction = {
    boundary: [
      [-1, -1],
      [13, -1],
      [13, 8],
      [-1, 8],
    ],
    voids: [
      [
        [3, -0.25],
        [4, -0.25],
        [4, 0.25],
        [3, 0.25],
      ],
    ],
    netArea: 125.5,
  }
  const p = connections(m)
  assert.ok(
    p.spans.some(
      (s) =>
        s.id === 'Ground/GardenWall' &&
        s.face === 'base' &&
        s.state === 'gap' &&
        s.x === 3 &&
        s.dx === 1,
    ),
  )
  assert.ok(p.spans.some((s) => s.state === 'unknown'))
})
test('Footing annotations validate and only affect construction views', () => {
  for (const s of [
    '// @footing A [0,0,0,0,1,1]',
    '// @footing A [1]',
    '// @footing WestPad [0,0,0,1,1,1]',
    '// @footing nope',
  ])
    assert.throws(() => footings(portico + '\n' + s))
  const t = facade(portico, 'lsf'),
    m = model(t)
  const hash = (source: string, constructionPhase: string) =>
    sceneJob(m, source, { scope: 'building', constructionPhase }).geometryHash
  assert.notEqual(hash(t, 'structure'), hash('', 'structure'))
  assert.equal(hash(t, 'finish'), hash('', 'finish'))
})

test('CLI and plugin report original support geometry, including mixed wall joints', () => {
  const text = portico.replace(
    'wall Rear { side Living north }',
    'wall Rear { side Living north assembly Shell }',
  )
  const r = compile(text)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  const call = {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'read_project', arguments: { supports: true, source: text } },
  }
  const reply = JSON.parse(
    execFileSync(process.execPath, ['dist/sdk/mcp.js', '--plugin'], {
      input: JSON.stringify(call) + '\n',
      encoding: 'utf8',
    }),
  )
  assert.equal(reply.result.isError, false)
  const result = JSON.parse(reply.result.content[0].text)
  assert.deepEqual(result.connections, connections(r.model, footings(text)))
  assert.ok(
    result.connections.joints.some((q: { systems: string[] }) => q.systems[0] !== q.systems[1]),
  )
})

import { moments } from '../sdk/bearing.js'
import { intervals, section } from '../web/bearing-section.js'

test('Offset footings expose partial contact even when centre probe misses', () => {
  const pads = footings(portico)
  pads[0]!.x = 0.05
  const r = connections(model(portico), pads)
  const p = r.bearings.find((v) => v.id === 'Ground/WestPost')!
  assert.equal(r.points[0]?.state, 'gap')
  assert.equal(p.nominal.area, 0.09)
  assert.equal(p.direct.area, 0.03)
  assert.equal(p.direct.status, 'partial-contact')
  assert.deepEqual(p.direct.offsetMm, [100, 0])
  pads.push({ ...pads[0]!, id: 'OverlappingPad' })
  assert.equal(connections(model(portico), pads).bearings[0]!.direct.area, 0.03)
  for (const pad of pads) pad.x = 0.15
  const miss = connections(model(portico), pads).bearings[0]!
  assert.equal(miss.direct.status, 'none')
  assert.equal(miss.direct.offsetMm, null)
})

test('Six systems reconcile layers, direct slab and aligned beam footprints', () => {
  for (const k of choices) {
    const m = model(facade(portico, k))
    const r = connections(m, footings(portico))
    const front = r.bearings.find((v) => v.id === 'Upper/Front' && v.face === 'base')!
    assert.equal(front.system, k)
    assert.equal(front.direct.coverage, 0.5)
    assert.ok(
      Math.abs(front.layers.reduce((n, l) => n + l.contactArea, 0) - front.direct.area) < 1e-8,
    )
    assert.equal(front.layers.length, systems[k].length)
    const rear = r.bearings.find((v) => v.id === 'Upper/Back' && v.face === 'base')!
    assert.ok(rear.layers.some((l) => l.sameMaterialArea > 0))
    assert.ok(front.layers.every((l) => l.sameMaterialArea === 0))
    assert.equal(
      r.bearings.filter((v) => v.kind === 'beam' && v.direct.status === 'full').length,
      2,
    )
    if (k === 'lsf') {
      assert.equal(front.nominal.area, 4.158)
      assert.equal(front.direct.area, 2.079)
      assert.equal(front.projected.area, 1.82655)
      assert.deepEqual(front.direct.offsetMm, [0, 74.25])
      assert.match(section(front, 0.5, 5), /1:5 · A–A/)
      assert.match(section(front, 0.5, 10), /1:10 · A–A/)
      assert.match(section(front, 0.5, 5), /148.5 mm/)
    }
  }
})
test('Signed moments and scanlines subtract holes even with identical winding', () => {
  const p: Parameters<typeof moments>[0] = [
    [
      [
        [0, 0],
        [4, 0],
        [4, 3],
        [0, 3],
      ],
      [
        [0.5, 1],
        [1.5, 1],
        [1.5, 2],
        [0.5, 2],
      ],
    ],
  ]
  assert.deepEqual(moments(p), { area: 11, centroid: [2.090909091, 1.5] })
  assert.deepEqual(intervals(p, true, 1), [
    [0, 1],
    [2, 3],
  ])
})
test('A slab void clips projected contacts too', () => {
  const m = model(facade(portico, 'lsf'))
  m.floors[1]!.construction = {
    netArea: 111.9,
    boundary: [
      [-1, -1],
      [13, -1],
      [13, 7],
      [-1, 7],
    ],
    voids: [
      [
        [1, -0.98],
        [2, -0.98],
        [2, -0.88],
        [1, -0.88],
      ],
    ],
  }
  const b = connections(m).bearings.find((v) => v.id === 'Upper/Front' && v.face === 'base')!
  assert.equal(b.direct.area, 1.979)
  assert.equal(b.projected.area, 1.72655)
})

import { thermal, insulation } from '../sdk/thermal.js'
const junctionSource = readFileSync('examples/junctions.arq', 'utf8')
test('Junctions group coincident wall ends, screen only exterior bands and keep return proposals separate', () => {
  const m = model(junctionSource),
    snapshot = JSON.stringify(m)
  const r = thermal(m, insulation(junctionSource))
  assert.equal(JSON.stringify(m), snapshot)
  assert.equal(new Set(r.findings.map((q) => q.id)).size, r.findings.length)
  const corners = r.findings.filter((q) => q.kind === 'L')
  assert.equal(corners.length, 8)
  assert.ok(
    corners.every((q) => q.status === 'gap' && q.gapMm === 77.782 && q.candidate?.length === 2),
  )
  assert.equal(r.findings.filter((q) => q.kind === 'T' && q.status === 'contact').length, 4)
  assert.equal(r.findings.filter((q) => q.kind === 'X' && q.status === 'internal').length, 1)
  assert.equal(r.findings.filter((q) => q.kind === 'roof').length, 4)
  assert.ok(
    r.findings.some((q) => q.kind === 'slab' && q.throughMm === 250 && q.status === 'review'),
  )
})
test('Opening returns distinguish thresholds, jambs, heads and unverified sill details', () => {
  const r = thermal(model(junctionSource), ['Cork'])
  assert.equal(r.findings.filter((a) => a.opening).length, 12)
  assert.equal(r.findings.find((a) => a.kind === 'threshold')?.trim, 'Threshold')
  assert.equal(
    r.findings.find((a) => a.kind === 'sill' && a.opening === 'Garden')?.trimDepthMm,
    360,
  )
  assert.equal(r.findings.find((a) => a.kind === 'sill' && a.opening === 'East')?.trim, undefined)
  assert.equal(r.findings.filter((a) => a.kind === 'head').length, 3)
  assert.equal(r.findings.filter((a) => a.kind.startsWith('jamb')).length, 6)
})
test('Insulation is opt-in on custom assemblies and oriented outwards on all six systems', () => {
  const m = model(junctionSource)
  assert.ok(
    thermal(m)
      .findings.filter((a) => a.kind === 'L')
      .every((a) => a.status === 'unknown' && a.gapMm === undefined),
  )
  assert.throws(() => thermal(m, ['Unknown']))
  assert.throws(() => insulation('// @insulation'))
  for (const k of choices) {
    const b = model(facade(junctionSource, k))
    const geometry = connections(b)
    const f = thermal(b, [], geometry)
    for (const row of f.floors[0]!.walls.filter((w) => w.external)) {
      const band = row.bands.find((l) => l.insulated)!
      assert.ok(band.x + band.width < 0 || band.y + band.depth < 0 || band.y > 8 || band.x > 10)
      const base = geometry.bearings.find((v) => v.id === row.id && v.face === 'base')!
      assert.equal(base.layers[1]?.contactArea, 0)
    }
  }
})
test('MCP returns the same read-only thermal report and rejects ambiguous options', () => {
  const calls = [{ thermal: true }, { thermal: true, supports: true }, { thermal: 'yes' }].map(
    (options, i) =>
      JSON.stringify({
        jsonrpc: '2.0',
        id: i + 1,
        method: 'tools/call',
        params: { name: 'read_project', arguments: { ...options, source: junctionSource } },
      }),
  )
  const replies = execFileSync(process.execPath, ['dist/sdk/mcp.js', '--plugin'], {
    input: calls.join('\n') + '\n',
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l).result)
  assert.deepEqual(
    replies.map((q) => q.isError),
    [false, true, true],
  )
  assert.deepEqual(
    JSON.parse(replies[0].content[0].text).thermal,
    thermal(model(junctionSource), ['Cork']),
  )
})

import { toggleReturn } from '../sdk/returns.js'
import { billOfQuantities } from '../sdk/bill.js'
const detailed = readFileSync('examples/returns.arq', 'utf8')
test('authored insulation connects quantities, source and rendered solids', () => {
  const m = model(detailed),
    r = thermal(m, ['Cork'])
  assert.equal(r.findings.filter((q) => q.status === 'authored').length, 7)
  assert.equal(r.returns.pieces.length, 9)
  assert.deepEqual(
    r.returns.quantities.map((q) => [q.volumeM3, q.areaM2]),
    [
      [0.105001, 1.83005],
      [0.2, 2.5],
    ],
  )
  const rows = billOfQuantities(m).filter((r) => r.detail?.startsWith('Return'))
  assert.equal(rows.length, 3)
  assert.equal(rows.find((r) => r.floor === 'Upper')?.quantity, 2.5)
  const spec = { target: 'Ground/Front/Garden/head', mm: 20 }
  const next = toggleReturn(detailed, spec)
  const jamb = (s: string) =>
    thermal(model(s), ['Cork']).returns.pieces.find((p) => p.target.endsWith('jamb-start'))!
  assert.equal(jamb(next).height, 1.5)
  assert.equal(jamb(detailed).height, 1.48)
  assert.equal(jamb(detailed.replace('offset 2.5 m', 'offset 2.6 m')).x, jamb(detailed).x + 0.1)
  assert.deepEqual(
    thermal(model(toggleReturn(next, spec)), ['Cork']).returns.quantities,
    r.returns.quantities,
  )
  assert.notEqual(
    sceneJob(m, detailed, { scope: 'building' }).geometryHash,
    sceneJob(model(next), next, { scope: 'building' }).geometryHash,
  )
})
test('invalid insulation returns are never applied partially', () => {
  for (const [extra, re] of [
    ['{"target":"Ground/Front/Entry/threshold","mm":10}', /collision with Threshold/],
    ['{"target":"Ground/Front/Entry/head","mm":100}', /frame width/],
    ['{"target":"Ground/L/0,0"}', /Duplicate/],
    ['{"target":"missing"}', /missing/],
    ['{', /JSON/],
  ] as const) {
    const r = compile(detailed + '\n// @return ' + extra)
    assert.equal(r.success, false)
    assert.equal(r.diagnostics[0]?.code, 'R044')
    assert.match(r.diagnostics[0]!.message, re)
  }
})

import { configuration, recipe } from '../studio/construction.js'
import { components, shown, standardView } from '../web/construction-view.js'

test('building, floor and wall construction edits persist and preserve wall overrides', () => {
  const source = readFileSync('examples/house.arq', 'utf8')
  const set = (
    s: string,
    target: { floor?: string; wall?: string },
    k: 'lsf' | 'masonry' | 'icf',
  ) => configuration(s, model(s), target, recipe(k), compile)
  const b = set(source, {}, 'masonry')
  const g = set(b.next, { floor: 'Ground' }, 'lsf')
  const w = set(g.next, { floor: 'Ground', wall: 'Front' }, 'icf')
  const next = set(w.next, {}, 'masonry')
  const ground = model(next.next).floors[0]!
  assert.equal(ground.walls.find((q) => q.id === 'Front')?.assembly, w.id)
  assert.equal(ground.walls.find((q) => q.id === 'Car')?.assembly, b.id)
  assert.equal(set(next.next, {}, 'masonry').next, next.next)
  assert.ok(model(g.next).floors[0]!.walls.some((q) => q.assembly === g.id))
  assert.equal(model(next.next).assemblies.length, 3)
})
test('configure an unnamed side and reject invalid layer edits', () => {
  const s = readFileSync('examples/house.arq', 'utf8')
  const m = model(s),
    floor = m.floors[0]!
  const wall = floor.walls.find((w) => w.sides.length === 1 && w.id.includes(':'))!
  const r = configuration(s, m, { floor: floor.name, wall: wall.id }, recipe('clt'), compile)
  assert.ok(model(r.next).floors[0]!.walls.some((w) => w.id === r.wallName && w.assembly === r.id))
  assert.throws(() => configuration(s, m, {}, [{ material: 'EPDM', mm: -2 }], compile))
})
test('construction modes classify membrane and insulation and expose actual stud phases', () => {
  const s = readFileSync('examples/house.arq', 'utf8')
  const m = model(configuration(s, model(s), {}, recipe('lsf'), compile).next)
  const wall = m.floors[0]!.walls.find((w) => w.id === 'Front')!
  const parts = components(m, wall, { ...standardView, mode: 'structure' }, 3000)!
  assert.ok(parts.some((p) => p.kind === 'Perfil C'))
  assert.ok(parts.every((p) => p.phase === 0))
  assert.ok(shown('ArqEPDM', new Set(), { ...standardView, mode: 'waterproofing' }))
  assert.ok(shown('Cork', new Set(['Cork']), { ...standardView, mode: 'insulation' }))
  assert.ok(!shown('Brick', new Set(), { ...standardView, mode: 'insulation' }))
})

import { membraneReport } from '../sdk/membranes.js'
const water = readFileSync('examples/waterproofing.arq', 'utf8')
test('developed strips include folds and laps in the bill and conserve volume', () => {
  const m = model(water)
  const report = membraneReport(m)
  assert.deepEqual(report.issues, [{ id: 'EastBelow', kind: 'gap', at: 2980, mm: 40 }])
  assert.deepEqual(
    report.quantities.find((q) => q.material === 'EPDM'),
    { material: 'EPDM', grossM2: 65.8418, coveredM2: 65.224, overlapM2: 0.6178, gapM2: 0.056 },
  )
  assert.equal(report.runs.length, 6)
  for (const r of report.runs) {
    const volume = r.pieces.reduce((a, p) => a + p.width * p.depth * p.height, 0)
    assert.ok(Math.abs(volume - (r.grossM2 * r.mm) / 1000) < 1e-9)
  }
  const rows = billOfQuantities(m).filter((r) => r.detail?.startsWith('Membrane'))
  assert.ok(rows.some((r) => r.quantity === 50.042))
})
test('lap target is exact, with distinct short, excess and termination findings', () => {
  const fix = (n: number) => water.replace('2980],[3020', n + '],[3000')
  const issues = (n: number) => membraneReport(model(fix(n))).issues
  assert.deepEqual(issues(3100), [])
  assert.equal(issues(3099)[0]?.kind, 'short')
  assert.equal(issues(3101)[0]?.kind, 'excess')
  assert.deepEqual(
    membraneReport(model(fix(3000.1).replace('6000]],"lap":100', '6000]],"lap":0.1'))).issues,
    [],
  )
  assert.equal(
    membraneReport(model(fix(3100).replace('[-151,3400]]', '[-151,3395]]'))).issues[0]?.mm,
    5,
  )
  const hash = (s: string) => sceneJob(model(s), s, { scope: 'building' }).geometryHash
  assert.notEqual(hash(water), hash(fix(3100)))
})
test('reject ambiguous strips, diagonal folds and unresolved membrane identities', () => {
  for (const bad of [
    water.replace('EastBelow', 'Foot'),
    water.replace('2980],[3020', '4000],[2000,4500],[3000'),
    water.replace('1,1200', '2,1200'),
    water.replace('Ground/East', 'Ground/Missing'),
    water.replace('"connect":"Cap"', '"connect":"Missing"'),
  ]) {
    const result = compile(bad)
    assert.equal(result.success, false)
    assert.equal(result.diagnostics[0]?.code, 'M048')
  }
})

import { drainage } from '../sdk/drainage.js'
import { sectionBuilder as roofSection } from '../sdk/sections.js'
const terrace = readFileSync('examples/drainage.arq', 'utf8')
const drained = terrace.replace('4750', '4000')
test('roof grade changes developed area, quantities and geometry while keeping normal thickness', () => {
  const m = model(terrace),
    d = drainage(m)[0]!,
    r = membraneReport(m).runs[0]!
  assert.equal(d.planM2, 50.6)
  assert.equal(d.fallMm, 126.5)
  assert.equal(d.surfaceM2, 50.610118988)
  assert.ok(Math.abs(r.grossM2 - 6.325 * 8.1 * Math.hypot(1, 0.02)) < 1e-8)
  assert.equal(d.outletZmm! - d.lowZmm, 3.75)
  assert.deepEqual(d.issues, ['missedLow'])
  assert.deepEqual(drainage(model(drained))[0]!.issues, [])
  const rows = billOfQuantities(m)
  for (const item of ['gutter', 'downpipe', 'floor_drain'])
    assert.ok(rows.some((x) => x.item === item))
  const hash = (s: string) => sceneJob(model(s), s, { scope: 'building' }).geometryHash
  assert.notEqual(hash(terrace), hash(drained))
})
test('roof and gutter screening distinguishes missing outlet, reverse and gaps', () => {
  for (const [a, b, kind] of [
    ['4000,"width"', 'null,"width"', 'noOutlet'],
    ['"slope":2', '"slope":0', 'flat'],
    ['"slope":2', '"slope":-1', 'reverse'],
    ['"gutterSlope":0.5', '"gutterSlope":0', 'levelGutter'],
    ['4100', '3950', 'gap'],
    ['4100', '4050', 'lap'],
  ] as const) {
    const report = thermal(model(drained.replace(a, b)), ['Cork'])
    assert.deepEqual(report.drainage[0]!.issues, [kind])
    if (kind === 'noOutlet') assert.equal(report.drainage[0]?.pipeM, 0)
  }
})
test('assembly cuts include pitched membrane, gutter and aligned outlet', () => {
  const m = model(drained),
    report = thermal(m, ['Cork'])
  const drawing = roofSection(
    m,
    report,
  )(report.findings.find((f) => f.id === 'Ground/Front/top/roof')!)!
  for (const k of ['gutter', 'outlet', 'downpipe', 'EPDM'])
    assert.ok(
      drawing.profiles.some((p) => p.polygon && p.label.endsWith(k)),
      k,
    )
})
test('invalid drainage declarations fail at source', () => {
  for (const bad of [
    terrace.replace('4750', '9000'),
    terrace.replace('160', '20'),
    terrace.replace('"roof":"Terrace"', '"roof":"Unknown"'),
    terrace.replace('"discharge":0', '"discharge":4000'),
    terrace + terrace.slice(terrace.indexOf('// @drainage')),
  ]) {
    const result = compile(bad)
    assert.equal(result.success, false)
    assert.equal(result.diagnostics[0]?.code, 'D049')
  }
})

import { catchments } from '../sdk/catchments.js'
const twins = readFileSync('examples/catchments.arq', 'utf8')
function roofStudy(points: number[][], faces: number[][], outlets: number[] = []) {
  return (
    twins.split('// @catchment')[0] +
    '// @catchment ' +
    JSON.stringify({ id: 'Test', floor: 'Ground', mm: 100, points, faces, outlets }) +
    '\n'
  )
}
test('two hoppers conserve plan and developed area and expose a lost outlet', () => {
  const m = model(twins)
  const c = catchments(m)[0]!
  assert.deepEqual(
    c.basins.map((b) => [b.target, b.planM2]),
    [
      ['outlet/6', 18],
      ['outlet/7', 30],
    ],
  )
  assert.equal(c.planM2, 48)
  assert.ok(Math.abs(c.basins.reduce((s, b) => s + b.surfaceM2, 0) - c.surfaceM2) < 1e-8)
  assert.equal(c.edges.filter((e) => e.kind === 'ridge').length, 1)
  assert.equal(c.edges.filter((e) => e.kind === 'valley').length, 8)
  assert.equal(c.issues.length, 0)
  const open = twins.replace('[6,7]', '[7]')
  const broken = thermal(model(open)).catchments[0]!
  assert.equal(broken.unassignedM2, 18)
  assert.equal(broken.issues[0]?.target, 'pond/6')
  assert.equal(broken.basins[0]?.planM2, 30)
  assert.ok(billOfQuantities(m).some((r) => r.item === 'roof' && r.quantity === 4.8))
  assert.notEqual(
    sceneJob(m, twins, { scope: 'building', roof: true }).geometryHash,
    sceneJob(model(open), open, { scope: 'building', roof: true }).geometryHash,
  )
})
test('clip one face into two free discharge edges', () => {
  const s = roofStudy(
    [
      [0, 0, 3200],
      [4000, 0, 3600],
      [0, 4000, 3600],
    ],
    [[0, 1, 2]],
  )
  const c = catchments(model(s))[0]!
  assert.deepEqual(
    c.basins.map((b) => b.planM2),
    [4, 4],
  )
  assert.equal(c.unassignedM2, 8)
})
test('route across a triangulation seam and report plateaus and unused drains', () => {
  const p = [
      [0, 0, 3600],
      [6000, 0, 3600],
      [6000, 4000, 3200],
      [0, 4000, 3200],
    ],
    f = [
      [0, 1, 2],
      [0, 2, 3],
    ]
  const c = catchments(model(roofStudy(p, f)))[0]!
  assert.deepEqual(
    c.basins.map((b) => [b.target, b.planM2]),
    [['edge/2/3', 24]],
  )
  const flat = catchments(
    model(
      roofStudy(
        p.map((a) => [a[0]!, a[1]!, 3500]),
        f,
        [0],
      ),
    ),
  )[0]!
  assert.equal(flat.unassignedM2, 24)
  assert.equal(flat.issues.length, 3)
})
test('sloping convex creases are hips and level concave creases remain unresolved', () => {
  const p = [
      [0, 0, 3600],
      [4000, 0, 3200],
      [4000, 4000, 3500],
      [0, 4000, 3200],
    ],
    f = [
      [0, 1, 2],
      [0, 2, 3],
    ]
  assert.ok(catchments(model(roofStudy(p, f)))[0]!.edges.some((e) => e.kind === 'hip'))
  const valley = catchments(
    model(
      roofStudy(
        p,
        f.map((_, i) => (i ? [1, 2, 3] : [0, 1, 3])),
      ),
    ),
  )[0]!
  assert.equal(valley.issues[0]!.target, 'level/1/3')
})
test('reject duplicate faces, invalid outlets, T junctions, reversed and disconnected faces', () => {
  const p = [
      [0, 0, 3200],
      [4000, 0, 3200],
      [0, 4000, 3200],
    ],
    f = [[0, 1, 2]]
  for (const s of [
    roofStudy(p, [...f, ...f]),
    roofStudy(p, f, [5]),
    roofStudy(p, [[0, 2, 1]]),
    roofStudy([...p, [2000, 2000, 3200], [4000, 4000, 3200]], [...f, [1, 4, 3]]),
    roofStudy([...p, ...p.map(([x, y, z]) => [x! + 6000, y!, z!])], [...f, [3, 4, 5]]),
  ]) {
    const r = compile(s)
    assert.equal(r.success, false)
    assert.equal(r.diagnostics[0]?.code, 'C050')
  }
})

import { stormwater } from '../sdk/stormwater.js'
const rainSource = readFileSync('examples/stormwater.arq', 'utf8')
function rainStudy(...ids: string[]) {
  return rainSource.replace('"blocked":[]', '"blocked":' + JSON.stringify(ids))
}
const network = (src: string) => stormwater(model(src))[0]!
test('primary collectors merge once, scenario rainfall follows active paths', () => {
  const n = network(rainSource)
  assert.deepEqual(n.issues, [])
  assert.equal(n.pipes.find((p) => p.from === 'J')!.areaM2, 48)
  assert.equal(n.outfalls[0]?.rainLitresPerSecond, 0.8)
  assert.equal(n.pipes[0]?.lengthM, 3.5)
  assert.equal(n.pipes[0]?.slopePercent, null)
  assert.equal(network(rainSource.replace('"rain":60,', '')).outfalls[0]?.rainLitresPerSecond, null)
  const m = model(rainStudy('R6'))
  const d = thermal(m).stormwater[0]!
  assert.deepEqual(
    d.outfalls.map((q) => q.rainLitresPerSecond),
    [0.5, 0.3],
  )
  assert.deepEqual(
    d.routes.map((r) => r.via),
    ['overflow', 'primary'],
  )
  assert.equal(d.pipes[0]?.areaM2, 0)
  assert.equal(d.pipes.find((p) => p.from === 'J')?.areaM2, 30)
  for (const item of ['collector', 'downpipe', 'chamber', 'overflow', 'outfall'])
    assert.ok(billOfQuantities(m).some((r) => r.item === item))
})
test('unserved area when both branches fail, including shared path and closed outfall', () => {
  for (const [ids, totals] of [
    [['J'], [0, 18, 30]],
    [
      ['R6', 'Spill'],
      [30, 0, 18],
    ],
    [
      ['Main', 'Safe'],
      [0, 0, 48],
    ],
  ] as const) {
    const n = network(rainStudy(...ids))
    assert.deepEqual([n.primaryM2, n.overflowM2, n.unservedM2], totals)
  }
  const shared = network(rainStudy('R6').replace('"Foot","Safe"', '"Foot","J"'))
  assert.equal(shared.unservedM2, 18)
  assert.ok(shared.issues.some((q) => q.code === 'sharedRoute'))
})
test('backfalls, cycles, dead ends, orphan links and crest checks remain visible', () => {
  for (const [a, b, code] of [
    ['-480', '-250', 'backfall'],
    ['-480', '-320', 'level'],
    ['"J","Main"', '"J","West"', 'cycle'],
    ['["J","Main",160],', '', 'disconnected'],
    ['["J","Main",160],', '', 'orphan'],
    ['3470', '3300', 'lowCrest'],
    ['1100,3000', '5500,3000', 'outsideBasin'],
  ] as const) {
    const n = network(rainSource.replace(a, b))
    assert.ok(
      n.issues.some((q) => q.code === code),
      code,
    )
    assert.equal(n.primaryM2 + n.overflowM2 + n.unservedM2, 48)
  }
})
test('network rejects unknown endpoints, duplicate branches and invalid references', () => {
  for (const [a, b] of [
    ['"roof":"Twin"', '"roof":"Unknown"'],
    ['"West",110', '"Missing",110'],
    ['"R7","East"', '"R6","East"'],
    ['160]', '0]'],
    ['"blocked":[]', '"blocked":["X"]'],
    ['3470,6', '3470,2'],
  ] as const) {
    const r = compile(rainSource.replace(a, b))
    assert.equal(r.success, false, a)
    assert.equal(r.diagnostics[0]?.code, 'S051')
  }
})

import { rainfall, idf, periods } from '../sdk/rainfall.js'
const rainDemo = readFileSync('examples/rainfall.arq', 'utf8')
function screen(s = rainDemo) {
  return rainfall(model(s))[0]!
}
test('regional IDF uses explicit table, period and duration in minutes', () => {
  assert.equal(idf('B', 10, 5).a, 232.21)
  assert.equal(idf('C', 50, 10).b, -0.524)
  for (const region of ['A', 'B', 'C'])
    for (const y of periods) assert.ok(idf(region, y, 5).mmH > idf(region, y, 60).mmH)
  assert.equal(screen().mmH, 120.13806124)
  assert.equal(screen().totalLs, 1.60184082)
  assert.equal(screen().comparison.length, 6)
  assert.equal(rainfall(model(rainSource)).length, 0)
})
test('collector capacity, vertical bore and unknown inputs are distinct', () => {
  const j = (s: string) => screen(s).pipes.find((q) => q.from === 'J')!
  assert.equal(j(rainDemo).status, 'over')
  assert.equal(j(rainDemo).capacityLs, 0.82886549)
  assert.equal(j(rainDemo).requiredBoreMm, 45)
  assert.equal(j(rainDemo.replace('"J":35', '"J":45')).status, 'within')
  assert.equal(j(rainDemo.replace('"J":35', '"J":44')).status, 'over')
  assert.equal(j(rainDemo.replace('"J":35,', '')).status, 'missing')
  assert.equal(j(rainDemo.replace('"manning":0.013,', '')).capacityLs, null)
  const v = screen().pipes[0]!
  assert.equal(v.method, 'Wyly-Eaton')
  assert.equal(v.capacityLs, 6.74295128)
  assert.equal(screen(rainDemo.replace(',"fill":0.25', '')).pipes[0]?.status, 'missing')
  assert.equal(screen().pipes.at(-1)?.status, 'inactive')
})
test('face coefficients affect only their tributaries, including emergency paths', () => {
  const s = rainDemo.replace(
    '"region":"A"',
    '"region":"manual","source":"illustration","intensity":150,"coefficients":{"0":0.5}',
  )
  const a = screen(s)
  assert.equal(a.effectiveM2, 45.75)
  assert.equal(a.totalLs, 1.90625)
  assert.equal(a.pipes[0]?.effectiveM2, 15.75)
  assert.equal(a.pipes[2]?.effectiveM2, 30)
  const b = screen(s.replace('"blocked":[]', '"blocked":["R6"]'))
  assert.deepEqual(
    b.outfalls.map((q) => q.demandLs),
    [1.25, 0.65625],
  )
  assert.equal(b.pipes[0]?.status, 'invalid')
  const d = screen(s.replace('"blocked":[]', '"blocked":["R6","Spill"]'))
  assert.equal(d.unservedLs, 0.65625)
  assert.equal(d.totalLs, d.unservedLs + d.outfalls[0]!.demandLs)
})
test('reject untraceable rain inputs, unattached networks and out-of-range diameters', () => {
  for (const [a, b] of [
    ['"years":10', '"years":15'],
    ['"minutes":5', '"minutes":0'],
    ['"region":"A"', '"region":"manual","intensity":90'],
    ['"region":"A"', '"region":"C","intensity":90'],
    ['"J":35', '"J":161'],
    ['"J":35', '"Lost":35'],
    ['"fill":0.25', '"fill":1'],
    ['"bore":', '"coefficients":{"8":1},"bore":'],
    ['"location":', '"extra":1,"location":'],
  ] as const) {
    const r = compile(rainDemo.replace(a, b))
    assert.equal(r.success, false, a)
    assert.equal(r.diagnostics[0]?.code, 'H052')
  }
})

import {masonry,infill} from '../sdk/masonry.js'
const framed = readFileSync('examples/masonry.arq','utf8')
const deeper = (s:string)=>s.replace('400 mm elevation 2.6 m','500 mm elevation 2.5 m')
test('Frame union, opening and leaf joints reconcile without cutting continuous EPS',()=>{
 for(const [text,area] of [[framed,12.5],[deeper(framed),11.95],[framed.replace('"frame":','"clearanceMm":10,"frame":'),12.3932]] as const){
 const m=model(text)
 const r=masonry(m)[0]!
 assert.equal(r.grossM2,18)
 assert.equal(r.layers[1]!.netM2,16.2)
 const l=r.layers[2]!
 assert.equal(l.netM2,area)
 const q=m.quantities.find(q=>q.source==='Front'&&q.material==='Clay')!
 assert.equal(q.cost,Number((area*30).toFixed(6)))
 const parts=infill(m.floors[0]!.walls.find(w=>w.id==='Front')!)!.units.filter(p=>p.phase===1)
 assert.ok(l.whole>0&&l.cut>0)
 assert.ok(Math.abs(parts.reduce((v,p)=>v+p.width*p.height*p.depth/1e9,0)+l.jointsM3-l.volumeM3)<1e-8)
 assert.equal(physical(m).walls.find(w=>w.wall==='Front')!.system,'masonry')
 }
})
test('Double leaves, partial depth, voids and independent schedules',()=>{
 const s=framed.replace('south assembly Simple','south assembly Double')
 for(const v of [s,deeper(s)]){
 const m=model(v)
 assert.equal(m.quantities.some(q=>q.material==='Air'),false)
 assert.deepEqual(billOfQuantities(m).filter(r=>r.material==='Clay'&&r.detail?.startsWith('#')).map(r=>r.quantity),Array(2).fill(v===s?12.5:11.95))
 }
 const mixed=model(s.replace('south assembly Double','south assembly Cavity'))
 assert.deepEqual(masonry(mixed)[0]!.layers.filter(l=>l.kind==='brick'||l.kind==='thermal').map(l=>l.netM2),[16.2,12.5])
})
test('Explicit roles only, malformed references and structural clashes block compilation',()=>{
 const plain=model(framed.replace(/^\/\/ @masonry.*$/m,''))
 assert.equal(plain.quantities.find(q=>q.source==='Front'&&q.material==='Clay')!.area,16.2)
 for(const s of [framed.replace('sill 0.8 m','sill 1.2 m'),framed.replace('"Left"','"Other"'),framed.replace('"joint":10','"joint":-1'),framed.replace('"infill"','"loadBearing"'),framed.replace('"Right",','')]){
 const r=compile(s)
 assert.ok(!r.success)
 assert.equal(r.diagnostics[0]!.code,'M053')
 }
 const bearing=model(framed.replace(/    (column|beam).*\n/g,'').replace('"infill","frame":["Left","Right","Head"]','"loadBearing","frame":[]'))
 assert.equal(masonry(bearing)[0]!.layers[2]!.netM2,16.2)
})
test('MCP returns layer identity and revised net area',()=>{
 const call=JSON.stringify({jsonrpc:'2.0',method:'tools/call',id:1,params:{name:'read_project',arguments:{source:deeper(framed),thermal:true}}})
 const reply=JSON.parse(execFileSync(process.execPath,['dist/sdk/mcp.js','--plugin'],{input:call+'\n',encoding:'utf8'}))
 const [row]=JSON.parse(reply.result.content[0].text).thermal.masonry
 assert.equal(row.spec.host,'Ground/Front')
 assert.equal(row.layers[2].netM2,11.95)
})

import { exportIFC as junctionIFC } from '../sdk/ifc.js'
const framedOpening = readFileSync('examples/frame-junctions.arq', 'utf8')
function openingReport(text: string) {
  const m = model(text)
  return thermal(m, insulation(text)).frameJunctions[0]!
}
test('A lintel and an embedded sill deduct their union once from both leaves', async () => {
  const m = model(framedOpening)
  const r = openingReport(framedOpening)
  assert.deepEqual(
    masonry(m)[0]!.layers.map((l) => l.netM2),
    [16.161, 16.161, 12.161, 12.161, 12.161, 16.161],
  )
  const o = r.openings[0]!
  assert.deepEqual(
    o.edges.map((e) => e.mm),
    [20, 20, 20, 20],
  )
  assert.deepEqual(
    r.corners.map((c) => c.authored),
    [true, true],
  )
  assert.deepEqual(
    o.lintel!.leaves.map((l) => l.mm),
    [90, 90],
  )
  assert.equal(o.sill!.startMm, 50)
  assert.equal(o.lintel!.review, false)
  const ifc = await junctionIFC(m)
  assert.match(ifc, /IFCBEAM\(.*Ground.Lintel.*\.LINTEL\./)
  assert.match(ifc, /StartProjectionMm/)
  assert.match(ifc, /Ground.StoneSill/)
})
test('Geometric review flags both short ends, a head gap and a narrow beam', () => {
  const short = openingReport(
    framedOpening.replace('2.25 m,-60 mm) size (1.5 m', '2.3 m,-60 mm) size (1.4 m'),
  ).openings[0]!.lintel!
  assert.deepEqual([short.startMm, short.endMm, short.review], [100, 100, true])
  const gap = openingReport(framedOpening.replace('elevation 2.3 m', 'elevation 2.32 m'))
    .openings[0]!.lintel!
  assert.equal(gap.gapMm, 20)
  assert.equal(gap.review, true)
  const narrow = openingReport(framedOpening.replace('1.5 m,200 mm', '1.5 m,90 mm')).openings[0]!
    .lintel!
  assert.equal(narrow.review, true)
  assert.equal(narrow.leaves[1]!.mm, 0)
})
test('Contacts distinguish interrupted insulation and removable returns from leaf clearance', () => {
  const partial = openingReport(
    framedOpening.replace('0 m,-60 mm) size (250 mm,200 mm)', '0 m,-100 mm) size (250 mm,240 mm)'),
  )
  assert.equal(partial.contacts.find((p) => p.member === 'Left')!.coverMm, 40)
  const gaps = model(
    framedOpening.replace('"lintels":', '"memberGapsMm":{"Left":10,"Right":10},"lintels":'),
  )
  assert.equal(masonry(gaps)[0]!.layers[2]!.netM2, 12.109)
  const missing = openingReport(framedOpening.replace(/^.*@return .*Light\/head.*$/m, ''))
  assert.equal(missing.openings[0]!.edges.find((e) => e.name === 'head')!.mm, 0)
})
test('Invalid lintels and local gap references never change the frame', () => {
  for (const text of [
    framedOpening.replace('"beam":"Lintel"', '"beam":"Left"'),
    framedOpening.replace('"beam":"Lintel"', '"beam":"Other"'),
    framedOpening.replace('"lintels":', '"memberGapsMm":{"Other":1},"lintels":'),
    framedOpening.replace('"maxGapMm":0', '"maxGapMm":-1'),
  ]) {
    const r = compile(text)
    assert.ok(!r.success)
    assert.equal(r.diagnostics[0]!.code, 'M053')
  }
})

test('Face alignment uses signed wall coordinates and includes the tolerance boundary', () => {
  const shift = (y: number) =>
    openingReport(framedOpening.replace('Left { at (0 m,-60 mm)', 'Left { at (0 m,' + y + ' mm)'))
  assert.equal(shift(-55).faces[0]!.review, false)
  assert.equal(shift(-54).faces[0]!.review, true)
  assert.equal(shift(-54).contacts[0]!.coverMm, 80)
  assert.equal(shift(-66).faces[0]!.deviationMm, -6)
  assert.equal(compile(framedOpening.replace('"layer":3', '"layer":0')).success, false)
})

import { placement } from '../sdk/placement.js'
const placedText = readFileSync('examples/placement.arq', 'utf8')
function placementOf(text: string) {
  const w = model(text).floors[0]!.walls.find((w) => w.id === 'Front')!
  return placement(w.openings[0]!)
}
test('Both faces resolve to identical geometry including profiles and folded sill', async () => {
  const inside = placedText.replace('"exterior","setbackMm":100', '"interior","setbackMm":125')
  const a = placementOf(placedText)!,
    b = placementOf(inside)!
  assert.deepEqual([a.outerMm, a.spec.depthMm, a.innerMm, a.centreMm], [100, 75, 125, -12.5])
  assert.deepEqual(a.pieces, b.pieces)
  assert.equal(a.pieces.length, 10)
  const options = { timestamp: new Date(0) }
  assert.equal(
    await junctionIFC(model(placedText), options),
    await junctionIFC(model(inside), options),
  )
  assert.equal(placementOf(framedOpening), undefined)
})
test('The folded sheet lifts the sill return and the jamb terminates at the seal', () => {
  const m = model(placedText)
  const report = thermal(m, insulation(placedText))
  const sill = report.returns.pieces.find((p) => p.target.endsWith('/sill'))!
  assert.ok(Math.abs(sill.z - 0.802) < 1e-8)
  assert.ok(Math.abs(sill.y + sill.depth + 0.073) < 1e-8)
  const cut = roofSection(m, report)(report.findings.find((a) => a.id.endsWith('/Light/sill'))!)!
  for (const k of ['FRAME', 'SEAL', 'SUBFRAME', 'FLASHING', 'DRIP', 'SILL'])
    assert.ok(
      cut.profiles.some((p) => p.role === k),
      k,
    )
  assert.equal(report.frameJunctions[0]!.openings[0]!.placement!.stopMm, 77)
})
test('A placement rejects a duplicate, overflow, unknown host and drip through stone', () => {
  for (const s of [
    placedText + '\n' + placedText.split('\n')[3],
    placedText.replace('"depthMm":75', '"depthMm":201'),
    placedText.replace('"projectionMm":55', '"projectionMm":40'),
    placedText.replace('"setbackMm":100', '"setbackMm":12'),
    placedText.replace('Front/Light', 'Front/Missing'),
  ]) {
    const r = compile(s)
    assert.ok(!r.success)
    assert.equal(r.diagnostics[0]!.code, 'F055')
  }
})
test('Review flags an outside curtain crossing the flashing at full travel', () => {
  const s = placedText.replace(
    '    sill StoneSill',
    '    shutter Shade { host Light type roller mount outside box 200 mm depth 180 mm closed 50 }\n    sill StoneSill',
  )
  assert.equal(placementOf(s)!.shutters[0]!.review, true)
})

const drainedText = readFileSync('examples/sill-drainage.arq', 'utf8')
test('A recessed box interrupts only the layers it actually crosses', () => {
  const m = model(drainedText),
    layers = masonry(m)[0]!.layers
  assert.deepEqual(
    layers.map((l) => l.netM2),
    [15.921, 15.921, 12.071, 12.311, 12.311, 16.161],
  )
  const detail = openingReport(drainedText).openings[0]!
  assert.equal(detail.lintel!.gapMm, 0)
  assert.equal(detail.lintel!.recess, 'Shade')
  const s = detail.placement!.shutters[0]!
  assert.equal(s.insulation[0]!.cutMm, 80)
  assert.equal(s.review, false)
  const bad = compile(drainedText.replace('elevation 2.5 m', 'elevation 2.45 m'))
  assert.ok(!bad.success)
  assert.equal(bad.diagnostics[0]!.code, 'M053')
  assert.match(bad.diagnostics[0]!.message, /Shade intersects Lintel/)
})
test('Full travel is checked even when the displayed shutter is open', () => {
  for (const pct of [0, 45, 100]) {
    const s = placementOf(drainedText.replace('closed 45', 'closed ' + pct))!.shutters[0]!
    assert.equal(s.dropMm, (1494 * pct) / 100)
    assert.equal(s.widthMm, 1150)
  }
  const clash = placementOf(
    drainedText
      .replace('closed 45', 'closed 0')
      .replace('"guideMm":25', '"guideMm":0')
      .replace('"stopGapMm":6', '"stopGapMm":0'),
  )!.shutters[0]!
  assert.deepEqual(clash.issues.sort(), ['end-dam', 'jamb-end', 'jamb-start', 'tray'])
})
test('Stone, folded tray and end dams share an outward gradient', () => {
  const m = model(drainedText),
    r = thermal(m, insulation(drainedText))
  const d = placementOf(drainedText)!.drainage!
  assert.equal(d.projectedFallMm, 6.6)
  assert.equal(d.stoneFallMm, 5.85)
  assert.ok(Math.abs(d.stoneVolumeM3 - 0.0135951075) < 1e-10)
  const cut = roofSection(m, r)
  const sill = cut(r.findings.find((a) => a.id.endsWith('/Light/sill'))!)!
  assert.deepEqual(sill.overlaps, [])
  assert.ok(sill.profiles.some((p) => p.role === 'SILL' && p.polygon))
  assert.ok(sill.profiles.some((p) => p.role === 'FLASHING' && p.polygon))
  const head = cut(r.findings.find((a) => a.id.endsWith('/Light/head'))!)!
  assert.ok(head.profiles.some((p) => p.role === 'SHUTTER' && p.h === 200))
  assert.ok(head.profiles.some((p) => p.role === 'CURTAIN'))
})
test('Impossible falls, unsupported end dams and negative clearances fail closed', () => {
  for (const text of [
    drainedText.replace('"slopePct":5', '"slopePct":50'),
    drainedText.replace('"slopePct":5', '"slopePct":0'),
    drainedText.replace('"guideMm":25', '"guideMm":600'),
    drainedText.replace('"stopGapMm":6', '"stopGapMm":-1'),
  ]) {
    const r = compile(text)
    assert.ok(!r.success)
    assert.equal(r.diagnostics[0]!.code, 'F055')
  }
  assert.equal(
    compile(drainedText + '\n// @return {"target":"Ground/Front/Light/sill","mm":20}').success,
    false,
  )
})

const insulatedText = readFileSync('examples/insulated-box.arq','utf8')
test('Box front restores the ETICS plane without counting rear insulation twice',()=>{
  const p=placementOf(insulatedText)!,s=p.shutters[0]!
  assert.equal(s.lining!.restoredMm,80)
  assert.equal(s.lining!.missingMm,0)
  assert.deepEqual(s.issues,[])
  assert.deepEqual([s.coreDepthMm,s.startMm,s.endMm,s.lining!.accessDepthMm],[70,95,115,40])
  assert.equal(p.pieces.filter(q=>q.kind==='rail').length,2)
  const reduced=placementOf(insulatedText.replace('"boxFrontMm":80','"boxFrontMm":60'))!.shutters[0]!
  assert.equal(reduced.lining!.missingMm,20)
  assert.ok(reduced.issues.includes('insulation'))
})
test('Access, rails and curtain are checked even at zero drop',()=>{
  const p=placementOf(insulatedText.replace('closed 45','closed 0').replace('"setbackMm":200','"setbackMm":150').replace('"railMm":5','"railMm":6'))!
  assert.deepEqual(p.shutters[0]!.issues.sort(),['access','jamb-end','jamb-start'])
  for(const [key,n] of [['boxFrontMm',150],['railMm',26],['hatchMm',200],['lapMm',900],['boxRearMm',-1]] as const){
    const r=compile(insulatedText.replace(new RegExp('"'+key+'":[0-9]+'),'"'+key+'":'+n))
    assert.ok(!r.success)
    assert.equal(r.diagnostics[0]!.code,'F055')
  }
})
test('Insulated head section keeps the casing, hatch and front and rear liners distinct',()=>{
  const m=model(insulatedText),r=thermal(m,insulation(insulatedText))
  const head=roofSection(m,r)(r.findings.find(a=>a.id.endsWith('/Light/head'))!)!
  for(const role of ['BOXFRONT','BOXREAR','HATCH','HEADSHEET','SHUTTER']) assert.ok(head.profiles.some(p=>p.role===role),role)
  assert.deepEqual(head.overlaps,[])
})

import { skylights } from '../sdk/skylights.js'
import { lightSections } from '../sdk/sections.js'
const skyText=readFileSync('examples/skylights.arq','utf8')
const flatText=skyText.replace(/^\/\/ @catchment .*$/m,'').replace('"Twin"','"Ground/Hall"')
test('Skylight cuts both roof solids once while retaining gross rainfall area',()=>{
 const m=model(skyText),l=skylights(m)[0]!
 assert.equal(l.planM2,0.96)
 assert.equal(l.removedM3,0.3072)
 assert.equal(l.surfaceM2,0.966887294)
 assert.equal(thermal(m,insulation(skyText)).catchments[0]!.planM2,48)
 const rows=billOfQuantities(m)
 assert.deepEqual(rows.filter(r=>r.item==='roof').map(r=>r.quantity).sort((a,b)=>a-b),[4.704,10.349])
 assert.equal(rows.filter(r=>r.item==='window').length,1)
 assert.equal(l.drainage,'diversion')
})
test('Flat roof opening needs no artificial drainage mesh',()=>{
 const m=model(flatText),l=skylights(m)[0]!
 assert.equal(l.removedM3,0.2112)
 assert.equal(l.drainage,'flat')
 assert.equal(l.glassM2,0.7344)
 for(const s of lightSections(m,l)){
  for(const role of ['FRAME','GLASS','ROOF','INS','CURB','APRON','UPSTAND'])assert.ok(s.profiles.some(p=>p.role===role),role)
 }
})
test('Open roof void retains weathering but has no glazing or window quantity',()=>{
 const m=model(skyText.replace('"curb":220','"open":true,"curb":220'))
 const l=skylights(m)[0]!
 assert.equal(l.glassM2,0)
 assert.deepEqual(l.parts.map(p=>p.kind),['shaftWall','shaftInsulation','curb','insulation','upstand','apron'])
 assert.ok(!billOfQuantities(m).some(r=>r.item==='window'))
})
test('Reject unsafe edge and seam crossings, duplicates, bad profiles and unknown fields',()=>{
 for(const s of [skyText.replace('"y":500','"y":10'),skyText.replace('"y":500','"y":2700'),skyText.replace('1200','120'),skyText.replace('"curb":220','"curb":-2'),skyText.replace('"curb":220','"foo":1,"curb":220'),skyText+skyText.trim().split('\n').at(-1),skyText+skyText.trim().split('\n').at(-1)!.replace('Studio','TwinB'),flatText.replace('Ground/Hall','Ground/Other')]){
 const r=compile(s)
 assert.ok(!r.success)
 assert.equal(r.diagnostics[0]!.code,'K058')
 }
})

import {boxSections} from '../sdk/sections.js'
const courtyard=readFileSync('examples/gullies.arq','utf8')
test('Surface basin is counted once after the roof collectors join',()=>{
 const n=network(courtyard),r=screen(courtyard)
 assert.deepEqual(n.issues,[])
 assert.equal(n.primaryM2,72)
 assert.equal(n.pipes.find(p=>p.from==='J')!.areaM2,48)
 assert.equal(r.effectiveM2,66)
 assert.equal(r.pipes.find(p=>p.from==='Silt')!.effectiveM2,66)
 assert.equal(r.totalLs,r.outfalls.find(q=>q.id==='Main')!.demandLs)
 assert.equal(network(courtyard.replace('"blocked":[]','"rain":60,"blocked":[]')).outfalls[0]!.rainLitresPerSecond,1.1)
})
test('Blocked grate loses only its surface basin, overflow bypasses blocked collector',()=>{
 const yard=courtyard.replace('"blocked":[]','"blocked":["Yard"]')
 assert.equal(network(yard).unservedM2,24)
 assert.equal(screen(yard).pipes.find(p=>p.from==='Silt')!.effectiveM2,48)
 const s=network(courtyard.replace('"blocked":[]','"blocked":["Silt"]'))
 assert.deepEqual([s.primaryM2,s.overflowM2,s.unservedM2],[0,18,54])
})
test('Chamber pipe lengths start at the outer wall and sections include both wall and ports',()=>{
 const m=model(courtyard),n=stormwater(m)[0]!,b=n.boxes[2]!
 assert.equal(b.storageL,98.304)
 assert.equal(b.sump,240)
 const p=n.pipes.find(p=>p.from==='J')!
 assert.deepEqual(p.start,[3500,-1350,-500])
 assert.deepEqual(p.end,[3500,-2600,-630])
 assert.equal(p.slopePercent,10.4)
 assert.ok(boxSections(m,n,b).every(s=>s.profiles.some(q=>q.role==='CHAMBER')))
 assert.ok(billOfQuantities(m).some(row=>row.detail?.startsWith('gully ·')))
})
test('Backfall, high outlet, and disconnected pipe crossing are flagged',()=>{
 assert.ok(network(courtyard.replace('"Left":-470','"Left":-600')).issues.some(i=>i.code==='raisedOutlet'))
 assert.ok(network(courtyard.replace('3500,-6000,-850','3500,-6000,-710')).issues.some(i=>i.code==='backfall'))
 const cross=courtyard.replace('["Main","outfall",3500,-6000,-850]','["Main","outfall",3500,-6000,-850],["X","bend",5800,-4000,-320],["Y","outfall",5800,-2000,-480]').replace('"links":[','"links":[["X","Y",90],')
 assert.ok(network(cross).issues.some(i=>i.code==='pipeConflict'&&i.at==='Yard'))
})
test('Reject invalid ports, missing chamber detail, duplicate basins and invalid runoff',()=>{
 for(const s of [courtyard.replace('"Left":-470,',''),courtyard.replace('"coefficient":0.75','"coefficient":1.1'),courtyard.replace('"bottom":-600','"bottom":-440'),courtyard.replace('6000,-3000','6000,-3001'),courtyard.replace('"node":"Yard"','"node":"J"'),courtyard.replace('"nodes":[','"nodes":[["G2","gully",6000,-5100,-345],["Q","outfall",6900,-5100,-500],').replace('"links":[','"links":[["G2","Q",90],').replace('"boxes":[','"boxes":[{"node":"G2","size":500,"wall":50,"rim":0,"bottom":-650,"inverts":{},"basin":"Patio","areaM2":1,"coefficient":1},')]){
 const r=compile(s)
 assert.ok(!r.success)
 assert.equal(r.diagnostics[0]!.code,'S051')
 }
})

import { siteDrawing } from '../sdk/site-drawing.js'
const boundary = readFileSync('examples/site-walls.arq', 'utf8')
const runsFor = (text: string) => thermal(model(text)).siteWalls

test('site takeoff excludes gates from enclosure and continuous strip lengths', () => {
  const runs = runsFor(boundary)
  assert.equal(runs.length, 4)
  assert.equal(runs.reduce((a, r) => a + r.netMm, 0), 45600)
  for (const r of runs) {
    assert.equal(r.netMm + r.gateMm, 12700)
    assert.ok(Math.abs(r.footingM3 - r.netMm * .55 * .35 / 1000) < 1e-6)
    for (const g of r.spec.gates ?? [])
      assert.ok(r.pieces.every(p => p.role === 'gate' || p.b <= g.at || p.a >= g.at + g.width))
    assert.equal(siteDrawing(r).shapes.length, r.pieces.length)
    assert.ok(siteDrawing(r, true).dxf.includes('SITE_FOOTING'))
  }
})
test('site checks respond to grade, foundation depth, retraction and parcel crossing', () => {
  const r = runsFor(boundary)
  assert.deepEqual(r[0]!.issues, [])
  assert.ok(r[1]!.issues.includes('panelGap'))
  assert.ok(r[3]!.issues.includes('gateGrade'))
  for (const [from,to,issue] of [
    ['[550,350]', '[550,920]', 'pipe:Silt/Main'],
    ['"width":2800','"width":3300','runback'],
    ['"inset":350','"inset":100','outsideParcel'],
  ] as const) assert.ok(runsFor(boundary.replace(from,to))[0]!.issues.includes(issue))
})
test('explicit site axis is independent of parcels and accepts a diagonal', () => {
  const text = boundary.split('\n').filter(l => !l.includes('@parcel') && (!l.includes('@siteWall') || l.includes('"East"'))).join('\n')
  const [r] = runsFor(text.replace('"edge":1,"inset":350','"line":[[0,0],[6000,8000]]'))
  assert.equal(r!.lengthMm, 8700)
  assert.equal(r!.ux, 0.6)
})
test('invalid site geometry fails with W060', () => {
  for (const text of [
    boundary.replace('"at":6600','"at":1500'),
    boundary.replace('"edge":0','"edge":9'),
    boundary.replace('"stone"','"mesh"'),
    boundary.replace('"id":"East"','"id":"Front"'),
  ]) {
    const r = compile(text)
    assert.ok(!r.success && r.diagnostics.some(d => d.code === 'W060'))
  }
})
test('garden proposal separates model evidence from pending coordination', () => {
  const run = (w: string) => execFileSync(process.execPath, ['tools/opening-impact.mjs','examples/garden-study.arq','Ground.View',w], {encoding:'utf8',stdio:'pipe'})
  const result = JSON.parse(run('3.6'))
  assert.equal(result.measured.openingAreaDeltaM2, 1.8)
  assert.equal(result.measured.hostNetAreaDeltaM2, -1.8)
  assert.notEqual(result.base, result.proposal)
  assert.equal(result.decision.status, 'pending')
  assert.ok(result.reviewPrompts.every((p: { evidence: unknown }) => p.evidence === null))
  assert.throws(() => run('12'))
})

import { restorePhysical } from '../sdk/index.js'
import { editPhysical } from '../sdk/native-physical.js'
const nativeLights = readFileSync('examples/native-skylights.arq','utf8')
const nativeWalls = readFileSync('examples/native-site-walls.arq','utf8')
const withoutNotes = (s:string)=>s.replace(/\/\/[^\r\n]*/g,'')
test('physical migration is repeatable and preserves roof cuts, gate exclusions and complete drawings',()=>{
  for(const name of ['site-walls','skylights','catchments']){
    const migrated = readFileSync('examples/native-'+name+'.arq','utf8')
    for(const prefix of ['', 'native-']){
      assert.equal(execFileSync(process.execPath,['tools/migrate-physical.mjs','examples/'+prefix+name+'.arq'],{encoding:'utf8'}),migrated)
    }
  }
  assert.deepEqual(billOfQuantities(model(nativeLights)),billOfQuantities(model(skyText)))
  assert.deepEqual(runsFor(boundary).map(r=>siteDrawing(r).dxf),runsFor(nativeWalls).map(r=>siteDrawing(r).dxf))
  assert.equal(runsFor(withoutNotes(nativeWalls)).reduce((a,r)=>a+r.netMm,0),45600)
  assert.equal(skylights(model(withoutNotes(nativeLights)))[0]?.surfaceM2,0.966887294)
})
test('native specs survive serialization and rebuild geometry without comments',()=>{
  for(const text of [nativeLights,nativeWalls]){
    const m=model(withoutNotes(text))
    const result=restorePhysical(JSON.parse(JSON.stringify(m)))
    assert.ok(result.success)
    assert.deepEqual(thermal(result.model).siteWalls,thermal(m).siteWalls)
    assert.deepEqual(skylights(result.model),skylights(m))
    assert.deepEqual(billOfQuantities(result.model),billOfQuantities(m))
  }
})
test('native editing retains source comments, handles CRLF and rejects conflicting hosts and IDs',()=>{
  const text=nativeLights.replace('host Twin','host Twin // preserve').replaceAll('\n','\r\n')
  const l=skylights(model(text))[0]!
  const changed=editPhysical(text,l.line,{...l.spec,curb:260})
  assert.ok(changed.includes('// preserve\r\n')&&!changed.includes('@skylight'))
  assert.equal(skylights(model(changed))[0]?.spec.curb,260)
  const w=runsFor(nativeWalls)[0]!
  assert.equal(runsFor(editPhysical(nativeWalls,w.line,{...w.spec,height:1800}))[0]?.spec.height,1800)
  for(const bad of [
    nativeLights.replace('host Twin','host Lost'),
    nativeLights.replace('4800 mm, 500 mm)', '4800 mm, 10 mm)'),
    nativeLights+'\n// @skylight '+JSON.stringify(l.spec),
    nativeWalls.replace('edge 0','edge 8'),
    nativeWalls.replace('siteWall East','siteWall Front'),
    nativeWalls.replace('[-3,-5]', '[-4,-5]'),
    nativeWalls+'\n// @siteWall '+JSON.stringify(w.spec),
  ])assert.equal(compile(bad).success,false,bad.slice(-100))
})

test('migration preserves IFC4 entity geometry and identity with a fixed timestamp', async () => {
  const options = { timestamp: new Date(0) }
  for (const [before, after] of [[skyText, nativeLights], [boundary, nativeWalls]] as const) {
    const original = await junctionIFC(model(before), options)
    assert.ok(original === await junctionIFC(model(after), options))
  }
})

test('directive audit classifies remaining annotations without disclosing their values', () => {
  const report = JSON.parse(execFileSync(process.execPath, [
    'tools/audit-directives.mjs', 'examples/native-site-walls.arq',
  ], { encoding: 'utf8' }))
  assert.equal(report.directives.find((x: {key:string}) => x.key==='siteWall').count,0)
  assert.equal(report.directives.find((x: {key:string}) => x.key==='stormwater').count,1)
  assert.ok(!JSON.stringify(report).includes('Santa Maria da Feira'))
})

const routedStudy=readFileSync('examples/route-installation.arq','utf8')
test('native service routing preserves geometry, boxes and directed drainage after JSON replay',()=>{
  const text=withoutNotes(routedStudy)
  const m=model(text)
  const result=restorePhysical(JSON.parse(JSON.stringify(m)))
  assert.ok(result.success)
  const [n]=stormwater(result.model)
  assert.ok(n)
  assert.deepEqual(n,stormwater(m)[0])
  assert.equal(n.pipes.length,14)
  assert.equal(n.transitions.length,6)
  assert.equal(n.boxes.length,3)
  assert.equal(n.primaryM2,72)
  assert.equal(n.pipes.find(p=>p.from==='Head')!.installation?.host,'Ground/Front')
  assert.equal(n.pipes.find(p=>p.from==='Edge')!.installation?.mode,'external')
  assert.equal(n.pipes.find(p=>p.from==='R7')!.installation?.mode,'shaft')
  assert.ok(Math.abs(n.pipes.reduce((sum,p)=>sum+p.lengthM,0)-34.66035467)<1e-6)
})
test('routing flags geometry and access without disconnecting the hydraulic graph',()=>{
  for(const [a,b,code] of [
    ['clearance 20 mm','clearance 120 mm','wallFit'],
    ['    access','','shaftAccess'],
    ['5300 mm','4900 mm','shaftFit'],
    ['shaft Core','external','inside'],
    ['    roof flat','    window Light { host Front offset 1 m width 1 m height 1 m sill 1 m }\n    roof flat','opening'],
  ] as const){
    const n=network(routedStudy.replace(a,b))
    assert.ok(n.pipes.some(p=>p.installation?.findings.some(f=>f.code===code)),code)
    assert.equal(n.primaryM2,72)
  }
})
test('native stormwater backup does not double count tributary area',()=>{
  for(const [block,via,lost] of [['R6',18,0],['R6, Spill',0,18]] as const){
    const n=network(routedStudy.replace('  }\n}\n// @insulation','    blocked ['+block+']\n  }\n}\n// @insulation'))
    assert.deepEqual([n.primaryM2,n.overflowM2,n.unservedM2],[54,via,lost])
  }
})
test('legacy network migration preserves IFC, water paths and quantities and remains idempotent',()=>{
  for(const name of ['drainage','stormwater','gullies','rainfall']){
    const expected=readFileSync('examples/native-'+name+'.arq','utf8')
    for(const prefix of ['', 'native-']){
      assert.equal(execFileSync(process.execPath,['tools/migrate-routing.mjs','examples/'+prefix+name+'.arq'],{encoding:'utf8'}),expected)
    }
  }
})
test('IFC carries installation mode and wall or shaft reference',async()=>{
  const text=await junctionIFC(model(routedStudy))
  for(const k of ['RouteId','CoreDrop','RouteHost','Ground/Front','embedded','Clearance'])assert.ok(text.includes(k),k)
})

test('network heights use the catchment floor datum and shafts use the building datum',()=>{
  const text=routedStudy.replace('floor Ground {','floor Ground { elevation 5 m')
  const check=(s:string,id:string)=>network(s).pipes.find(p=>p.from===id)!.installation!.findings.map(f=>f.code)
  assert.ok(!check(text,'Head').includes('hostExtent'))
  assert.ok(check(text,'R7').includes('shaftFit'))
  assert.ok(!check(text.replace('2800 mm, -300 mm','2800 mm, 4700 mm'),'R7').includes('shaftFit'))
})
