import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { compile, revision } from '../sdk/index.js'
import { readParcel, planningHTML, planningReport, type XY } from '../sdk/planning.js'
import {
  importParcel,
  exportParcel,
  importRestrictions,
  geographicReport,
  toPT,
  toLonLat,
  toGrid,
  toLocal,
  validateGeo,
} from '../sdk/geography.js'
const file = 'examples/cadastro.arq'
const source = readFileSync(file, 'utf8')
const fixture = JSON.parse(readFileSync('examples/feira-dgt.geojson', 'utf8'))
const strip = JSON.parse(readFileSync('examples/test-strip.geojson', 'utf8'))
const parcel = readParcel(source)!
const geo = parcel.geo!
function near(a: XY, b: XY, tol = 1e-4) {
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < tol, JSON.stringify([a, b]))
}
test('independent PROJ control points in metres and inverse lon/lat', () => {
  const points: [XY, XY][] = [
    [
      [-8.55, 40.93],
      [-35112.384452, 140187.980758],
    ],
    [
      [-9.14, 38.72],
      [-87567.122906, -104793.555376],
    ],
    [
      [-7.93, 37.02],
      [18074.286551, -293945.452897],
    ],
    [
      [-6.76, 41.8],
      [114119.845029, 237638.88469],
    ],
  ]
  for (const [a, b] of points) {
    near(toPT(a), b)
    near(toLonLat(b), a, 1e-8)
  }
  assert.throws(() => toPT([40.93, -8.55]))
  assert.throws(() => toLonLat([Infinity, 0]))
})
test('frame orientation is counterclockwise from grid east', () => {
  const f = { ...geo, rotationDeg: 90 }
  near(toGrid([2, 4], f), [-35121, 137652])
  near(toLocal([-35121, 137652], f), [2, 4])
  const local = importParcel(fixture, f)
  near(toGrid(local[0]!, f), [-35116.2612, 137619.0171])
})
test('DGT cadastral polygon agrees with independent pyproj and GEOS result', () => {
  const b = importParcel(fixture, geo)
  b.forEach((v, i) => near(v, parcel.boundary[i]!))
  const r = geographicReport({ ...parcel, boundary: b })
  assert.equal(r.areaM2, 1720.419312)
  assert.equal(r.deltaM2, 0.419312)
  assert.equal(r.withinTolerance, true)
  assert.equal(
    geographicReport({ ...parcel, geo: { ...geo, toleranceM2: 0.1 } }).withinTolerance,
    false,
  )
  const { expectedM2, toleranceM2, ...noEvidence } = geo
  assert.equal(geographicReport({ ...parcel, geo: noEvidence }).withinTolerance, null)
  assert.throws(() => validateGeo({ ...noEvidence, expectedM2 }))
  assert.throws(() => validateGeo({ ...geo, toleranceM2: -1 }))
})
test('RFC 7946 export closes counterclockwise, preserves position and strips extra records', () => {
  const f = exportParcel(parcel)
  assert.equal(f.geometry.type, 'Polygon')
  const ring = f.geometry.coordinates[0]!
  assert.deepEqual(ring[0], ring.at(-1))
  const b = importParcel({ type: 'FeatureCollection', features: [f] }, geo)
  assert.ok(
    b.reduce((s, [x, y], i) => {
      const [u, v] = b[(i + 1) % b.length]!
      return s + x * v - y * u
    }, 0) > 0,
  )
  b.forEach((v) =>
    assert.ok(parcel.boundary.some(([x, y]) => Math.hypot(x - v[0], y - v[1]) < 1e-4)),
  )
  assert.ok(!JSON.stringify(f).includes('restrictions'))
})
test('restriction intersection is measured per layer and boundary-only contact is zero', () => {
  const restrictions = importRestrictions(strip, 'Survey A')
  const hit = geographicReport({ ...parcel, geo: { ...geo, restrictions } }).intersections[0]!
  assert.equal(hit.areaM2, 182.516294)
  assert.equal(hit.percent, 10.60883)
  near(toGrid(hit.local[0]![0]![0]!, geo), hit.clipped[0]![0]![0]!)
  const rect: XY[] = [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ]
  const r = geographicReport({
    ...parcel,
    boundary: rect,
    geo: {
      ...geo,
      restrictions: [0, 5, 10, 20].map((dx) => ({
        reference: 'Strip',
        ring: rect.map(([x, y]) => toGrid([x + dx, y], geo)),
      })),
    },
  })
  assert.deepEqual(
    r.intersections.map((c) => c.areaM2),
    [100, 50, 0, 0],
  )
})
test('invalid inputs never trigger hull approximation or ignored holes', () => {
  const ring = fixture.geometry.coordinates[0][0]
  for (const v of [
    null,
    { ...fixture, crs: {} },
    { type: 'Polygon', coordinates: [ring, ring] },
    { type: 'Polygon', coordinates: [ring.slice(1)] },
    { type: 'MultiPolygon', coordinates: [[ring], [ring]] },
    { type: 'FeatureCollection', features: [fixture, fixture] },
    { type: 'Point', coordinates: ring[0] },
  ])
    assert.throws(() => importParcel(v, geo))
  const polygon = (r: XY[]) => ({
    type: 'Polygon',
    coordinates: [r.map((p) => toLonLat(toGrid(p, geo)))],
  })
  const concave = polygon([
    [0, 0],
    [5, 0],
    [1, 1],
    [0, 5],
    [0, 0],
  ])
  assert.throws(() => importParcel(concave, geo), /convex/)
  assert.equal(importRestrictions(concave, 'R').length, 1)
  assert.throws(() =>
    importRestrictions(
      polygon([
        [0, 0],
        [5, 5],
        [4, 0],
        [0, 5],
        [0, 0],
      ]),
      'R',
    ),
  )
  assert.throws(() => validateGeo({ ...geo, crs: 'EPSG:4326' }))
  assert.throws(() => validateGeo({ ...geo, unknown: true }))
})
test('print sheet escapes references and georeference remains optional', async () => {
  const report = await planningReport(source.replace('Simulação', '<script>'), compile)
  const html = planningHTML(report)
  assert.match(html, /&lt;script&gt;/)
  assert.doesNotMatch(html, /<script>/)
  assert.match(html, /EPSG:3763/)
  assert.equal(report.municipal, undefined)
  assert.equal(
    (await planningReport(readFileSync('examples/feira.arq', 'utf8'), compile)).geography,
    undefined,
  )
})
test('planning CLI and MCP expose the same geospatial evidence and revision', async () => {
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
  assert.equal(data.revision, await revision(source))
  assert.deepEqual(data.planning.geography, cli.geography)
  assert.deepEqual(cli, await planningReport(source, compile))
})
