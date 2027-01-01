import { licensingFiles } from '../studio/licensing-export.js'
import { strFromU8, unzipSync } from 'fflate'
import { licensingDates } from '../sdk/licensing-dates.js'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  compile,
  reviewChanges,
  revision,
  prepareLicensing,
  readLicensing,
  licensingEdit,
} from '../sdk/index.js'
import {
  portugalHTML,
  readPT,
  portugalReport,
  evidenceEdit,
  screenPortugal,
} from '../sdk/portugal.js'
const file = 'examples/portugal.arq'
const demo = readFileSync(file, 'utf8')
function screen(s: string) {
  const result = compile(s)
  assert.ok(result.success)
  return screenPortugal(s, result.model)
}
function corridor(width: number, length: number, lateral?: boolean) {
  const s =
    'building B { floor F { height 3 m room C { at (0 m,0 m) size (' +
    length +
    ' mm,' +
    (width + 100) +
    ' mm) } } }\n// @pt {"country":"PT","municipality":"Porto","scope":"new-dwelling"}\n// @pt ' +
    JSON.stringify({
      kind: 'corridor',
      target: 'F.C',
      reference: 'A1',
      across: 'depth',
      lossMm: 100,
      lateralDoors: lateral,
    })
  return screen(s).findings.find((f) => f.target === 'F.C')!
}
test('PT rules stay gated until scope is declared', () => {
  assert.equal(screen(demo.split('// @pt')[0]!).summary.pass, 0)
  for (const s of [demo.replace('"PT"', '"ES"'), demo.replace('new-dwelling', 'rehab')]) {
    const r = screen(s)
    assert.ok(r.professionalReviewRequired)
    assert.equal(r.summary.pass + r.summary.fail, 0)
    assert.ok(r.findings.every((f) => !f.proposal))
  }
})
test('PT 3.3.2 short exception, length, side access and boundary cases', () => {
  assert.equal(corridor(1100, 4000).status, 'pass')
  assert.equal(corridor(1099, 4000).status, 'fail')
  assert.equal(corridor(900, 1500, false).status, 'pass')
  assert.equal(corridor(899, 1500, false).minimumMm, 900)
  assert.equal(corridor(899, 1500, false).status, 'fail')
  assert.equal(corridor(900, 1501, false).status, 'fail')
  assert.equal(corridor(900, 1500, true).status, 'fail')
  assert.equal(corridor(900, 1500).status, 'missing')
})
test('modeled lateral doors override a negative declaration', () => {
  const s = demo
    .replace('6 m, 1.15 m', '1.5 m, 1.15 m')
    .replace('0.6 m width 900', '0.2 m width 900')
    .replace('lateralDoors":true', 'lateralDoors":false')
  const compact = s
    .replace('4 m, 4 m', '1.5 m, 4 m')
    .replace('Interior offset 1 m', 'Interior offset 0.1 m')
  assert.equal(screen(compact).findings.find((f) => f.target === 'Piso0.Corredor')?.status, 'fail')
})
test('door limits use deductions, never the gross opening alone', () => {
  const door = (s: string) => screen(s).findings.filter((f) => f.target === 'Piso0.Entrada')
  const threshold = demo
    .replace('"lossMm":80', '"lossMm":130')
    .replace('"headLossMm":50', '"headLossMm":100')
  assert.deepEqual(
    door(threshold).map((f) => f.status),
    ['pass', 'pass'],
  )
  assert.deepEqual(
    door(threshold.replace(':130', ':131').replace(':100,', ':101,')).map((f) => f.status),
    ['fail', 'fail'],
  )
  assert.ok(door(demo.replace('Demo P01', '')).every((f) => f.status === 'missing'))
  assert.equal(door(demo.replace('"lossMm":80,', ''))[0]?.status, 'missing')
})
test('evidence parser rejects malformed, duplicate or unsafe records', () => {
  for (const data of [
    'bad',
    'null',
    '{"country":"PT","scope":"new-dwelling","municipality":"X"}',
    '{"kind":"single-door","target":"F.A","lossMm":-1}',
    '{"kind":"single-door","target":"F.A","clear":100}',
  ])
    assert.throws(() => readPT(demo + '\n// @pt ' + data), /PT line/)
  assert.ok(screen(demo.replace('Piso0.Entrada', 'Piso0.Unknown')).summary.missing >= 2)
})
test('editing evidence retains CRLF and other records', () => {
  const s = demo.replaceAll('\n', '\r\n')
  const edit = evidenceEdit(s, {
    kind: 'single-door',
    target: 'Piso0.Entrada',
    reference: 'Detail 4',
    lossMm: 70,
    headLossMm: 30,
  })
  const revised = s.slice(0, edit.start) + edit.text + s.slice(edit.end)
  assert.equal(readPT(revised).records.length, 3)
  assert.doesNotMatch(revised, /(?<!\r)\n/)
  assert.match(revised, /Detail 4/)
})
test('corrections stay revision-bound and missing details stay open', async () => {
  let s = demo
  for (const n of [2, 1]) {
    const r = await portugalReport(s, compile)
    assert.equal(r.summary.fail, n)
    const candidate = await reviewChanges(s, {
      revision: r.revision,
      operations: [r.findings.find((f) => f.proposal)!.proposal!],
    })
    assert.ok(candidate.success)
    await assert.rejects(reviewChanges(candidate.source, candidate.request), /Stale/)
    s = candidate.source
  }
  assert.deepEqual(screen(s).summary, { pass: 5, fail: 0, missing: 3, review: 2 })
  await assert.rejects(portugalReport('invalid', compile))
})
test('CLI and read-only MCP agree on the source and failures', async () => {
  const cli = JSON.parse(
    execFileSync(process.execPath, ['dist/sdk/pt-cli.js', file], { encoding: 'utf8' }),
  )
  const input =
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'read_project' },
    }) + '\n'
  const result = JSON.parse(
    execFileSync(process.execPath, ['dist/sdk/mcp.js', file], { input, encoding: 'utf8' }),
  )
  const data = JSON.parse(result.result.content[0].text)
  assert.equal(data.revision, await revision(demo))
  assert.equal(cli.revision, data.revision)
  assert.deepEqual(data.portugal.summary, cli.summary)
  assert.deepEqual(cli.summary, { pass: 3, fail: 2, missing: 3, review: 2 })
})
test('Portuguese print report escapes embedded evidence and preserves professional review', async () => {
  const report = await portugalReport(
    demo.replace('Demo P01', '<script>alert(1)</script>'),
    compile,
  )
  const html = portugalHTML(report)
  assert.ok(!html.includes('<script>'))
  assert.ok(html.includes('&lt;script&gt;'))
  assert.ok(html.includes(report.revision))
  assert.match(html, /não certifica/)
})

const accessible = readFileSync('examples/accessibility.arq', 'utf8')
function finding(check: string, ...changes: [string, string][]) {
  const source = changes.reduce((s, [from, to]) => {
    assert.ok(s.includes(from))
    return s.replace(from, to)
  }, accessible)
  const f = screen(source).findings.find((f) => f.check === check)
  assert.ok(f)
  return f
}
test('entry requires both clear dimensions and a reference within room bounds', () => {
  assert.equal(finding('Entrance turn').status, 'pass')
  assert.equal(finding('Entrance turn', ['1550', '1499']).status, 'fail')
  for (const change of ['2401', '3000'])
    assert.equal(finding('Entrance turn', ['1550', change]).status, 'missing')
  assert.equal(finding('Entrance turn', ['A01', ' ']).status, 'missing')
  assert.equal(finding('Entrance turn', ['"clearDepthMm":1550,', '']).status, 'missing')
  assert.equal(finding('Evidence target', ['Piso0.Hall', 'Piso0.Unknown']).status, 'missing')
})
test('counter gap is independent of the kitchen turning circle', () => {
  assert.equal(finding('Counter gap', ['"gapMm":1150', '"gapMm":1199']).status, 'fail')
  assert.equal(finding('Counter gap', ['"gapMm":1150', '"gapMm":1200']).status, 'pass')
  assert.equal(finding('Counter gap', ['"gapMm":1150,', '']).status, 'missing')
  assert.equal(finding('Kitchen turn').clearMm, 1500)
  assert.equal(finding('Kitchen turn', ['1350', '1349']).status, 'fail')
  assert.equal(finding('Kitchen turn', ['"axis":"x"', '"axis":"y"']).clearMm, 1350)
  assert.equal(finding('Kitchen turn', ['1800', '1499']).status, 'fail')
})
test('counter overlap requires documented axis and plinth and caps each side independently', () => {
  assert.equal(finding('Kitchen turn', ['"plinthMm":300', '"plinthMm":299']).creditMm, 0)
  assert.equal(finding('Kitchen turn', ['"startMm":100', '"startMm":101']).creditMm, 150)
  assert.equal(finding('Kitchen turn', ['"endMm":50', '"endMm":110']).creditMm, 200)
  assert.equal(finding('Kitchen turn', ['"plinthMm":300,', '']).status, 'missing')
  assert.equal(finding('Kitchen turn', ['"axis":"x",', '']).status, 'missing')
})
test('stair widths and landing depths are checked independently', () => {
  assert.equal(finding('Flight width').status, 'pass')
  assert.equal(finding('Flight width', ['"lossMm":100', '"lossMm":101']).status, 'fail')
  assert.equal(finding('Landing width', ['1050', '999']).status, 'fail')
  assert.equal(finding('Landing width', ['1050', '1000']).status, 'pass')
  for (const [check, field] of [
    ['Top landing', '"topMm":1150'],
    ['Bottom landing', '"bottomMm":1250'],
  ] as const) {
    assert.equal(finding(check, [field, field.slice(0, -4) + '1199']).status, 'fail')
    assert.equal(finding(check, [field, field.slice(0, -4) + '1200']).status, 'pass')
    assert.equal(finding(check, [field + ',', '']).status, 'missing')
  }
})
test('stair exceptions route to review and undeclared use needs evidence', () => {
  assert.equal(
    finding('Stair scope', ['"alternative":false', '"alternative":true']).status,
    'review',
  )
  assert.equal(finding('Stair scope', ['"habitable":true', '"habitable":false']).status, 'review')
  assert.equal(finding('Stair scope', ['"habitable":true,', '']).status, 'missing')
  assert.equal(finding('Stair scope', ['Piso1.Escada', 'Piso1.Unknown']).status, 'missing')
  assert.equal(finding('Flight width', ['E01', '']).status, 'missing')
})
test('PT evidence is typed and printable output escapes details', async () => {
  assert.throws(() => readPT(accessible.replace('"axis":"x"', '"axis":"z"')), /PT line/)
  for (const bad of ['"gapMm":-1', '"gapMm":0.5', '"habitable":"yes"'])
    assert.throws(() => readPT(accessible.replace('"gapMm":1150', bad)), /PT line/)
  assert.throws(
    () => readPT(accessible.replace('"habitable":true', '"habitable":"true"')),
    /boolean/,
  )
  const report = await portugalReport(accessible.replace('C01', '<script>'), compile)
  assert.deepEqual(report.summary, { pass: 16, fail: 2, review: 2, missing: 0 })
  assert.ok(report.findings.every((f) => !f.proposal))
  const html = portugalHTML(report)
  assert.match(html, /Projeção considerada 150 mm/)
  assert.match(html, /&lt;script&gt;/)
  assert.doesNotMatch(html, /<script>/)
})

test('Portuguese filing dates distinguish prior acts, preliminary review and the amended forms', () => {
  const review = licensingDates
  assert.equal(review('', '2026-12-29', 'unknown'), 'missing')
  assert.equal(review('2026-11-31', '2026-12-29', 'unknown'), 'missing')
  assert.equal(review('2026-12-30', '2026-12-29', 'unknown'), 'invalid')
  assert.equal(review('2026-09-10', '2026-09-15', 'preliminary'), 'prior')
  assert.equal(review('2026-09-10', '2026-12-29', 'unknown'), 'stage')
  assert.equal(review('2026-09-10', '2026-12-29', 'later'), 'prior')
  assert.equal(review('2026-09-10', '2026-12-29', 'preliminary'), 'amended')
  assert.equal(review('2026-10-01', '2026-12-29', 'unknown'), 'boundary')
  assert.equal(review('2026-10-02', '2026-12-28', 'unknown'), 'original')
  assert.equal(review('2026-10-02', '2026-12-29', 'unknown'), 'amended')
  assert.equal(review('2026-12-31', '2027-01-02', 'unknown'), 'future')
})

const study = readFileSync('examples/licensing.arq', 'utf8')
const sheet = readLicensing(study)
const codes = (r: Awaited<ReturnType<typeof prepareLicensing>>) => r.list.map((x) => x.code)
test('Licensing distinguishes geometric quantities, municipal findings and partial prices', async () => {
  const d = await prepareLicensing(study, compile)
  assert.equal(d.revision, await revision(study))
  assert.equal(d.draftRevision, d.revision)
  assert.equal(d.regime, 'amended')
  assert.equal(d.professionalReviewRequired, true)
  const metrics = new Map(d.areaRows.map((r) => [r.label, r.value]))
  assert.equal(metrics.get('Superfície da parcela'), 324)
  assert.equal(metrics.get('Implantação geométrica'), 120)
  assert.equal(metrics.get('Área bruta geométrica'), 240)
  assert.equal(metrics.get('Área impermeabilizada equivalente'), 150)
  assert.equal(metrics.get('Área permeável equivalente'), 174)
  assert.equal(metrics.get('Área permeável física'), null)
  assert.equal(metrics.get('Volumetria'), null)
  assert.ok(d.issues.some((s) => s.includes('simulado')))
  assert.ok(d.issues.some((s) => s.includes('fora do limite')))
  assert.equal(d.cost.benchmark, 300000)
  assert.equal(d.cost.missing, d.cost.estimate.length)
  assert.ok(d.cost.missing > 0)
  assert.equal(
    (await prepareLicensing(study, compile, { ...sheet, costSource: ' ' })).cost.benchmark,
    null,
  )
  const changed = await prepareLicensing(study, compile, {
    ...sheet,
    otherEUR: 1500,
    permeableM2: 50,
    sealedM2: 80,
  })
  assert.equal(changed.cost.benchmark, 301500)
  assert.ok(changed.issues.some((s) => s.includes('diverge da parcela')))
  assert.notEqual(changed.draftRevision, d.draftRevision)
  assert.equal(changed.revision, d.revision)
})
test('Licensing isolates procedures, dates and municipal references', async () => {
  const run = (o: Partial<typeof sheet>) => prepareLicensing(study, compile, { ...sheet, ...o })
  const licence = await run({})
  assert.ok(
    codes(licence).includes('ER') &&
      !codes(licence).includes('TRER') &&
      !codes(licence).includes('DO'),
  )
  const pip1 = await run({ procedure: 'pip1' })
  assert.deepEqual(codes(pip1), ['LOC', 'REQ', 'CRP', 'LOCPL', 'MS', 'DES'])
  assert.equal(pip1.list.at(-1)?.requirement, 'Facultativo')
  const pip2 = await run({ procedure: 'pip2', start: '2026-11-01', action: '2026-12-28' })
  assert.ok(codes(pip2).includes('TRER') && !codes(pip2).includes('INE'))
  const notice = await run({ procedure: 'notice', municipality: ' porto ' })
  assert.ok(
    codes(notice).includes('DO') && codes(notice).includes('DFO') && !codes(notice).includes('ER'),
  )
  assert.match(notice.list[0]!.condition, /Portal do Munícipe/)
  assert.ok(notice.issues.some((s) => s.includes('divergente')))
  assert.ok(!notice.sources.some((r) => r.join(' ').includes('cm-feira')))
  assert.ok(!notice.areaRows.some((r) => r.label.includes('PDM')))
  const elsewhere = await prepareLicensing(
    study.replace('"country":"PT"', '"country":"ES"'),
    compile,
  )
  assert.ok(elsewhere.list.every((r) => r.requirement === 'Interno'))
  const manual = await run({ municipality: 'Braga', localRules: 'Exemplo de referência local' })
  assert.match(manual.list[0]!.condition, /Exemplo de referência local/)
  assert.ok(manual.issues.some((s) => s.includes('Sem perfil local')))
  for (const action of ['', '2026-12-15', '2027-01-02', '2026-15-10']) {
    const held = await run({ action })
    assert.deepEqual(codes(held), ['LOC', 'DATA'])
    assert.ok(!held.areaRows.some((r) => r.label.includes('PDM')))
  }
  const ground = readFileSync('examples/terrain-excavation.arq', 'utf8')
  const terrain = await prepareLicensing(ground, compile, { ...sheet, procedure: 'terrain' })
  assert.ok(codes(terrain).includes('EXE') && !codes(terrain).includes('PL'))
  assert.ok(terrain.areaRows.some((r) => r.label === 'Reaterro' && r.value! > 0))
  assert.deepEqual(terrain.cost.estimate.map((r) => r.item).sort(), [
    'site_backfill',
    'site_cut',
    'site_excavation',
    'site_fill',
  ])
  assert.equal(terrain.cost.benchmark, null)
})
test('Licensing edits preserve source and reject ambiguous or invalid inputs', async () => {
  const original = study.split('// Simulation')[0]!.trim().replaceAll('\n', '\r\n')
  const insert = licensingEdit(original, sheet)
  const updated = original + insert.text
  assert.ok(insert.text.startsWith('\r\n// @licensing'))
  assert.deepEqual(readLicensing(updated), sheet)
  assert.equal(
    (await prepareLicensing(original, compile, sheet)).draftRevision,
    await revision(updated),
  )
  const d = await prepareLicensing(original, compile)
  assert.equal(d.areaRows[0]!.value, null)
  assert.equal(d.cost.gross, 240)
  assert.throws(() => readLicensing(updated + insert.text), /mais de uma/)
  assert.throws(() => licensingEdit(study, { ...sheet, dwellings: 1.2 }), /dwellings/)
  assert.throws(() => licensingEdit(study, { ...sheet, unitEUR: NaN }), /unitEUR/)
  assert.throws(() => licensingEdit(study, { ...sheet, affordable: 2 }), /fogos/)
  assert.throws(() => licensingEdit(original + ' '.repeat(262144), sheet), /256 KiB/)
  await assert.rejects(prepareLicensing('broken', compile, sheet))
})
test('Office export binds all four drafts to the same revision and keeps user text inert', async () => {
  const text = '=2+2 <ensaio> & revisão'
  const d = await prepareLicensing(study, compile, { ...sheet, applicant: text, costSource: text })
  const files = licensingFiles(d)
  assert.equal(Object.keys(files).length, 4)
  for (const [name, bytes] of Object.entries(files)) {
    const parts = unzipSync(bytes)
    const doc = name.endsWith('.docx')
    assert.ok(parts['_rels/.rels'] && parts['[Content_Types].xml'])
    const body = strFromU8(parts[doc ? 'word/document.xml' : 'xl/worksheets/sheet1.xml']!)
    assert.ok(body.includes(d.draftRevision))
    assert.ok(body.includes('Rascunho'))
    if (!doc) assert.equal(strFromU8(parts['xl/styles.xml']!).match(/<\/patternFill>/g)?.length, 2)
    if (doc || name.startsWith('03')) assert.ok(body.includes('=2+2 &lt;ensaio&gt; &amp; revisão'))
    if (name.startsWith('03')) {
      assert.doesNotMatch(body, /<f>=?2\+2/)
      assert.match(body, /<v>300000<\/v>/)
      const row = body.match(/<c r="G(\d+)"[^>]*><f>ROUND\(D(\d+)\*F(\d+),2\)/)
      assert.ok(row && row[1] === row[2] && row[1] === row[3])
    }
  }
})
