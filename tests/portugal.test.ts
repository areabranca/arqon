import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import test from 'node:test'
import assert from 'node:assert/strict'
import { compile, reviewChanges, revision } from '../sdk/index.js'
import { readPT, portugalReport, evidenceEdit, screenPortugal } from '../sdk/portugal.js'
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
  assert.deepEqual(screen(s).summary, { pass: 5, fail: 0, missing: 1, review: 2 })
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
  assert.deepEqual(cli.summary, { pass: 3, fail: 2, missing: 1, review: 2 })
})
import { portugalHTML } from '../sdk/portugal.js'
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
