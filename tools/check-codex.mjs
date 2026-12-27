import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const cwd = resolve(process.argv[2] || 'dist/codex-marketplace/plugins/arqon')
const read = (file) => readFileSync(resolve(cwd, file), 'utf8')
const source = read('components.arq')
const revision = createHash('sha256').update(source).digest('hex')
const server = JSON.parse(read('mcp.json')).mcpServers.arqon
assert.equal(server.command, 'node')
assert.deepEqual(server.args, ['./arqon-mcp.mjs', '--plugin'])
const skills = readdirSync(resolve(cwd, 'skills'))
assert.equal(skills.length, 9)
for (const name of skills)
  assert.ok(
    read('skills/' + name + '/SKILL.md').startsWith('---\nname: ' + name + '\ndescription: '),
  )
const operations = [{ kind: 'room', target: 'Ground.East', changes: { width: 6 } }]
const call = (name, args) => ({ method: 'tools/call', params: { name, arguments: args } })
const messages = [
  { method: 'initialize' },
  { method: 'tools/list' },
  call('read_project', { source }),
  call('propose_changes', { source, revision, operations }),
  call('propose_changes', { source: source + ' ', revision, operations }),
  call('read_project', { path: 'components.arq' }),
  call('read_project', { source: 'é'.repeat(131073) }),
  call('read_project', { source: 'invalid' }),
  call('read_project', { source, path: 'any' }),
  call('write_project', { source }),
]
const input =
  messages.map((m, id) => JSON.stringify({ jsonrpc: '2.0', id, ...m })).join('\n') + '\n'
const results = execFileSync(process.execPath, server.args, { input, cwd, encoding: 'utf8' })
  .trim()
  .split('\n')
  .map((line, id) => {
    const msg = JSON.parse(line)
    assert.equal(msg.id, id)
    return msg.result
  })
assert.equal(results.length, messages.length)
assert.equal(results[0].serverInfo.version, JSON.parse(read('plugin.json')).version)
assert.deepEqual(
  results[1].tools.map((t) => t.name),
  ['read_project', 'propose_changes'],
)
for (const t of results[1].tools) assert.ok(t.inputSchema.required.includes('source'))
assert.equal(JSON.parse(results[2].content[0].text).revision, revision)
const proposal = JSON.parse(results[3].content[0].text)
assert.deepEqual(proposal.request, { revision, operations })
assert.equal(proposal.quantities[0].delta, 3.5)
for (const r of results.slice(4)) assert.equal(r.isError, true)
assert.equal(read('components.arq'), source)
console.log('Codex plugin passed nine skill checks, read, proposal and negative cases')
