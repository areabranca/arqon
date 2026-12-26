import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { compile, exportIFC, interiorSchedule, loopRuns, project } from '../sdk/index.js'
import { indexProject } from '../studio/navigation.js'

const source = readFileSync('examples/interiors.arq', 'utf8')
function model(s: string) {
  const r = compile(s)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return r.model
}
const floor = (body: string, options: { rooms?: string; rest?: string; explicit?: boolean } = {}) =>
  `building T {\n material Board { price 30 EUR/m2 }\n floor Ground {\n height 3 m ${options.explicit ? 'construction explicit' : ''}\n ${options.rooms ?? 'room A { at (0 m, 0 m) size (4 m, 3 m) }'}\n${body}\n}\n${options.rest ?? ''}}`
function code(body: string, options = {}) {
  const r = compile(floor(body, options))
  assert.ok(!r.success, 'Expected a diagnostic for ' + body)
  return r.diagnostics[0]!.code
}
const ceiling = (rest: string, id = 'C') => `ceiling ${id} { room A ${rest} }`
const manifold = 'point M { type manifold at (1 m, 2.8 m) elevation 300 mm }'
const loop = (rest = '', zone = '', id = 'U') =>
  `underfloor ${id} { room A ${zone} from M diameter 16 mm spacing 200 mm ${rest} elevation -60 mm }`

test('a ceiling covers its room or a zone and enters the material takeoff', () => {
  const m = model(floor(ceiling('height 2.4 m material Board') + '\nroof flat thickness 200 mm'))
  const [c] = m.floors[0]!.ceilings!
  assert.deepEqual([c!.area, c!.height, c!.thickness, c!.boundary.length], [12, 2.4, 0.013, 4])
  assert.deepEqual(
    m.quantities.map((q) => [q.source, q.kind, q.area, q.cost]),
    [['C', 'ceiling', 12, 360]],
  )
  const zone = model(floor(ceiling('at (0 m, 1 m) size (4 m, 2 m) height 2.5 m thickness 30 mm')))
  assert.deepEqual([zone.floors[0]!.ceilings![0]!.area, zone.quantities.length], [8, 0])
})
test('ceilings stay in one room, below the storey height and apart', () => {
  assert.equal(code('ceiling C { room Missing height 2.4 m }'), 'T001')
  assert.equal(code(ceiling('at (1 m, 1 m) size (4 m, 1 m) height 2.4 m')), 'T001')
  assert.equal(code(ceiling('height 2.99 m')), 'T002')
  assert.equal(code(ceiling('height 0 m')), 'T002')
  assert.equal(
    code(ceiling('height 2.4 m') + ceiling('at (0 m, 0 m) size (1 m, 1 m) height 2.2 m', 'D')),
    'T003',
  )
  assert.equal(code(ceiling('height 2.4 m') + ceiling('height 2.4 m')), 'C001')
  // Neighbouring zones may share an edge.
  model(
    floor(
      ceiling('at (0 m, 0 m) size (2 m, 3 m) height 2.4 m') +
        ceiling('at (2 m, 0 m) size (2 m, 3 m) height 2.6 m', 'D'),
    ),
  )
})
test('a zone inside a concave room may not cut across its notch', () => {
  const rooms =
    'room A { boundary [(0 m, 0 m), (4 m, 0 m), (4 m, 1 m), (1 m, 1 m), (1 m, 3 m), (0 m, 3 m)] }'
  assert.equal(code(ceiling('at (0 m, 0 m) size (2 m, 2 m) height 2.4 m'), { rooms }), 'T001')
  const ok = floor(ceiling('at (0 m, 0 m) size (1 m, 3 m) height 2.4 m'), { rooms })
  assert.equal(model(ok).floors[0]!.ceilings![0]!.area, 3)
  assert.equal(code(manifold + loop('', ''), { rooms }), 'H001')
})
test('the ceiling schedule reports what is above, across and hidden', () => {
  const m = model(
    floor(
      `${ceiling('height 2.4 m')}
      duct Above { system supply_air at (1 m, 1 m) size (2 m, 200 mm) height 200 mm elevation 2.5 m }
      duct Across { system supply_air at (1 m, 2 m) size (2 m, 200 mm) height 200 mm elevation 2.3 m }
      pipe Riser { system cold_water at (3.5 m, 2.5 m) vertical length 2.8 m diameter 20 mm elevation 0 m }
      point Lost { type light at (2 m, 500 mm) elevation 2.8 m }
      point Recessed { type light at (1 m, 500 mm) elevation 2.36 m }`,
    ),
  )
  const [row] = interiorSchedule(m).ceilings
  assert.deepEqual(
    [row!.voidMm, row!.above, row!.crossing, row!.hidden],
    [587, ['Ground.Above'], ['Ground.Across'], ['Ground.Lost']],
  )
})
test('tall openings and stairs are reported against the ceiling', () => {
  const room = 'room A { at (0 m, 0 m) size (4 m, 6 m) }'
  const m = model(
    floor(
      `wall South { side A south }
      window Tall { host South offset 500 mm width 1 m height 1.5 m sill 1 m }
      window Low { host South offset 2 m width 1 m height 1 m sill 1 m }
      ${ceiling('height 2.4 m')}`,
      {
        rooms: room,
        rest: `floor Upper { above Ground height 3 m ${room} stair S { room A at (1 m, 1 m) size (1 m, 4 m) steps 16 } }`,
      },
    ),
  )
  const [row] = interiorSchedule(m).ceilings
  assert.deepEqual(row!.crossing, ['Upper.S'])
  assert.deepEqual(row!.openings, ['Ground.Tall'])
})
test('an underfloor loop fills its zone from the corner nearest to the manifold', () => {
  const m = model(floor(manifold + loop('margin 0 mm', 'at (0 m, 0 m) size (4 m, 3 m)')))
  const [u] = m.floors[0]!.underfloor!
  assert.equal(u!.manifold, 'Ground.M')
  // 16 runs of 4 m, 200 mm apart, joined by 15 semicircles.
  assert.equal(u!.path.length, 32)
  assert.deepEqual(u!.path[0], [0, 3])
  const exact = 16 * 4 + 15 * 0.2 * (Math.PI / 2 - 1)
  assert.ok(Math.abs(u!.length - exact) < 0.001)
  const runs = loopRuns(u!.path)
  const drawn = runs.reduce(
    (n, r) =>
      n + Math.hypot(r.to[0] - r.from[0], r.to[1] - r.from[1]) + (r.turn ? (Math.PI * 0.2) / 2 : 0),
    0,
  )
  assert.ok(Math.abs(drawn - exact) < 1e-6)
})
test('derived walls add half their thickness to the margin', () => {
  const area = (explicit: boolean) =>
    model(floor(manifold + loop('margin 100 mm'), { explicit })).floors[0]!.underfloor![0]!.area
  assert.equal(area(true), Number((3.8 * 2.8).toFixed(6)))
  assert.ok(area(false) < area(true))
})
test('invalid loops are rejected at their own line', () => {
  assert.equal(code(loop()), 'H004')
  assert.equal(code(manifold.replace('manifold', 'radiator') + loop()), 'H004')
  assert.equal(code(manifold + loop('', 'at (3 m, 0 m) size (2 m, 2 m)')), 'H001')
  assert.equal(code(manifold + loop('margin 1.5 m')), 'H002')
  assert.equal(code(manifold + loop().replace('200 mm', '16 mm')), 'H002')
  assert.equal(code(manifold + loop().replace('-60 mm', '-10 mm')), 'H002')
  assert.equal(code(manifold + loop() + loop('', '', 'V')), 'H003')
  const r = compile(floor('\n' + loop() + '\n\n'))
  assert.ok(!r.success)
  assert.equal(r.diagnostics[0]!.line, 7)
})
test('the example schedules its ceilings and groups loops by manifold', () => {
  const { ceilings, underfloor, manifolds } = interiorSchedule(model(source))
  assert.deepEqual(
    ceilings.map((c) => [c.crossing.length, c.hidden.length, c.openings.length]),
    [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
  )
  assert.equal(underfloor.length, 4)
  assert.equal(manifolds.length, 1)
  assert.equal(manifolds[0]!.loops, 4)
  const total = underfloor.reduce((n, u) => n + u.totalM, 0)
  assert.ok(Math.abs(manifolds[0]!.totalM - total) < 0.001)
})
test('IFC exports coverings and flexible pipe loops', async () => {
  const data = await exportIFC(model(source))
  const count = (type: string) => data.split('=IFC' + type + '(').length - 1
  assert.deepEqual(['COVERING', 'RELCOVERSSPACES', 'SWEPTDISKSOLID'].map(count), [4, 4, 4])
  assert.equal(data.split('.FLEXIBLESEGMENT.').length - 1, 4)
  assert.doesNotMatch(data, /undefined|NaN/)
})
test('queries, Studio facts and MCP expose ceilings and loops', () => {
  const p = project(source)
  assert.equal(p.query('ceiling').length, 4)
  assert.equal(p.query('underfloor', 'Ground').length, 4)
  const { entries } = indexProject(source, model(source))
  const slats = entries.find((e) => e.key === 'Ground.LivingSlats')!
  assert.deepEqual([slats.source?.kind, slats.facts.Void], ['ceiling', '270 mm'])
  assert.equal(entries.find((e) => e.key === 'Ground.BathLoop')!.source?.kind, 'underfloor')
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
  assert.equal(read.interior.ceilings.length, 4)
  assert.equal(read.interior.manifolds[0].loops, 4)
})
