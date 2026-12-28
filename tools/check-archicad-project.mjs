import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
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
