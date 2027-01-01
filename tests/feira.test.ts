import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import test from 'node:test'
import assert from 'node:assert/strict'
import { compile, revision } from '../sdk/index.js'
import { planningReport, planningHTML } from '../sdk/planning.js'
import {
  assessFeira,
  feiraPack,
  feiraZones,
  pdmEdit,
  readPDM,
  type FeiraEvidence,
} from '../sdk/feira.js'
const file = 'examples/feira.arq'
const demo = readFileSync(file, 'utf8')
const e = readPDM(demo)!
const m: Parameters<typeof assessFeira>[1] = {
  boundary: [
    [0, 0],
    [18, 0],
    [18, 18],
    [0, 18],
  ],
  areaM2: 324,
  grossAllM2: 240,
  storeys: 2,
  coveragePct: 37,
  hasZero: true,
}
function findings(changes: Partial<FeiraEvidence> = {}, metrics: Partial<typeof m> = {}) {
  const r = assessFeira({ ...e, ...changes }, { ...m, ...metrics })
  return Object.fromEntries(r.findings.map((f) => [f.key, f]))
}
test('same simulated parcel, different upper floor, project targets remain independent', async () => {
  const a = await planningReport(demo, compile)
  const b = await planningReport(readFileSync('examples/feira-revised.arq', 'utf8'), compile)
  assert.ok(
    a.municipal && b.municipal && 'farBalanceM2' in a.municipal && 'farBalanceM2' in b.municipal,
  )
  assert.deepEqual(a.parcel, b.parcel)
  assert.deepEqual(a.municipal.evidence, b.municipal.evidence)
  assert.equal(a.municipal.farBalanceM2, -13.2)
  assert.equal(b.municipal.farBalanceM2, 10.8)
  assert.equal(a.checks.far.within, true)
  assert.equal(a.municipal.findings.find((f) => f.key === 'far')?.status, 'outside')
  assert.ok(b.municipal.findings.every((f) => f.status === 'within'))
  assert.ok(b.municipal.professionalReviewRequired)
})
test('seven zone articles and limits are pinned to the dated regulation', () => {
  assert.equal(feiraPack.effectiveFrom, '2026-12-17')
  assert.deepEqual(
    Object.values(feiraZones).map((z) => [z.article, z.far, z.storeys]),
    [
      [36, 1.4, 7],
      [37, 1.3, 6],
      [38, 1, 4],
      [41, 1.6, 10],
      [42, 1.3, 6],
      [43, 1, 3],
      [45, 0.7, 3],
    ],
  )
  for (const zone of Object.keys(feiraZones) as (keyof typeof feiraZones)[]) {
    const z = feiraZones[zone]
    const f = findings({ zone }, { grossAllM2: z.far * 324, storeys: z.storeys })
    assert.equal(f.far?.status, 'within')
    assert.equal(f.storeys?.status, 'within')
    assert.equal(findings({ zone }, { grossAllM2: z.far * 324 + 0.001 }).far?.status, 'outside')
    assert.equal(
      findings({ zone }, { storeys: z.storeys + 1 }).storeys?.status,
      zone === 'H3' ? 'review' : 'outside',
    )
  }
  assert.equal(findings({ zone: 'H3' }, { storeys: 5 }).storeys?.status, 'outside')
})
test('lot area and frontage distinguish typologies, closing edges and missing frontage', () => {
  assert.equal(findings({}, { areaM2: 299.99 }).area?.status, 'outside')
  assert.equal(findings({ zone: 'H2' }, { areaM2: 200 }).area?.status, 'within')
  assert.equal(findings({}, { areaM2: 300 }).area?.status, 'within')
  for (const [form, width] of [
    ['row', 8],
    ['semi', 11],
    ['detached', 18],
  ] as const) {
    const front = (w: number) =>
      findings(
        { form, publicEdge: 4 },
        {
          boundary: [
            [0, 0],
            [20, 0],
            [20, w],
            [0, w],
          ],
        },
      ).front
    assert.equal(front(width)?.status, 'within')
    assert.equal(front(width - 0.001)?.status, 'outside')
  }
  assert.equal(findings({ publicEdge: 5 }).access?.status, 'missing')
  assert.equal(findings({ facadeM: 19 }).access?.status, 'outside')
  assert.equal(findings({ land: 'parcel', facadeM: 19 }).access?.status, 'review')
})
test('general coverage exceptions for lots and low-density rules', () => {
  assert.equal(findings({ zone: 'C1' }).coverage, undefined)
  assert.equal(
    findings({ zone: 'C1', land: 'parcel' }, { coveragePct: 70 }).coverage?.status,
    'within',
  )
  assert.equal(findings({ land: 'parcel' }).area, undefined)
  assert.equal(findings({ land: 'parcel' }).front, undefined)
  assert.equal(findings({}, { coveragePct: 60.01 }).coverage?.status, 'outside')
  assert.equal(findings({}, { coveragePct: null }).scope?.status, 'review')
})
test('unknowns and special contexts never silently default to a zone or deduction', () => {
  assert.equal(assessFeira({ pack: feiraPack.id }, m).findings[0]?.status, 'missing')
  assert.equal(findings({ mapReference: ' ' }).scope?.status, 'missing')
  assert.equal(findings({ context: 'special' }).scope?.status, 'review')
  assert.equal(findings({ datumZero: false }).far?.status, 'review')
  assert.equal(findings({}, { hasZero: false }).storeys?.status, 'missing')
  assert.equal(findings({ excludedM2: 241 }).far?.status, 'review')
  const { excludedM2, ...partial } = e
  assert.equal(assessFeira(partial, m).findings.find((f) => f.key === 'far')?.status, 'missing')
})
test('art. 30(7) counts enclosed basement before explicit exclusions', async () => {
  const basement = demo.replace(
    'floor Piso0 {\n    elevation 0 m',
    'floor Cave { elevation -3 m height 2.8 m slab 200 mm thickness 200 mm room Garagem { at (5 m,5 m) size (3.8 m,4.8 m) } } floor Piso0 { above Cave',
  )
  const report = await planningReport(
    basement.replace('"excludedM2":0', '"excludedM2":15'),
    compile,
  )
  assert.equal(report.grossM2, 240)
  const r = report.municipal
  assert.ok(r && 'grossAllM2' in r && 'countedM2' in r)
  assert.equal(r.grossAllM2, 260)
  assert.equal(r.countedM2, 245)
  assert.equal(r.findings.find((f) => f.key === 'storeys')?.actual, 2)
})
test('strict annotation data, CRLF replacement, removal and HTML escaping', async () => {
  for (const patch of [
    { pack: 'PT.UNKNOWN' },
    { zone: 'toString' },
    { excludedM2: -1 },
    { publicEdge: 1.5 },
    { land: 'unknown' },
    { datumZero: 'true' },
    { foo: true },
  ]) {
    assert.throws(() => readPDM('// @pdm ' + JSON.stringify({ ...e, ...patch })))
  }
  assert.throws(() => readPDM(demo + demo))
  const s = demo.replaceAll('\n', '\r\n')
  function edit(source: string, p: FeiraEvidence | null) {
    const t = pdmEdit(source, p)
    return source.slice(0, t.start) + t.text + source.slice(t.end)
  }
  const html = planningHTML(
    await planningReport(edit(s, { ...e, mapReference: '<script>' }), compile),
  )
  assert.doesNotMatch(html, /<script>/)
  assert.match(html, /&lt;script&gt;/)
  assert.match(html, /SIMULAÇÃO/)
  assert.match(html, /30853\/2026\/2/)
  const clean = edit(s, null)
  assert.equal((await planningReport(clean, compile)).municipal, undefined)
  assert.doesNotMatch(edit(clean, e), /(?<!\r)\n/)
  assert.deepEqual(readPDM(edit(clean, e)), e)
})
test('CLI and read-only MCP agree on the same municipal findings', async () => {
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
  assert.equal(data.revision, await revision(demo))
  assert.deepEqual(data.planning.municipal, cli.municipal)
  assert.deepEqual(cli, await planningReport(demo, compile))
})
