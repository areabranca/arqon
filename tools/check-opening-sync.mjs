import { createServer } from 'node:http'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
const dir = mkdtempSync(join(tmpdir(), 'arqon sync '))
const kit = resolve(process.argv[2] ?? 'dist/archicad')
const path = (f) => join(dir, f),
  asset = (f) => join(kit, f)
const read = (f) => readFileSync(f, 'utf8'),
  json = (f) => JSON.parse(read(f)),
  save = (f, v) => writeFileSync(f, JSON.stringify(v))
const src = path('current.arq'),
  record = path('creation.json'),
  library = path('defaults.json'),
  hosts = path('walls.json')
const original = read(asset('openings.arq'))
writeFileSync(src, original)
const cli = (name, ...args) =>
  execFileSync(process.execPath, [asset(name), ...args], { stdio: 'pipe' })
cli('assemblies.mjs', src, hosts, 'Ground', asset('mapping.json'), '--defer-openings')
const walls = json(hosts)
walls.format = 'arqon.archicad.receipt.v1'
for (const w of walls.walls) w.guid = randomUUID()
save(hosts, walls)
save(library, {
  format: 'arqon.archicad.defaults.v1',
  project: 'Pilot',
  door: { uid: 'D', name: 'Door', reflected: false },
  window: { uid: 'W', name: 'Window', reflected: false },
})
cli('openings.mjs', src, hosts, asset('mapping.json'), library, record)
const receipt = json(record)
receipt.format = 'arqon.archicad.opening-receipt.v1'
for (const o of receipt.openings) {
  o.binding = { document: 'a'.repeat(64), floorIndex: 0, oSide: false, refSide: false }
  o.guid = randomUUID()
  o.hostGuid = walls.walls.find((w) => w.id === o.host).guid
}
save(record, receipt)
function snapshot(id) {
  const o = receipt.openings.find((e) => e.id === id)
  const { from, to, base, height, thickness } = walls.walls.find((w) => w.id === o.host)
  return {
    document: 'a'.repeat(64),
    release: json(asset('config.json')).arqonVersion,
    project: 'Pilot',
    composite: walls.assemblies.find(
      (a) => a.id === walls.walls.find((w) => w.id === o.host).assembly,
    ).name,
    floorIndex: 0,
    elevation: 0,
    storeyHeight: 3000,
    guid: o.guid.toUpperCase(),
    hostGuid: o.hostGuid,
    wall: { from, to, base, height, thickness },
    kind: o.kind,
    uid: receipt.library[o.kind].uid,
    reflected: o.swing === 'right',
    oSide: false,
    refSide: false,
    stamp: '1',
    hostStamp: '2',
    neighbors: {},
    values: { offset: o.offset, width: o.width, height: o.height, sill: o.sill },
  }
}
let native = snapshot('View'),
  race = 0,
  disconnected = false,
  buildNumber = 3000
const server = createServer(async (req, res) => {
  let body = ''
  for await (const chunk of req) body += chunk
  const data = JSON.parse(body)
  if (data.command === 'API.GetProductInfo') {
    res.end(
      JSON.stringify({
        succeeded: true,
        result: { version: 30, buildNumber, languageCode: 'INT' },
      }),
    )
    return
  }
  if (disconnected) {
    req.socket.destroy()
    return
  }
  assert.equal(data.command, 'API.ExecuteAddOnCommand')
  assert.deepEqual(data.parameters, {
    addOnCommandId: { commandNamespace: 'Arqon', commandName: 'SelectedOpening' },
    addOnCommandParameters: {},
  })
  if (race && !--race) native.stamp = '99'
  res.end(
    JSON.stringify({
      succeeded: true,
      result: { addOnCommandResponse: { snapshot: JSON.stringify(native) } },
    }),
  )
})
const port = '19739'
server.listen(+port, '127.0.0.1')
await once(server, 'listening')
const child = spawn(process.execPath, [asset('mcp.mjs'), port, '--sync', src, record], {
  stdio: ['pipe', 'pipe', 'inherit'],
})
const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
let seq = 0
async function call(action, args = {}, failure = false) {
  const id = ++seq
  child.stdin.write(
    JSON.stringify({
      jsonrpc: '2.0',
      method: 'tools/call',
      id,
      params: { name: 'archicad_sync_' + action, arguments: args },
    }) + '\n',
  )
  const m = JSON.parse((await lines.next()).value)
  assert.equal(m.id, id)
  assert.equal(Boolean(m.result?.isError || m.error), failure, JSON.stringify(m))
  if (!failure) return JSON.parse(m.result.content[0].text)
}
const run = (...args) =>
  promisify(execFile)(process.execPath, [asset('sync.mjs'), port, src, record, ...args])
try {
  assert.equal((await call('preview')).status, 'unchanged')
  const modified = original.replace('width 2 m height', 'width 2.4 m height')
  writeFileSync(src, modified)
  const preview = await call('preview')
  assert.equal(preview.status, 'source-only')
  const { revision } = preview
  const { proposal } = await call('to_archicad', { revision })
  assert.equal(proposal.after.width, 2400)
  assert.equal(proposal.before.values.width, 2000)
  assert.equal(proposal.before.guid, native.guid)
  await call('checkpoint', { revision }, true)
  await run('to_archicad', revision, path('update.json'))
  assert.deepEqual(json(path('update.json')), proposal)
  await assert.rejects(run('to_archicad', revision, path('update.json')), /EEXIST/)
  if (process.env.ARQON_SYNC_TEST)
    writeFileSync(process.env.ARQON_SYNC_TEST, JSON.stringify(proposal), { flag: 'wx' })
  native.values.width = 2400
  await call('to_archicad', { revision }, true)
  const accepted = await call('preview')
  assert.equal(accepted.status, 'converged')
  await run('checkpoint', accepted.revision, path('next.json'))
  const next = json(path('next.json'))
  assert.equal(next.openings.find((o) => o.id === 'View').width, 2400)
  assert.deepEqual(
    next.openings.map((o) => o.guid),
    receipt.openings.map((o) => o.guid),
  )
  save(record, next)
  assert.equal((await call('preview')).status, 'unchanged')
  native.values.width = 2000
  const undo = await call('preview')
  assert.equal(undo.status, 'native-only')
  const reverse = await call('to_source', { revision: undo.revision })
  assert.deepEqual(reverse.request.operations[0].changes, { width: 2 })
  await run('to_source', undo.revision, path('candidate.arq'))
  assert.equal(read(path('candidate.arq')), original)
  assert.equal(read(src), modified)
  save(record, receipt)
  native.values.width = 2300
  const conflict = await call('preview')
  assert.deepEqual(conflict.conflicts, ['width'])
  await call('to_archicad', { revision: conflict.revision }, true)
  assert.equal(
    (await call('to_archicad', { revision: conflict.revision, prefer: 'source' })).proposal.after
      .width,
    2400,
  )
  assert.equal(
    (await call('to_source', { revision: conflict.revision, prefer: 'native' })).request
      .operations[0].changes.width,
    2.3,
  )
  native.values.width = 2000
  native.values.sill = 700
  const merged = await call('preview')
  assert.equal(merged.status, 'merge')
  assert.equal(merged.merged.sill, 700)
  assert.equal(merged.merged.width, 2400)
  assert.deepEqual(
    (await call('to_source', { revision: merged.revision })).request.operations[0].changes,
    { sill: 0.7 },
  )
  native.neighbors.peer = { width: 800, height: 1500, offset: 3200, sill: 700 }
  const blocked = await call('preview')
  await call('to_archicad', { revision: blocked.revision }, true)
  delete native.neighbors.peer
  race = 2
  await call('to_archicad', { revision: merged.revision }, true)
  for (const field of ['hostGuid', 'guid', 'project', 'uid', 'release', 'composite']) {
    native = snapshot('View')
    native[field] = randomUUID()
    await call('preview', {}, true)
  }
  native = snapshot('View')
  native.wall.from = [1, 1]
  await call('preview', {}, true)
  native = snapshot('Entry')
  native.values.height = 2100
  const door = await call('preview')
  assert.equal(door.target, 'Ground.Entry')
  assert.equal(
    (await call('to_source', { revision: door.revision })).request.operations[0].changes.height,
    2.1,
  )
  assert.deepEqual(json(record), receipt)
  // Legacy creation receipts have no path or orientation. Require explicit local binding.
  writeFileSync(src, original)
  const legacy = structuredClone(receipt)
  for (const row of legacy.openings) delete row.binding
  save(record, legacy)
  native = snapshot('View')
  const unbound = await call('preview')
  assert.equal(unbound.status, 'unbound')
  await call('to_archicad', { revision: unbound.revision }, true)
  await run('bind', unbound.revision, path('bound.json'))
  assert.deepEqual(
    json(path('bound.json')).openings.find((r) => r.id === 'View').binding,
    receipt.openings.find((r) => r.id === 'View').binding,
  )
  save(record, receipt)
  for (const patch of [
    { document: 'b'.repeat(64) },
    { floorIndex: 1 },
    { refSide: true },
    { oSide: true },
    { stamp: '' },
    { neighbors: [] },
    { document: undefined },
  ]) {
    native = { ...snapshot('View'), ...patch }
    await call('preview', {}, true)
  }
  native = snapshot('View')
  for (const key of ['id', 'guid', 'externalId']) {
    const bad = structuredClone(receipt)
    bad.openings[1][key] = bad.openings[0][key]
    save(record, bad)
    await call('preview', {}, true)
  }
  save(record, receipt)
  const initial = path('initial.json')
  save(initial, receipt)
  const series = [initial]
  let cycle = 0
  for (const id of ['View', 'Entry']) {
    native = snapshot(id)
    for (let i = 1; i <= 10; i++) {
      cycle++
      const before = await call('preview')
      assert.equal(before.status, 'unchanged')
      const width = native.values.width + 10
      if (i % 2) {
        const edited = read(src).replace(
          new RegExp('(' + id + ' \\{[^}]*?width )[^ ]+ (mm|m) '),
          (_, start) => start + width + ' mm ',
        )
        assert.notEqual(edited, read(src))
        writeFileSync(src, edited)
        const preview = await call('preview')
        assert.equal(preview.status, 'source-only')
        const proposed = await call('to_archicad', { revision: preview.revision })
        assert.deepEqual(proposed.proposal.after, { ...native.values, width })
        native.values = proposed.proposal.after
        if (cycle === 1) {
          disconnected = true
          await call('preview', {}, true)
          disconnected = false
        }
        // Model committed but no acknowledgement. Never replay the old operation.
        await call('to_archicad', { revision: preview.revision }, true)
      } else {
        native.values.width = width
        const preview = await call('preview')
        assert.equal(preview.status, 'native-only')
        const output = path('cycle' + cycle + '.arq')
        await run('to_source', preview.revision, output)
        writeFileSync(src, read(output))
        await call('to_source', { revision: preview.revision }, true)
      }
      native.stamp = String(cycle + 10)
      const agreed = await call('preview')
      assert.equal(agreed.status, 'converged')
      assert.equal(agreed.source.width, width)
      const next = path('step' + cycle + '.json'),
        proof = path('proof' + cycle + '.json')
      await run('checkpoint', agreed.revision, next)
      save(record, json(next))
      assert.deepEqual(
        json(record).openings.map((r) => [r.guid, r.hostGuid]),
        receipt.openings.map((r) => [r.guid, r.hostGuid]),
      )
      // Reconstruct selection from persisted dimensions with refreshed modification stamps.
      native = {
        ...snapshot(id),
        values: structuredClone(agreed.source),
        stamp: String(cycle + 100),
        hostStamp: String(cycle + 200),
      }
      const replay = await call('preview')
      assert.equal(replay.status, 'unchanged')
      assert.equal(replay.readyForReadback, true)
      assert.equal(replay.sequence, cycle)
      const args = { revision: replay.revision }
      for (const action of ['checkpoint', 'to_archicad', 'to_source'])
        await call(action, args, true)
      await run('verify', args.revision, proof)
      assert.equal((await call('verify', args)).receiptHash, json(proof).receiptHash)
      series.push(next, proof)
      if (cycle === 1) {
        buildNumber++
        await call('verify', args, true)
        buildNumber--
        const saved = read(src)
        writeFileSync(src, saved + '\n// newer source\n')
        const newer = await call('preview')
        await call('verify', { revision: newer.revision }, true)
        writeFileSync(src, saved)
        const broken = json(next)
        broken.openings[1].height++
        save(record, broken)
        await call('preview', {}, true)
        save(record, json(next))
        native.values.width -= 10
        assert.equal((await call('preview')).status, 'native-only')
        await call('verify', args, true)
        native.values.width += 10
      }
    }
  }
  const audit = (args) => JSON.parse(cli('roundtrip.mjs', ...args))
  assert.equal(audit(series.slice(0, 3)).sampleComplete, false)
  const report = audit(series)
  assert.deepEqual(audit([dir]), report)
  save(path('proof22.json'), {})
  assert.throws(() => audit([dir]))
  assert.equal(report.sampleComplete, true)
  assert.equal(report.desktopValidation, 'pending')
  assert.equal(report.events.length, 20)
  assert.throws(() => audit(series.slice(0, 3).concat(series.slice(1, 3))))
  assert.throws(() => audit([initial, series[1], series[4]]))
  if (process.env.ARQON_ROUNDTRIP_TEST)
    writeFileSync(
      process.env.ARQON_ROUNDTRIP_TEST,
      JSON.stringify({ ...report, environment: 'simulation', nativePLN: false }, null, 2),
      { flag: 'wx' },
    )
  console.log(
    '20 simulated opening round trips passed, 10 each for window and door, including replay, interruption and evidence checks',
  )
  console.log(
    'Opening sync simulator passed native, reverse, conflict, merge, stale, Undo and checkpoint cases',
  )
} finally {
  child.stdin.end()
  child.kill()
  server.close()
  rmSync(dir, { recursive: true, force: true })
}
