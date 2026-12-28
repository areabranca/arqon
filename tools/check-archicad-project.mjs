import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
const kit = resolve(process.argv[2] ?? 'dist/archicad')
const dir = mkdtempSync(join(tmpdir(), 'Arqon projeto '))
const path = (f) => join(dir, f),
  asset = (f) => join(kit, f)
const read = (f) => JSON.parse(readFileSync(f))
const save = (f, x) => writeFileSync(f, JSON.stringify(x))
const seed = path('Teste.pln'),
  profile = path('office.json'),
  out = path('copy'),
  input = path('export.json')
const data = read(asset('legup-demo.json')),
  p = read(asset('areabranca.example.json'))
const bytes = 'simulation only'
const hash = (x) => createHash('sha256').update(x).digest('hex')
const args = [input, 'DEMO', 'r2', profile, seed]
const cli = async (action, ...extra) =>
  JSON.parse(
    (await promisify(execFile)(process.execPath, [asset('project.mjs'), action, ...args, ...extra]))
      .stdout,
  )
let state
const server = createServer(async (req, res) => {
  let body = ''
  for await (const c of req) body += c
  const request = JSON.parse(body)
  if (request.command === 'API.GetProductInfo')
    return res.end(JSON.stringify({ succeeded: true, result: { version: 30, buildNumber: 3000 } }))
  assert.equal(request.parameters.addOnCommandId.commandName, 'ProjectCheck')
  const requirements = JSON.parse(request.parameters.addOnCommandParameters.requirements)
  assert.deepEqual(requirements.kinds.sort(), ['door', 'window'])
  assert.deepEqual(requirements.surfaces, state.requested)
  res.end(
    JSON.stringify({
      succeeded: true,
      result: { addOnCommandResponse: { snapshot: JSON.stringify(state) } },
    }),
  )
})
try {
  writeFileSync(seed, bytes)
  p.library = { door: 'D', window: 'W' }
  save(input, data)
  save(profile, p)
  await assert.rejects(cli('preview'), /Unapproved/)
  p.seedSha256 = hash(bytes)
  save(profile, p)
  const preview = await cli('preview')
  assert.equal(preview.wallCount, 5)
  assert.equal(preview.deferred, 4)
  args[2] = 'r1'
  await assert.rejects(cli('create', out, preview.token), /Stale/)
  assert(!existsSync(out))
  args[2] = 'r2'
  save(input, { ...data, revisions: [...data.revisions, data.revisions[0]] })
  await assert.rejects(cli('preview'), /duplicate/)
  save(input, { ...data, project: 'other' })
  await assert.rejects(cli('preview'), /Unexpected/)
  save(input, data)
  const raw = path('raw.json'),
    mapping = asset('legup-map.json'),
    converted = path('converted.json')
  const example = read(asset('legup-export.example.json'))
  const run = promisify(execFile)
  const convert = (map = mapping) =>
    run(process.execPath, [asset('legup.mjs'), raw, 'DEMO', map, converted])
  save(raw, { ...example, project: { ...example.project, code: 'WRONG' } })
  await assert.rejects(convert(), /Wrong project/)
  const bad = structuredClone(example)
  bad.versions[0].document.arq += ' '
  save(raw, bad)
  await assert.rejects(convert(), /Checksum mismatch/)
  bad.versions[0].document.arq = 'invalid'
  bad.versions[0].document.sha256 = hash('invalid')
  save(raw, bad)
  await assert.rejects(convert(), /Compilation failed/)
  save(raw, { ...example, versions: [...example.versions, example.versions[0]] })
  await assert.rejects(convert(), /Duplicate/)
  save(raw, { ...example, project: { ...example.project, currentRevision: 'r99' } })
  await assert.rejects(convert(), /Missing latest/)
  assert(!existsSync(converted))
  save(raw, { ...example, privateNotes: 'exclude' })
  await convert()
  await assert.rejects(convert(), /EEXIST/)
  assert.deepEqual(read(converted), { ...data, revisions: [...data.revisions].reverse() })
  args[0] = converted
  await cli('create', out, preview.token)
  await assert.rejects(cli('create', out, preview.token), /EEXIST/)
  const target = join(out, preview.file)
  assert.equal(readFileSync(target, 'utf8'), bytes)
  assert.equal(readFileSync(join(out, 'source.arq'), 'utf8'), data.revisions[1].source)
  state = {
    release: preview.release,
    archicad: 30,
    path: target,
    floorIndex: 0,
    elevation: 0,
    height: 3000,
    wallCount: 0,
    library: { door: { uid: 'D' }, window: { uid: 'W' } },
    surfaces: preview.surfaces,
    requested: preview.surfaces,
  }
  for (let i = 19723; i <= 19743; i++) {
    try {
      server.listen(i, '127.0.0.1')
      await once(server, 'listening')
      break
    } catch (e) {
      if (e.code !== 'EADDRINUSE') throw e
    }
  }
  const port = String(server.address().port)
  for (const [key, value] of Object.entries({
    path: seed,
    floorIndex: 2,
    wallCount: 1,
    library: {},
    surfaces: [],
    height: 3100,
    release: 'old',
  })) {
    const original = state[key]
    state[key] = value
    await assert.rejects(cli('walls', out, port))
    assert(!existsSync(join(out, 'walls.json')))
    state[key] = original
  }
  const child = (await import('node:child_process')).spawn(process.execPath, [
    asset('mcp.mjs'),
    port,
    '--project',
    ...args,
    out,
  ])
  const messages = (await import('node:readline')).createInterface({ input: child.stdout })
  try {
    for (const name of ['archicad_project_preview', 'archicad_project_check']) {
      const reply = once(messages, 'line')
      child.stdin.write(
        JSON.stringify({
          id: 1,
          jsonrpc: '2.0',
          method: 'tools/call',
          params: { name, arguments: {} },
        }) + '\n',
      )
      const result = JSON.parse((await reply)[0]).result
      assert(!result.isError)
      const info = JSON.parse(result.content[0].text)
      assert.equal(info.token, preview.token)
      assert.equal(info.readyForWallReview, name.endsWith('check') ? true : undefined)
    }
  } finally {
    child.kill()
  }
  assert(!existsSync(join(out, 'walls.json')))
  await cli('walls', out, port)
  assert.equal(read(join(out, 'walls.json')).walls.length, 5)
  await assert.rejects(cli('walls', out, port), /EEXIST/)
  const desktop = async (phase) =>
    JSON.parse(
      (await run(process.execPath, [asset('desktop.mjs'), phase, ...args, out, port])).stdout,
    )
  const receipt = read(join(out, 'walls.json'))
  const count = receipt.materials.length + receipt.assemblies.length
  const present = Array(count).fill(true)
  state.evidence = { walls: [], present: [false, ...present.slice(1)] }
  const before = await desktop('before')
  assert.equal(before.wallCount, 0)
  await assert.rejects(desktop('before'), /EEXIST/)
  receipt.format = 'arqon.archicad.receipt.v1'
  for (const w of receipt.walls) w.guid = randomUUID()
  const receiptFile = join(out, 'walls-created.json')
  save(receiptFile, receipt)
  await assert.rejects(desktop('undone'), /ENOENT/)
  state.wallCount = receipt.walls.length
  const guids = receipt.walls.map((w) => w.guid).reverse()
  state.evidence = { walls: [randomUUID(), ...guids.slice(1)], present }
  await assert.rejects(desktop('imported'), /Native GUIDs/)
  state.evidence.walls = guids
  state.evidence.present = [false, ...present.slice(1)]
  await assert.rejects(desktop('imported'), /Missing imported/)
  state.evidence.present = present
  await assert.rejects(desktop('imported'), /Missing native geometry/)
  const geometry = {
    rows: receipt.walls
      .map(({ guid, from, to, base, height, thickness, assembly }) => ({
        guid,
        from,
        to,
        base,
        height,
        thickness,
        floor: 0,
        standard: true,
        assembly: receipt.materials.length + receipt.assemblies.findIndex((a) => a.id === assembly),
      }))
      .reverse(),
    stacks: Object.fromEntries(
      receipt.assemblies.map((a, i) => [
        receipt.materials.length + i,
        a.layers.map((l, j) => ({
          material: receipt.materials.findIndex((m) => m.id === l.material),
          mm: l.mm,
          core: j + 1 === a.core,
        })),
      ]),
    ),
  }
  state.evidence.geometry = geometry
  const row = geometry.rows[0]
  const skin = geometry.stacks[row.assembly][0]
  for (const [object, key, value, expected] of [
    [row, 'from', row.to, /\.from/],
    [row, 'thickness', row.thickness + 1, /\.thickness/],
    [row, 'base', 0.1, /\.base/],
    [row, 'floor', 1, /\.storey/],
    [row, 'standard', false, /orientation/],
    [row, 'assembly', -1, /\.assembly/],
    [skin, 'core', !skin.core, /\.core/],
    [skin, 'mm', skin.mm + 1, /layer1.thickness/],
    [skin, 'material', -1, /layer1.material/],
  ]) {
    const original = object[key]
    object[key] = value
    await assert.rejects(desktop('imported'), expected)
    assert(!existsSync(join(out, 'desktop-imported.json')))
    object[key] = original
  }
  const imported = await desktop('imported')
  assert.equal(imported.newAttributes, 1)
  assert.equal(imported.reconciliation.walls, 5)
  assert.equal(imported.reconciliation.layers, 19)
  await assert.rejects(desktop('undone'), /Wrong active/)
  state.wallCount = 0
  state.evidence.walls = []
  const altered = structuredClone(receipt)
  altered.walls[0].guid = randomUUID()
  save(receiptFile, altered)
  await assert.rejects(desktop('undone'), /Inconsistent/)
  save(receiptFile, receipt)
  const undone = await desktop('undone')
  assert.equal(undone.retainedAfterUndo, 1)
  assert.equal(undone.desktopAcceptance, 'pending')
  for (const r of [before, imported, undone])
    for (const value of [dir, ...guids, 'DEMO', 'Cortiça'])
      assert(!JSON.stringify(r).includes(value))
  console.log(
    'Leg-Up adapter and desktop evidence passed with synthetic project and simulated Undo',
  )
  writeFileSync(target, 'changed')
  await assert.rejects(cli('check', out, port), /Workspace changed/)
  assert.equal(readFileSync(seed, 'utf8'), bytes)
  console.log(
    'Leg-Up export, seed isolation, pinned revision, blocked imports, MCP and wall handoff passed (simulation)',
  )
} finally {
  server.close()
  rmSync(dir, { recursive: true, force: true })
}
