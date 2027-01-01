import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { strFromU8, unzipSync } from 'fflate'
import {
  compile,
  compareStructure,
  revision,
  readMunicipal,
  municipalEdit,
  packFor,
  prepareLicensing,
  readLicensing,
} from '../sdk/index.js'
import { planningHTML, planningReport } from '../sdk/planning.js'
import { inspectSource } from '../sdk/language.js'
import { licensingFiles } from '../studio/licensing-export.js'

const sample = (name: string) => readFileSync('examples/' + name + '.arq', 'utf8')
const gaia = sample('pdm-gaia'),
  ovar = sample('pdm-ovar'),
  porto = sample('pdm-porto')
async function run(s: string) {
  const d = await prepareLicensing(s, compile)
  return Object.fromEntries(d.municipalStudy!.findings.map((f) => [f.key, f]))
}
test('four dated municipal profiles reach both editable documents with a single revision', async () => {
  for (const s of [sample('licensing'), gaia, ovar, porto]) {
    assert.equal((await inspectSource(s, compile)).valid, true)
    const d = await prepareLicensing(s, compile)
    const p = await planningReport(s, compile)
    assert.equal(p.revision, d.draftRevision)
    assert.ok(d.municipalStudy)
    assert.equal(packFor(d.municipal)?.id, d.municipalStudy.pack.id)
    assert.deepEqual(d.municipalStudy.findings, p.municipal?.findings)
    const files = licensingFiles(d)
    const xml = strFromU8(unzipSync(files['01-Memoria.docx'])['word/document.xml']!)
    const xls = strFromU8(unzipSync(files['02-Quadro.xlsx'])['xl/worksheets/sheet1.xml']!)
    for (const finding of d.municipalStudy.findings) {
      assert.ok(xml.includes(finding.article) && xls.includes(finding.article))
    }
    for (const result of [xml, xls, planningHTML(p)]) {
      assert.ok(result.includes(d.municipalStudy.pack.instrument))
      assert.ok(result.includes(d.municipalStudy.pack.source))
    }
    for (const settings of [
      { action: '2027-01-02' },
      { action: '' },
      { municipality: 'Braga' },
      { procedure: 'pip1' as const },
    ]) {
      const held = await prepareLicensing(s, compile, { ...readLicensing(s), ...settings })
      assert.equal(held.municipalStudy, null)
    }
  }
})
test('Ovar distinguishes all three zones, exclusions, façade and evidenced impervious area', async () => {
  const b = await run(ovar)
  assert.equal(b.far?.status, 'outside')
  assert.equal(b.storeys?.limit, 2)
  assert.equal(b.sealed?.limit, 65)
  assert.equal(
    (await run(ovar.replace('"imperviousM2":150', '"imperviousM2":90'))).sealed?.status,
    'review',
  )
  assert.equal((await run(ovar.replace('"H2"', '"H1"'))).far?.limit, 2.4)
  assert.equal((await run(ovar.replace('"H2"', '"BD"'))).far?.limit, 0.6)
  assert.equal(
    (await run(ovar.replace('"excludedM2":0', '"excludedM2":13.2'))).far?.status,
    'within',
  )
  assert.equal(
    (await run(ovar.replace('"excludedM2":0', '"excludedM2":241'))).far?.status,
    'review',
  )
  assert.equal((await run(ovar.replace('"imperviousM2":150,', ''))).sealed?.status, 'missing')
  assert.equal(
    (await run(ovar.replace('"imperviousM2":150', '"imperviousM2":360'))).sealed?.status,
    'review',
  )
  assert.equal(
    (await run(ovar.replace('"facadeHeightM":6.1', '"facadeHeightM":7.501'))).facade?.status,
    'outside',
  )
})
test('Gaia checks actual third/second ratio and leaves admissibility open', async () => {
  const c = await run(gaia)
  assert.equal(c.third?.actual, 50)
  assert.equal(c.third?.status, 'within')
  assert.equal(c.storeys?.status, 'review')
  assert.equal(c.body?.limit, 24)
  const t = await run(
    gaia
      .replace('"MC"', '"MT"')
      .replace(',"bodyM":12', '')
      .replace('5.8 m, 9.8 m', '5.801 m, 9.8 m'),
  )
  assert.equal(t.third?.status, 'outside')
  assert.equal(t.body, undefined)
  assert.equal((await run(gaia.replace('"datumZero":true', '"datumZero":false'))).third, undefined)
})
test('Porto applies upper setbacks only to moradia and leaves small low-density sites open', async () => {
  assert.equal((await run(porto)).setback?.status, 'within')
  assert.equal((await run(porto.replace('"upperHeightM":6', '"upperHeightM":8'))).setback?.limit, 4)
  const small = porto
    .replace('"M"', '"BD"')
    .replace('"upperHeightM":6,"upperSetbackM":3', '"excludedM2":0')
  assert.equal((await run(small)).scope?.status, 'review')
  const large = await run(small.replace('[18,0],[18,18],[0,18]', '[40,0],[40,25],[0,25]'))
  assert.equal(large.sealed?.limit, 30)
  assert.equal(large.far?.limit, 0.2)
  assert.equal(large.far?.status, 'outside')
})
test('Municipal declarations reject unknown fields, duplicates, special contexts and contradictory municipalities', async () => {
  for (const bad of [
    ovar + ovar,
    ovar.replace('"H2"', '"toString"'),
    porto.replace('"M"', '"H2"'),
    gaia.replace('"bodyM":12', '"bodyM":-1'),
  ])
    assert.throws(() => readMunicipal(bad))
  assert.equal((await run(gaia.replace('"standard"', '"special"'))).scope?.status, 'review')
  const crlf = gaia.replaceAll('\n', '\r\n')
  const e = municipalEdit(crlf, readMunicipal(porto))
  const changed = crlf.slice(0, e.start) + e.text + crlf.slice(e.end)
  assert.doesNotMatch(changed, /(?<!\r)\n/)
  assert.equal((await planningReport(changed, compile)).municipal?.findings[0]?.status, 'review')
  assert.equal((await prepareLicensing(changed, compile)).municipalStudy, null)
  const html = planningHTML(
    await planningReport(porto.replace('Hipótese fictícia', '<script>'), compile),
  )
  assert.doesNotMatch(html, /<script>/)
})
test('Structural review traces beam seats and nearby supports without classifying capacity', async () => {
  const s = sample('portico')
  const proposed = s.replace(/^ +column EastPost.*$/m, '')
  const d = await compareStructure(s, proposed, compile)
  assert.ok(d.professionalReviewRequired)
  assert.equal(d.baseRevision, await revision(s))
  assert.equal(d.candidateRevision, await revision(proposed))
  assert.ok(
    d.differences.some(
      (c) => c.id === 'Ground.EastPost' && c.kind === 'Pilar' && c.change === 'Removido',
    ),
  )
  assert.ok(d.differences.some((c) => c.id === 'Ground.Transfer' && c.kind.includes('Fim da viga')))
  assert.ok(!d.differences.some((c) => c.kind.includes('Início da viga')))
  assert.deepEqual((await compareStructure(s, s + '\n// revision', compile)).differences, [])
  await assert.rejects(compareStructure(s, porto, compile), /nomes/)
  await assert.rejects(compareStructure(s, 'invalid', compile))
})
