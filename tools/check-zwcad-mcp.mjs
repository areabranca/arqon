import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, utimesSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { compile } from '../dist/sdk/index.js'
const kit = resolve(process.argv[2] ?? 'dist/zwcad')
const dir = mkdtempSync(join(tmpdir(), 'zwcad mcp '))
const file = join(dir, 'private selection.aql')
const sample = readFileSync(join(kit, 'demo.aqs'), 'utf8').trim().replaceAll('\r', '')
const payload = (n, body = sample, session = '20261228.123456-100', document = 'Demo01') =>
  ['ARQON-LIVE-1', document, session, n, 'auto', body, 'END ' + session + ' ' + n, '']
    .join('\n')
    .replaceAll('\n', '\r\n')
const write = (text) => writeFileSync(file, text)
function start(...args) {
  const child = spawn(process.execPath, [join(kit, 'mcp.mjs'), ...args], {
    cwd: dir,
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  let id = 0
  async function rpc(method, params = {}) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n')
    const msg = JSON.parse((await lines.next()).value)
    assert.equal(msg.id, id)
    return msg
  }
  async function call(name, args = {}, failure) {
    const { result, error } = await rpc('tools/call', { name: 'zwcad_' + name, arguments: args })
    if (failure === true) return assert.equal(error?.code, -32602)
    assert(!error)
    const text = result.content[0].text
    if (failure) {
      assert(result.isError)
      assert.match(text, failure)
      return
    }
    assert(!result.isError, text)
    return JSON.parse(text)
  }
  return { rpc, call, stop: () => child.kill() }
}
const live = start(file, join(kit, 'settings.json')),
  demo = start('--demo')
const { call, rpc } = live
try {
  assert.equal((await demo.call('status')).mode, 'offline demo')
  const init = await rpc('initialize', { protocolVersion: '2025-06-18' })
  assert.equal(init.result.protocolVersion, '2025-06-18')
  const { tools } = (await rpc('tools/list')).result
  assert.equal(tools.length, 8)
  assert(tools.every((t) => t.annotations.readOnlyHint))
  assert.deepEqual((await rpc('ping')).result, {})
  await call('selection', {}, /unavailable/)
  await call('status', { path: 'other.aql' }, true)
  await call('apply', {}, true)
  write(payload(1, sample, 'other', 'Wrong'))
  await call('selection', {}, /Wrong document/)
  write(payload(1))
  const { revision, entities } = await call('selection')
  assert.equal(entities.length, 2)
  const current = await call('sync_revision', { revision })
  assert.equal(current.coverage, 'selection')
  assert.equal(current.snapshot.elements[0].externalId, 'Demo01:AF')
  await call('sync_revision', { revision: 'a'.repeat(64) }, /Stale/)
  const inferred = await call('infer', { revision })
  assert.deepEqual(inferred.handles, ['AF', 'B0'])
  const accepted = inferred.candidates.map((c) => c.id)
  assert.deepEqual(accepted, ['Wall0', 'Wall1'])
  const args = { revision, accepted, ...inferred.heights }
  const draft = await call('bim_preview', args)
  assert.equal(draft.applied, false)
  assert(compile(draft.source).success)
  await call('bim_preview', { ...args, accepted: ['Wall9'] }, /candidate IDs/)
  await call('bim_preview', { ...args, wall: -1 }, true)
  await call('infer', { revision: 'a'.repeat(64) }, /Stale/)
  assert(Math.abs(entities[0].lengthM - 12.4) < 1e-10)
  assert.equal((await call('inspect', { revision, handle: 'af' })).entity.points[1][0], 6)
  await call('inspect', { revision, handle: 'BAD' }, /outside/)
  await call('preview', { revision, overrides: [{ handle: 'AF', role: 'Execute' }] }, true)
  await call(
    'preview',
    {
      revision,
      overrides: [
        { handle: 'AF', role: 'Ignore' },
        { handle: 'af', role: 'Room' },
      ],
    },
    /Duplicate/,
  )
  const candidate = await call('preview', { revision })
  assert.equal(candidate.applied, false)
  assert.match(candidate.source, /Demo01:AF/)
  assert(compile(candidate.source).success)
  assert.equal(readFileSync(file, 'utf8'), payload(1))
  write(payload(2))
  assert.equal((await call('selection')).revision, revision)
  const edited = sample.replaceAll('6000', '6500').replace('Wall', 'Review').replace('B0', 'B1')
  write(payload(3, edited))
  await call('preview', { revision }, /Stale/)
  const change = await call('changes', { since: revision })
  assert.deepEqual(change.changed, ['AF'])
  assert.deepEqual(change.added, ['B1'])
  assert.deepEqual(change.noLongerSelected, ['B0'])
  await call('preview', { revision: change.revision }, /Explicitly classify/)
  const proposed = await call('preview', {
    revision: change.revision,
    overrides: [
      { handle: 'AF', role: 'Wall' },
      { handle: 'B1', role: 'Ignore' },
    ],
  })
  assert.match(proposed.source, /6500 mm/)
  assert.deepEqual(proposed.ignored, ['B1'])
  assert.equal(readFileSync(file, 'utf8'), payload(3, edited))
  write(payload(1))
  await call('selection', {}, /Replayed/)
  write(payload(2))
  await call('status', {}, /inconsistent/)
  write(payload(3).slice(0, -10))
  await call('selection', {}, /Incomplete/)
  write(payload(3, sample, 'new'))
  await call('selection', {}, /New session/)
  write(payload(3))
  utimesSync(file, new Date(0), new Date(0))
  await call('status', {}, /expired/)
  const arcs =
    'ARQON-SELECTION-1\n6\n3\nA\nL\nReview\nARC\n0\n0\n2\n270\n0\nB\nL\nIgnore\nCIRCLE\n0\n0\n2\nC\nL\nIgnore\nLINE\n1\n2\n4\n6'
  write(payload(4, arcs))
  const next = await call('selection')
  assert.deepEqual(
    next.entities.map((e) => e.lengthM),
    [Math.PI, 4 * Math.PI, 5],
  )
  await call('changes', { since: '0'.repeat(64) }, /Unknown baseline/)
  write(
    payload(
      5,
      'ARQON-SELECTION-1\n4\n65\n' +
        Array.from({ length: 65 }, (_, n) => n.toString(16) + '\nL\nReview\nLINE\n0\n0\n1\n1').join(
          '\n',
        ),
    ),
  )
  await call('selection', {}, /limits/)
  write('ARQON-CLOSED-1\n')
  await call('selection', {}, /stopped/)
  assert.deepEqual(readdirSync(dir), ['private selection.aql'])
  console.log(
    'ZWCAD stdio simulator passed discovery, preview, measurements, changes, expiry, partial files and session isolation',
  )
} finally {
  live.stop()
  demo.stop()
  rmSync(dir, { recursive: true, force: true })
}
