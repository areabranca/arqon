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

import {previewTerrainSurvey,readSurveyPoints,sampleContourLines,type TerrainSurvey} from '../sdk/index.js'
import {interpolate} from '../sdk/survey-points.js'
const terrain=read('terrain.arq')
const series:TerrainSurvey={
 text:read('topography-2026-12-10.csv'),date:'2026-12-10',vertical:'absolute',origin:[50000,150000],radiusM:8,
 previous:{text:read('topography-2026-09-10.xyz'),date:'2026-09-10',unit:'m'}
}
test('topography comparison normalizes reordered PT headers and previews quantities before applying',async()=>{
 const v=await previewTerrainSurvey(terrain,series)
 const r=v.report
 assert.deepEqual([r.measured,r.interpolated,r.missing,r.compared,r.deltaMinMm,r.deltaMaxMm],[8,1,0,9,100,100])
 assert.equal(r.fit?.maxMm,0)
 assert.equal(r.before?.fillM3,21)
 assert.ok(Math.abs(r.after!.cutM3-30.24)<1e-8)
 assert.ok(Math.abs(r.after!.fillM3-13.44)<1e-8)
 assert.throws(()=>v.apply(terrain+'\n'),/Stale/)
 const edited=v.apply(terrain)
 assert.equal(edited.split('proposed [')[1],terrain.split('proposed [')[1])
 assert.equal((await previewTerrainSurvey(edited,series)).apply(edited),edited)
})
test('outside coverage or sparse support never fills missing levels with zero',async()=>{
 const v=await previewTerrainSurvey(terrain,{...series,radiusM:2})
 assert.equal(v.report.missing,1)
 assert.equal(v.report.after,null)
 assert.throws(()=>v.apply(terrain),/coverage/)
 assert.equal(interpolate([[1,0,40],[1,1,80],[0,2,130]],0,0,10),null)
 assert.equal(interpolate([[-1,0,0],[1,0,100],[0,2,130]],0,0,10)?.z,50)
 assert.equal(interpolate([[1,0,10],[0,1,20],[-1,-1,30]],0,0,10)?.z,20)
})
test('new terrain initializes proposal on the chosen floor and retains trailing comments',async()=>{
 const plain=terrain.slice(0,terrain.indexOf('  terrain Site'))+'}\n// keep }'
 const v=await previewTerrainSurvey(plain,{...series,create:{floor:'Ground',datumM:125,columns:3,rows:3,coverMm:200,separationMm:100}})
 const output=v.apply(plain),result=compile(output)
 assert.ok(result.success)
 assert.ok(output.endsWith('// keep }'))
 const t=result.model.routingMm!.terrain!
 assert.deepEqual(t.xs,[-2000,4000,10000])
 assert.deepEqual(t.ys,[-7000,0,7000])
 assert.deepEqual(t.existing,t.proposed)
 assert.equal(v.report.after!.cutM3,0)
})
test('survey import preserves comments and line endings around existing levels',async()=>{
 const raw=terrain.replace('existing [400 mm','// existing [0 mm]\n    existing [400 mm').replace('400 mm,-100 mm','400 mm, // first\n -100 mm').replaceAll('\n','\r\n')
 const out=(await previewTerrainSurvey(raw,series)).apply(raw)
 assert.ok(out.includes('// existing [0 mm]\r\n    existing [500 mm, // first\r\n 0 mm'))
})
test('align centimetres, rotate, apply vertical offset and reject inconsistent observations',async()=>{
 const f={vertical:'relative',unit:'cm',origin:[10,20],rotationDeg:90,offsetM:0.1} as const
 const frame={...f,origin:[10,20] as [number,number]}
 const text='1000 2000 0\n1000 2100 10\n900 2000 20\n1000 2100 10'
 const result=readSurveyPoints(text,frame,50000)
 assert.equal(result.duplicates,1)
 assert.ok(result.points.some(([x,y,z])=>x===1000&&y===0&&z===200))
 assert.throws(()=>readSurveyPoints(text+'\n1000 2100 11',frame,0),/Conflicting/)
 assert.throws(()=>readSurveyPoints(text,{vertical:'relative'},0),/units/)
 assert.throws(()=>readSurveyPoints(series.text,frame,0),/units/)
 assert.throws(()=>readSurveyPoints('0 0 0\n1 1 1\n2 2 2',frame,0),/collinear/)
 await assert.rejects(previewTerrainSurvey(terrain,{...series,date:'2026-02-31'}),/dates/)
 await assert.rejects(previewTerrainSurvey(terrain,{...series,date:'2026-08-01'}),/dates/)
})
test('contour adapter samples each segment once at constant elevation',()=>{
 const points=sampleContourLines([{elevationM:12,vertices:[[0,0],[4,0],[4,2]]}],2)
 assert.deepEqual(points,[[0,0,12],[2,0,12],[4,0,12],[4,2,12]])
})
test('units belong to individual dates and whitespace XYZ accepts decimal commas',async()=>{
 const previous={text:'0,0 0,0 0,0\n0,0 1,0 0,0\n1,0 0,0 0,0',date:'2026-01-01'}
 assert.equal(readSurveyPoints(previous.text,{unit:'m',vertical:'relative'},0).points.length,3)
 await assert.rejects(previewTerrainSurvey(terrain,{...series,unit:'m',previous}),/units/)
 const earlier=series.previous!
 const points=earlier.text.split('\n').filter(l=>l&&!l.startsWith('#')).map(l=>l.split(' ').map(n=>Math.round(Number(n)*1000)).join(' ')).join('\n')
 const result=await previewTerrainSurvey(terrain,{...series,unit:'m',previous:{...earlier,text:points,unit:'mm'}})
 assert.equal(result.report.deltaMinMm,100)
})
