import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { compile, revision } from '../sdk/index.js'
import {
  parcelEdit,
  readParcel,
  planning,
  planningReport,
  planningHTML,
  type Parcel,
} from '../sdk/planning.js'
const file = 'examples/parcel.arq'
const demo = readFileSync(file, 'utf8')
const declaration = readParcel(demo)!
function run(overrides: Partial<Parcel> = {}, source = demo) {
  const edit = parcelEdit(source, { ...declaration, ...overrides })
  const text = source.slice(0, edit.start) + edit.text + source.slice(edit.end)
  const r = compile(text)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return planning(text, r.model)
}
test('hand calculation includes walls and counts projected overlaps once', () => {
  const r = run()
  assert.equal(r.areaM2, 500)
  assert.equal(r.envelopeM2, 192)
  assert.deepEqual(
    r.floorAreas.map((f) => f.areaM2),
    [80, 64],
  )
  assert.equal(r.footprintM2, 80)
  assert.equal(r.grossM2, 144)
  assert.equal(r.sealedM2, 110)
  assert.deepEqual(
    Object.values(r.checks).map((c) => c.actual),
    [16, 0.288, 22, 6.1, 2],
  )
  assert.deepEqual(
    r.edges.map((e) => e.actualM),
    [5, 4, 12, 6],
  )
  assert.deepEqual(
    r.edges.map((e) => e.within),
    [true, false, true, true],
  )
  assert.equal(r.checks.sealedPct.within, false)
})
test('real geometry change resolves shortfalls with the same parcel assumptions', async () => {
  const source = readFileSync('examples/parcel-revised.arq', 'utf8')
  assert.deepEqual(readParcel(source), declaration)
  const r = await planningReport(source, compile)
  assert.equal(r.footprintM2, 72)
  assert.equal(r.grossM2, 136)
  assert.equal(r.checks.sealedPct.actual, 20.4)
  assert.ok(r.edges.every((e) => e.within) && Object.values(r.checks).every((c) => c.within))
})
test('projected footprint includes a cantilever without counting full upper area twice', () => {
  const r = run({}, demo.replace('Quarto { at (6.1', 'Quarto { at (10.1'))
  assert.equal(r.footprintM2, 96)
  assert.equal(r.edges[1]?.actualM, 2)
})
test('orthogonal L-shaped boundary retains its courtyard void', () => {
  const r = run(
    {},
    'building B { floor F { height 3 m thickness 200 mm room R { boundary [(0 m,0 m),(6 m,0 m),(6 m,2 m),(2 m,2 m),(2 m,6 m),(0 m,6 m)] } } }',
  )
  assert.equal(r.footprintM2, 22.44) // 6.2 × 6.2 minus the 4 × 4 recess
  assert.equal(r.checks.far.actual, null)
})
test('winding and oblique edges preserve signed perpendicular distances', () => {
  const r = run({
    boundary: [
      [0, 0],
      [0, 25],
      [20, 25],
      [20, 0],
    ],
    setbacks: [3, 4, 5, 5],
  })
  assert.equal(r.envelopeM2, 192)
  assert.deepEqual(
    r.edges.map((e) => e.actualM),
    [6, 12, 4, 5],
  )
  const t = run({
    boundary: [
      [0, 0],
      [30, 0],
      [0, 30],
    ],
    setbacks: [0, 0, 0],
  })
  assert.equal(t.envelopeM2, 450)
  assert.ok(Math.abs(t.edges[1]!.actualM - 1 / Math.sqrt(2)) < 1e-7)
})
test('boundary crossing or excess surfaces withhold invalid indices', () => {
  const r = run({
    boundary: [
      [0, 0],
      [15, 0],
      [15, 25],
      [0, 25],
    ],
  })
  assert.equal(r.edges[1]?.actualM, -1)
  assert.equal(r.checks.coveragePct.within, null)
  assert.equal(r.checks.sealedPct.actual, null)
  const large = run({ surfaces: [{ name: 'Stone', areaM2: 421, coefficient: 0 }] })
  assert.equal(large.sealedM2, null)
  assert.equal(large.checks.coveragePct.actual, 16)
  assert.ok(large.warnings.length)
})
test('limits are inclusive and a collapsed offset has no envelope', () => {
  const r = run({
    heightM: 6.1,
    coveragePct: 16,
    far: 0.288,
    sealedPct: 22,
    setbacks: [0, 10, 0, 10],
  })
  assert.ok(Object.values(r.checks).every((c) => c.within))
  assert.deepEqual(r.envelope, [])
  assert.equal(run({ heightM: 6.099 }).checks.heightM.within, false)
  assert.equal(run({ storeys: 1 }).checks.storeys.within, false)
  assert.equal(run({ far: 0.287 }).checks.far.within, false)
})
test('rejects duplicate declarations, unsafe geometry, unknown fields and incomplete inputs', () => {
  for (const patch of [
    {
      boundary: [
        [0, 0],
        [5, 3],
        [3, 0],
        [0, 5],
      ],
    },
    {
      boundary: [
        [0, 0],
        [1, 1],
        [1, 0],
        [0, 1],
      ],
    },
    { setbacks: [1, 2] },
    { heightM: -1 },
    { storeys: 1.5 },
    { far: '1' },
    { unknown: 1 },
    { surfaces: [{ name: 'P', areaM2: 3, coefficient: 1.01 }] },
  ]) {
    assert.throws(() => readParcel('// @parcel ' + JSON.stringify({ ...declaration, ...patch })))
  }
  assert.throws(() => readParcel(demo + demo))
  assert.equal(readParcel('building Empty {}'), null)
  assert.throws(
    () =>
      run(
        {},
        'building B { floor F { height 3 m room R { boundary [(0 m,0 m),(6 m,0 m),(2 m,3 m)] } } }',
      ),
    /orthogonal/,
  )
})
test('CRLF editing and escaped printable sheet keep source traceable', async () => {
  const source = demo.replaceAll('\n', '\r\n')
  const edit = parcelEdit(source, { ...declaration, reference: '<script>' })
  const revised = source.slice(0, edit.start) + edit.text + source.slice(edit.end)
  assert.doesNotMatch(revised, /(?<!\r)\n/)
  const r = await planningReport(revised, compile)
  assert.equal(r.revision, await revision(revised))
  assert.match(planningHTML(r), /&lt;script&gt;/)
  assert.doesNotMatch(planningHTML(r), /<script>/)
  await assert.rejects(planningReport('invalid', compile))
})
test('planning CLI and read-only MCP agree with SDK', async () => {
  const cli = JSON.parse(
    execFileSync(process.execPath, ['dist/sdk/planning-cli.js', file], { encoding: 'utf8' }),
  )
  const input =
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'read_project' },
    }) + '\n'
  const mcp = JSON.parse(
    execFileSync(process.execPath, ['dist/sdk/mcp.js', file], { encoding: 'utf8', input }),
  )
  const data = JSON.parse(mcp.result.content[0].text)
  assert.deepEqual(data.planning, run())
  assert.equal(cli.revision, data.revision)
  assert.deepEqual(cli, await planningReport(demo, compile))
})
