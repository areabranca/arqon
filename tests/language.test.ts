import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  compile,
  checkSource,
  pinLanguage,
  versions,
  changeRequestSchema,
  parseChangeRequest,
  isChangeRequest,
  reviewChanges,
  revision,
} from '../sdk/index.js'
const read = (path: string) => readFileSync(path, 'utf8')
const source = read('examples/components.arq')
test('edition marker is optional, idempotent and preserves CRLF and model identity', async () => {
  const original = source.replaceAll('\n', '\r\n')
  const next = await pinLanguage(original)
  assert.equal(next, '// @arqon 1\r\n' + original)
  assert.equal(await pinLanguage(next), next)
  assert.deepEqual(compile(original), compile(next))
  assert.equal((await checkSource(next)).declared, true)
  assert.equal((await checkSource(source)).declared, false)
  assert.equal((await checkSource(source + '// @arqon-tools 2')).declared, false)
  await assert.rejects(pinLanguage(read('examples/field.arq')), /review basis/)
})
test('newer editions and duplicate declarations fail with precise lines', async () => {
  for (const [tag, code] of [
    ['// @arqon 2', 'L001'],
    ['// @arqon 1 extra', 'L001'],
    ['// @arqon 1\n// @arqon 1', 'L002'],
  ] as const) {
    const r = await checkSource(tag + '\n' + source)
    assert.equal(r.valid, false)
    assert.equal(r.diagnostics[0]!.code, code)
    assert.equal(r.diagnostics[0]!.line, code === 'L002' ? 2 : 1)
  }
})
test('strict inspection catches malformed extension records and missing dependencies', async () => {
  const bad = source + '\n// @parcel {}\n// @pt {}'
  assert.ok(compile(bad).success)
  const report = await checkSource(bad)
  assert.equal(report.valid, false)
  assert.deepEqual(
    report.diagnostics.map((d) => d.code),
    ['L010', 'L010'],
  )
  const detached =
    source +
    '\n' +
    read('examples/survey.arq')
      .split('\n')
      .find((x) => x.startsWith('// @survey '))
  assert.equal((await checkSource(detached)).diagnostics[0]!.code, 'L011')
  await assert.rejects(pinLanguage(bad))
})
test('256 KiB is counted in UTF-8 bytes and pinning checks the new size', async () => {
  const start = source + '\n// ç'
  const full = start + ' '.repeat(262144 - Buffer.byteLength(start))
  assert.ok((await checkSource(full)).valid)
  await assert.rejects(pinLanguage(full), /256 KiB/)
  assert.equal((await checkSource(full + ' ')).diagnostics[0]!.code, 'L003')
  assert.throws(() => compile(full + ' '), RangeError)
})
test('proposal parser and MCP reuse the checked-in change schema', async () => {
  const request = {
    revision: await revision(source),
    operations: [{ kind: 'room', target: 'Ground.East', changes: { width: 6 } }],
  }
  assert.deepEqual(changeRequestSchema(), JSON.parse(read('schema/changes.schema.json')))
  assert.ok(isChangeRequest(request))
  const copy = parseChangeRequest(request)
  request.operations[0]!.changes.width = 9
  assert.equal((copy.operations[0]!.changes as { width: number }).width, 6)
  assert.ok((await reviewChanges(source, copy)).success)
  for (const op of [
    { target: 'bad' },
    { kind: 'other' },
    { changes: { width: Infinity } },
    { changes: { width: 1.2345 } },
    { changes: {} },
    { changes: { value: 1 } },
    { extra: 1 },
  ]) {
    const bad = { ...request, operations: [{ ...request.operations[0], ...op }] }
    assert.ok(!isChangeRequest(bad))
    assert.throws(() => parseChangeRequest(bad))
  }
  const input =
    [
      { method: 'tools/list' },
      { method: 'tools/call', params: { name: 'read_project' } },
      { method: 'tools/call', params: { name: 'read_project', arguments: [] } },
    ]
      .map((v, id) => JSON.stringify({ ...v, jsonrpc: '2.0', id }))
      .join('\n') + '\n'
  const res = spawnSync(process.execPath, ['dist/sdk/mcp.js', 'examples/components.arq'], {
    input,
    encoding: 'utf8',
  })
  const [list, project, invalid] = res.stdout
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l).result)
  assert.deepEqual(list.tools[1].inputSchema, changeRequestSchema())
  assert.deepEqual(JSON.parse(project.content[0].text).contracts, versions)
  assert.equal(invalid.isError, true)
})
test('CLI makes an exclusive copy, never overwrites, distinguishes invalid input', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arqon-edition-'))
  try {
    const out = join(dir, 'copy.arq')
    const cli = (...args: string[]) =>
      spawnSync(process.execPath, ['dist/sdk/language-cli.js', ...args], { encoding: 'utf8' })
    assert.equal(cli('examples/components.arq', '--pin', out).status, 0)
    assert.equal(read(out), '// @arqon 1\n' + source)
    writeFileSync(out, '// @arqon 99\n' + source)
    assert.equal(cli('examples/components.arq', '--pin', out).status, 1)
    const invalid = cli(out)
    assert.equal(invalid.status, 2)
    assert.equal(JSON.parse(invalid.stdout).diagnostics[0].code, 'L001')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
