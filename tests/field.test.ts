import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { compile } from '../sdk/index.js'
import { planningReport, planningHTML } from '../sdk/planning.js'
import { readSurvey, surveyEdit } from '../sdk/survey.js'
import {
  fieldReview,
  decisionEdit,
  readDXF,
  fingerprint,
  importField,
  type Decision,
} from '../sdk/field.js'
const file = (name: string) => ({ name, bytes: readFileSync('examples/' + name) })
const read = (name: string) => file(name).bytes.toString()
const src = read('field.arq'),
  dxf = read('field.dxf'),
  cad = read('cadastro.arq')
const decision: Decision = {
  role: 'surveyor',
  reviewer: 'One',
  reason: 'Test',
  day: '2026-12-25',
  decision: 'approve',
}
const accept = async (s: string, changes: Partial<Decision> = {}) =>
  s + (await decisionEdit(s, { ...decision, ...changes })).text
test('DXF preserves grid vertices, rejects curves, ambiguous units and open geometry', () => {
  assert.deepEqual(readDXF(dxf, 'limite'), readSurvey(read('survey.arq'))!.boundary)
  for (const bad of [
    dxf.replace('70\n1\n10', '70\n0\n10'),
    dxf.replace('70\n6', '70\n4'),
    dxf.replace('90\n11', '90\n12'),
    dxf.replace('LIMITE', 'LIMITE\n42\n0.1'),
    dxf.replace('LIMITE', 'LIMITE\n230\n-1'),
    dxf.replace('EOF', 'other'),
    dxf.replace('LIMITE', 'Other'),
    dxf + '\0',
  ])
    assert.throws(() => readDXF(bad, 'LIMITE'))
})
test('real DGT CRUS feature is stale and cannot justify the 2026 zoning', async () => {
  const plan = await planningReport(src, compile)
  assert.equal(plan.survey!.context[0]!.cadastreM2, 1720.419312)
  assert.equal(plan.survey!.context[0]!.date, '2015-06-05')
  assert.equal(plan.survey!.proposedZone, null)
  assert.equal(plan.fieldReview!.status, 'returned')
  assert.ok(plan.fieldReview!.blocked.some((x) => x.includes('publication')))
  assert.ok(!plan.fieldReview!.blocked.some((x) => x.includes('changed')))
  for (const f of plan.survey!.evidence.record!.files)
    assert.equal(f.sha256, await fingerprint(file(f.name)))
  await assert.rejects(accept(src), /Ineligible/)
  assert.match(planningHTML(plan), /2015-06-05/)
})
test('simulation markers and malformed context cannot pass as documented', async () => {
  const s = readSurvey(src)!
  await assert.rejects(
    importField(
      { boundary: file('field.dxf') },
      { ...s, mode: 'documented' },
      { acquired: '2026-12-25', layer: 'LIMITE' },
    ),
    /simulation mode/,
  )
  assert.throws(() => readSurvey(src.replace('2015-06-05', '2015-02-31')))
})
// Generated in memory to exercise the documented branch without distributing fake approvals.
async function study(edition = '2026-12-16') {
  const data = (name: string, v: unknown) => ({ name, bytes: Buffer.from(JSON.stringify(v)) })
  const polygon = (x: number) => ({
    type: 'Polygon',
    coordinates: [
      [
        [-8.55, 40.9],
        [x, 40.9],
        [x, 40.91],
        [-8.55, 40.91],
        [-8.55, 40.9],
      ],
    ],
  })
  const controls = JSON.parse(read('survey-controls.geojson'))
  controls.features = controls.features
    .slice(0, 2)
    .map((f: { properties: { simulation?: boolean } }) => {
      delete f.properties.simulation
      return f
    })
  const zones = data('zone.geojson', {
    type: 'Feature',
    properties: { zone: 'BD' },
    geometry: polygon(-8.54),
  })
  const s = await importField(
    { boundary: file('feira-dgt.geojson'), controls: data('points.geojson', controls), zones },
    {
      reference: 'Unit test',
      mode: 'documented',
      positionToleranceM: 0.1,
      areaToleranceM2: 2,
      zoneReference: 'Unit test',
    },
    { acquired: '2026-12-25', authority: '0109', edition },
  )
  return cad + surveyEdit(cad, s).text
}
test('distinct reviewers, strict sequence, stale decisions and changed evidence', async () => {
  const base = await study()
  assert.equal((await fieldReview(base)).status, 'awaiting surveyor')
  await assert.rejects(accept(base, { role: 'architect' }))
  const one = await accept(base)
  await assert.rejects(accept(one, { role: 'architect' }))
  const both = await accept(one, { role: 'architect', reviewer: 'Two' })
  assert.equal((await fieldReview(both)).status, 'reviewed')
  assert.equal((await fieldReview(both.replace('2.8 m', '3.0 m'))).status, 'awaiting surveyor')
  assert.equal((await fieldReview(both.replace('Unit test', 'Edited'))).status, 'blocked')
  assert.equal((await fieldReview(await accept(both, { decision: 'return' }))).status, 'returned')
  await assert.rejects(fieldReview(both.replace('"One"', '"Other"')), /chain/)
  await assert.rejects(accept(await study('2015-06-05')))
  const plan = await planningReport(both, compile)
  assert.equal(plan.survey!.provisions[0]!.article, 45)
  assert.equal(plan.municipal, undefined)
})
test('HTML escapes reviewer data and MCP matches CLI', async () => {
  const next = await accept(src, { decision: 'note', reason: '<script>alert(1)</script>' })
  assert.match(planningHTML(await planningReport(next, compile)), /&lt;script&gt;/)
  const input =
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'read_project' },
    }) + '\n'
  const run = (name: string) =>
    JSON.parse(
      execFileSync(process.execPath, ['dist/sdk/' + name + '.js', 'examples/field.arq'], {
        input,
        encoding: 'utf8',
      }),
    )
  assert.deepEqual(
    JSON.parse(run('mcp').result.content[0].text).planning.fieldReview,
    run('planning-cli').fieldReview,
  )
})
