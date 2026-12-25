import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { compile } from '../sdk/index.js'
import {
  checkReadiness,
  acceptanceEdit,
  readinessHTML,
  type ReadinessInput,
} from '../sdk/readiness.js'
import { importField, decisionEdit } from '../sdk/field.js'
import { surveyEdit } from '../sdk/survey.js'
import { planningReport } from '../sdk/planning.js'
import { blankAssessment } from '../sdk/validation.js'
const file = (name: string) => ({ name, bytes: readFileSync('examples/' + name) })
const text = (name: string) => file(name).bytes.toString()
const publicCase = text('field.arq')
const files = {
  boundary: file('field.dxf'),
  controls: file('survey-controls.geojson'),
  zones: file('feira-crus-2015.geojson'),
}
const assessment = JSON.parse(text('field.gis.json'))
const first = { role: 'surveyor' as const, reviewer: 'One', day: '2026-12-25', reason: 'Test' }
const second = { ...first, role: 'architect' as const, reviewer: 'Two' }
test('the public case reproduces all geometry but GIS agreement cannot sign off', async () => {
  const input = { files, assessment }
  const r = await checkReadiness(publicCase, compile, input)
  assert.equal(r.status, 'blocked')
  assert.equal(r.reviewStatus, 'returned')
  assert.equal(r.comparison?.agreed, 37)
  assert.deepEqual(
    r.checks.filter((c) => c.ok).map((c) => c.id),
    ['originals', 'replay', 'comparison'],
  )
  await assert.rejects(acceptanceEdit(publicCase, compile, input, first))
  for (const output of [readinessHTML(r), JSON.stringify(r)])
    for (const secret of [
      'field.dxf',
      'Demonstração',
      'AAA001836887',
      '-35117',
      '137650',
      'Rever o ponto',
    ])
      assert.ok(!output.includes(secret))
})
test('missing, byte-edited and oversized files fail closed', async () => {
  const absent = await checkReadiness(publicCase, compile, { files: {} })
  assert.ok(absent.files.every((f) => f.status === 'missing'))
  const r = await checkReadiness(publicCase, compile, {
    files: {
      ...files,
      controls: { ...files.controls, bytes: Buffer.from(text(files.controls.name) + ' ') },
    },
  })
  assert.equal(r.files[1]!.status, 'changed')
  assert.ok(!r.checks.some((c) => c.id === 'replay' && c.ok))
  await assert.rejects(
    checkReadiness(publicCase, compile, {
      files: { boundary: { name: 'bad', bytes: new Uint8Array(1048577) } },
    }),
  )
})
test('replay detects altered stored points and stale comparison input', async () => {
  const changed = publicCase.replace('"P3"', '"P9"')
  const r = await checkReadiness(changed, compile, { files })
  assert.equal(r.checks.find((c) => c.id === 'replay')!.ok, false)
  await assert.rejects(checkReadiness(changed, compile, { files, assessment }), /Stale/)
})
// Exercise the eligible branch in memory only. Do not ship a purported approved project.
async function study() {
  const data = (name: string, x: unknown) => ({ name, bytes: Buffer.from(JSON.stringify(x)) })
  const points = JSON.parse(text('survey-controls.geojson'))
  points.features.pop()
  for (const p of points.features) delete p.properties.simulation
  const files = {
    boundary: file('feira-dgt.geojson'),
    controls: data('controls.json', points),
    zones: data('zones.json', {
      type: 'Feature',
      properties: { zone: 'BD' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-8.56, 40.9],
            [-8.54, 40.9],
            [-8.54, 40.91],
            [-8.56, 40.91],
            [-8.56, 40.9],
          ],
        ],
      },
    }),
  }
  const survey = await importField(
    files,
    {
      mode: 'documented',
      reference: 'test',
      positionToleranceM: 0.1,
      areaToleranceM2: 2,
      zoneReference: 'unit test',
    },
    { acquired: '2026-12-25', authority: '0109', edition: '2026-12-16' },
  )
  const original = text('cadastro.arq')
  const source = original + surveyEdit(original, survey).text
  const plan = await planningReport(source, compile)
  const template = blankAssessment(plan, plan.fieldReview!)
  const { compareAssessment } = await import('../sdk/validation.js')
  const ref = { ...template, day: '2026-12-25', method: 'mock', reference: 'test only' }
  const mock = await compareAssessment(plan, plan.fieldReview!, ref)
  const assessment = {
    ...ref,
    expected: Object.fromEntries(mock.rows.map((x) => [x.key, x.actual])),
  }
  return { source, input: { files, assessment } }
}
test('both current declarations must reference the same complete assessment, in order', async () => {
  const { source, input } = await study()
  const status = async (s: string, i: ReadinessInput = input) =>
    (await checkReadiness(s, compile, i)).status
  assert.equal(await status(source), 'awaiting-surveyor')
  await assert.rejects(acceptanceEdit(source, compile, input, second))
  const one = source + (await acceptanceEdit(source, compile, input, first)).text
  assert.equal(await status(one), 'awaiting-architect')
  await assert.rejects(acceptanceEdit(one, compile, input, { ...second, reviewer: ' ONE ' }))
  const both = one + (await acceptanceEdit(one, compile, input, second)).text
  assert.equal(await status(both), 'record-complete')
  assert.equal(
    await status(both, { ...input, assessment: { ...input.assessment, reference: 'new' } }),
    'awaiting-surveyor',
  )
  for (const patch of [
    { day: '2026-12-23' },
    { kind: 'gis' },
    { expected: {} },
    { expected: { grossM2: 0 } },
  ]) {
    assert.equal(
      await status(both, { ...input, assessment: { ...input.assessment, ...patch } }),
      'blocked',
    )
  }
  const returned = both + (await decisionEdit(both, { ...first, decision: 'return' })).text
  assert.equal(await status(returned), 'awaiting-surveyor')
  const legacy = source + (await decisionEdit(source, { ...first, decision: 'approve' })).text
  assert.equal(await status(legacy), 'awaiting-surveyor')
})
test('CLI reports blocked evidence separately from invocation errors', () => {
  const cli = (...args: string[]) =>
    spawnSync(process.execPath, ['dist/sdk/readiness-cli.js', 'examples/field.arq', ...args], {
      encoding: 'utf8',
    })
  const r = cli('--assessment', 'examples/field.gis.json')
  assert.equal(r.status, 2)
  assert.equal(JSON.parse(r.stdout).comparison.agreed, 37)
  assert.equal(cli('--unknown', 'examples/field.dxf').status, 1)
  assert.equal(cli('--html', '--html').status, 1)
})
