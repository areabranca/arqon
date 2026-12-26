import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { compile } from '../sdk/index.js'
import { readParcel, planningReport, planningHTML, type XY } from '../sdk/planning.js'
import { readSurvey, reconcile, surveyEdit, importSurvey, type Survey } from '../sdk/survey.js'
const read = (name: string) => readFileSync('examples/' + name, 'utf8')
const source = read('survey.arq'),
  base = read('survey-b.arq'),
  p = readParcel(source)!,
  s = readSurvey(base)!
const check = (patch: Partial<Survey>) => reconcile(p, { ...s, ...patch })
test('public DGT fixture and simulated notch agree with independent GEOS areas', async () => {
  const report = await planningReport(source, compile),
    r = report.survey!
  assert.equal(r.cadastreM2, 1720.419312)
  assert.equal(r.surveyM2, 1705.710157)
  assert.equal(r.disputedM2, 52.03343)
  assert.equal(r.restrictions[0]!.surveyM2, 181.177666)
  assert.equal(r.surveyZones.status, 'split')
  assert.equal(r.controls[1]!.eastM, -0.01)
  assert.equal(r.controls[2]!.within, false)
  assert.equal(r.controlRmsM, Number(Math.sqrt(0.163 / 3).toFixed(6)))
  assert.equal(r.proposedZone, null)
  assert.match(planningHTML(report), /SIMULAÇÃO/)
  assert.deepEqual(
    JSON.parse(
      execFileSync(process.execPath, ['dist/sdk/planning-cli.js', 'examples/survey.arq'], {
        encoding: 'utf8',
      }),
    ).survey,
    r,
  )
})
test('identical areas with different boundaries, winding independent, proposal only', () => {
  const r = check({ boundary: [...s.boundary].reverse() })
  assert.ok(Math.abs(r.areaDeltaM2) < 1e-6)
  assert.equal(r.disputedM2, 0.933783)
  assert.equal(r.proposedZone, 'BD')
  assert.equal(check({ areaToleranceM2: 0.5 }).proposedZone, null)
  assert.equal(check({ controls: [] }).proposedZone, null)
  assert.equal(check({ controls: s.controls.slice(0, 1) }).proposedZone, null)
  assert.equal(check({ controls: readSurvey(source)!.controls }).proposedZone, null)
  assert.equal(check({ positionToleranceM: 0.001 }).positionWithin, false)
  assert.equal(base.includes('@pdm'), false)
})
test('coverage gaps, overlap, duplicate polygons and absence of zoning', () => {
  const z = s.zones[0]!
  assert.equal(check({ zones: [] }).surveyZones.status, 'missing')
  assert.equal(check({ zones: [z, z] }).surveyZones.pieces[0]!.percent, 100)
  const conflict = check({ zones: [z, { ...z, code: 'H3' }] })
  assert.equal(conflict.surveyZones.status, 'conflict')
  assert.equal(conflict.proposedZone, null)
  assert.equal(
    check({ zones: readSurvey(source)!.zones.slice(0, 1) }).surveyZones.status,
    'partial',
  )
  assert.equal(
    check({ zones: [{ ...z, ring: z.ring.map(([x, y]) => [x + 500, y]) }] }).surveyZones.status,
    'uncovered',
  )
})
test('GeoJSON controls and zone properties import with independent projection', () => {
  const file = (k: string) => JSON.parse(read('survey-' + k + '.geojson'))
  const boundary = file('boundary'),
    pts = file('controls'),
    zones = file('zones')
  assert.throws(
    () => importSurvey(boundary, { ...s, mode: 'documented' }, pts, zones),
    /simulation mode/,
  )
  const imported = importSurvey(boundary, s, pts, zones)
  assert.ok(Math.abs(reconcile(p, imported).disputedM2 - 52.03343) < 0.01)
  assert.equal(imported.controls.length, 3)
  assert.throws(() => importSurvey({ ...boundary, crs: {} }, s))
  zones.features[0].properties.zone = 'other'
  assert.throws(() => importSurvey(boundary, s, pts, zones))
  pts.features[1].properties.id = 'P1'
  assert.throws(() => importSurvey(boundary, s, pts))
})
test('source edits round trip and reject invalid evidence', async () => {
  const original = read('cadastro.arq')
  const edit = surveyEdit(original, s)
  assert.deepEqual(readSurvey(original + edit.text), s)
  assert.throws(() => readSurvey(base + edit.text))
  assert.throws(() => surveyEdit('x'.repeat(262144), s))
  assert.throws(() => check({ areaToleranceM2: -1 }))
  assert.throws(() =>
    check({
      boundary: [
        [1, 1],
        [1, 1],
        [2, 2],
      ],
    }),
  )
  assert.throws(() => reconcile(readParcel(read('parcel.arq'))!, s))
  const r = await planningReport(base.replace('Simulação B', '<script>'), compile)
  assert.ok(!planningHTML(r).includes('<script>'))
})
async function study(boundary: XY[], d: number) {
  return planningReport(
    read('parcel.arq').replace(
      /^\/\/ @parcel .*$/m,
      '// @parcel ' +
        JSON.stringify({
          ...readParcel(read('parcel.arq')),
          boundary,
          setbacks: boundary.map(() => d),
        }),
    ),
    compile,
  )
}
test('notch through a room with all four corners inside withholds indices', async () => {
  const r = await study(
    [
      [0, 0],
      [22, 0],
      [22, 20],
      [9, 20],
      [9, 8],
      [8, 8],
      [8, 20],
      [0, 20],
    ],
    0,
  )
  assert.equal(r.convex, false)
  assert.equal(r.checks.coveragePct.actual, null)
  assert.equal(r.envelopeM2, 428)
})
test('narrow neck splits setback envelope into two islands', async () => {
  const r = await study(
    [
      [0, 0],
      [22, 0],
      [22, 9],
      [26, 9],
      [26, 0],
      [45, 0],
      [45, 20],
      [26, 20],
      [26, 11],
      [22, 11],
      [22, 20],
      [0, 20],
    ],
    2,
  )
  assert.equal(r.envelopes.length, 2)
  assert.ok(r.checks.coveragePct.actual)
  assert.ok(r.edges.every((e) => e.within))
})
