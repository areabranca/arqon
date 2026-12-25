import { discrepancyGeoJSON } from '../sdk/validation.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { compile } from '../sdk/index.js'
import { planningReport } from '../sdk/planning.js'
import { decisionEdit } from '../sdk/field.js'
import { blankAssessment, comparisonHTML, compareAssessment } from '../sdk/validation.js'
const project = 'examples/field.arq'
const source = readFileSync(project, 'utf8')
const fixture = 'examples/field.gis.json'
const input = JSON.parse(readFileSync(fixture, 'utf8'))
const plan = await planningReport(source, compile),
  review = plan.fieldReview!
const run = (expected: unknown) => compareAssessment(plan, review, { ...input, expected })
test('independent GEOS, PROJ and DXF results agree while the field decision remains returned', async () => {
  const result = await run(input.expected)
  assert.equal(result.agreed, 37)
  assert.equal(result.status, 'agreement')
  assert.equal(result.mode, 'simulation')
  assert.equal(result.reviewStatus, 'returned')
  assert.ok(result.blocked.length)
  assert.equal(result.rows.find((r) => r.key === 'control/P3/within')!.actual, false)
  assert.equal(result.rows.find((r) => r.key === 'zoneCandidate')!.actual, 'withheld')
  assert.equal(plan.survey!.proposedZone, null)
  assert.match(comparisonHTML(result), /SIMULAÇÃO/)
})
test('template leaves expected values blank, missing rows cannot pass, zero and false survive', async () => {
  const template = blankAssessment(plan, review)
  assert.ok(Object.values(template.expected).every((x) => x === null))
  assert.equal((await run(template.expected)).missing, 37)
  const partial = await run({ areaWithin: false, 'control/P3/northM': 0 })
  assert.equal(partial.status, 'incomplete')
  assert.equal(partial.agreed, 2)
})
test('comparison respects tolerances and reports the sign, numeric and categorical disagreements', async () => {
  const expected = { ...input.expected, footprintM2: 120.01 }
  assert.equal((await run(expected)).status, 'agreement')
  const result = await run({ ...expected, footprintM2: 121, zoneCandidate: 'BD', areaWithin: true })
  assert.equal(result.differences, 3)
  assert.equal(result.rows.find((x) => x.key === 'footprintM2')!.delta, -1)
  assert.equal(result.status, 'discrepancy')
})
test('project edit invalidates assessment but additional reviewer notes preserve the basis', async () => {
  const changed = await planningReport(source.replace('2.8 m', '3.0 m'), compile)
  await assert.rejects(compareAssessment(changed, changed.fieldReview!, input), /Stale/)
  const edit = await decisionEdit(source, {
    day: '2026-12-25',
    role: 'architect',
    decision: 'note',
    reason: 'Test',
    reviewer: 'Simulation',
  })
  const noted = await planningReport(source + edit.text, compile)
  assert.equal((await compareAssessment(noted, noted.fieldReview!, input)).agreed, 37)
})
test('unknown keys, incorrect types, non-finite numbers, invalid dates and HTML injection', async () => {
  for (const bad of [{ typo: 2 }, { storeys: '2' }, { areaWithin: 0 }, { grossM2: Infinity }])
    await assert.rejects(run(bad))
  await assert.rejects(compareAssessment(plan, review, { ...input, day: '2026-02-31' }))
  const html = comparisonHTML(
    await compareAssessment(plan, review, { ...input, reference: '<script>bad()</script>' }),
  )
  assert.ok(html.includes('&lt;script&gt;') && !html.includes('<script>'))
})
test('CLI separates matching, invalid, discrepant and incomplete references', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arqon-validation-'))
  const path = join(dir, 'input.json')
  function cli(arg: string) {
    return spawnSync(process.execPath, ['dist/sdk/validation-cli.js', project, arg], {
      encoding: 'utf8',
    })
  }
  try {
    assert.equal(cli(fixture).status, 0)
    assert.equal(JSON.parse(cli('--template').stdout).expected.areaDeltaM2, null)
    for (const [expected, status] of [
      [{ typo: 0 }, 1],
      [{ areaWithin: true }, 2],
      [{}, 3],
    ] as const) {
      writeFileSync(path, JSON.stringify({ ...input, expected }))
      assert.equal(cli(path).status, status)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
test('disputed-area polygons are closed GeoJSON with original projected areas and no reviewer names', () => {
  const data = discrepancyGeoJSON(plan, review)
  assert.deepEqual(
    new Set(data.features.map((f) => f.properties.side)),
    new Set(['cadastre-only', 'survey-only']),
  )
  let total = 0
  for (const f of data.features) {
    assert.ok(f.properties.simulation)
    total += f.properties.areaM2
    for (const r of f.geometry.coordinates) {
      assert.deepEqual(r[0], r.at(-1))
      assert.ok(r.every(([x, y]) => x > -9 && x < -8 && y > 40 && y < 41))
    }
  }
  assert.ok(Math.abs(total - 52.03343) < 1e-6)
  assert.ok(!JSON.stringify(data).includes('Demonstração'))
})
