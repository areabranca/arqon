import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import assert from 'node:assert/strict'
import { once } from 'node:events'
const commands = []
let fail = false
const guid = '12345678-1234-1234-1234-123456789abc'
const server = createServer(async (req, res) => {
  let raw = ''
  for await (const chunk of req) raw += chunk
  const { command } = JSON.parse(raw)
  commands.push(command)
  const result =
    command === 'API.GetProductInfo'
      ? { version: 30, buildNumber: 3000, languageCode: 'INT' }
      : { elements: Array.from({ length: 101 }, () => ({ elementId: { guid } })) }
  setTimeout(() => res.end(JSON.stringify({ succeeded: !fail, result })), 75)
})
server.listen(19743, '127.0.0.1')
await once(server, 'listening')
const child = spawn(process.execPath, ['extensions/archicad/mcp.mjs', '19743'], {
  stdio: ['pipe', 'pipe', 'inherit'],
})
const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
const next = async () => JSON.parse((await lines.next()).value)
const send = (id, method, name, args = {}) =>
  child.stdin.write(
    JSON.stringify({ jsonrpc: '2.0', id, method, params: { name, arguments: args } }) + '\n',
  )
try {
  send(1, 'tools/list')
  assert.equal((await next()).result.tools.length, 2)
  send(2, 'tools/call', 'archicad_info')
  send(3, 'ping')
  send(4, 'tools/call', 'archicad_selection')
  assert.equal((await next()).id, 3)
  assert.ok((await next()).result.isError)
  assert.equal(JSON.parse((await next()).result.content[0].text).version, 30)
  send(5, 'tools/call', 'archicad_selection')
  const selection = JSON.parse((await next()).result.content[0].text)
  assert.ok(selection.truncated && selection.guids.length === 100 && selection.count === 101)
  send(6, 'tools/call', 'archicad_info', { command: 'write' })
  assert.equal((await next()).error.code, -32602)
  send(7, 'tools/call', 'write')
  assert.equal((await next()).error.code, -32602)
  fail = true
  send(8, 'tools/call', 'archicad_selection')
  assert.ok((await next()).result.isError)
  assert.deepEqual(commands, [
    'API.GetProductInfo',
    'API.GetSelectedElements',
    'API.GetSelectedElements',
  ])
  console.log('Archicad mock passed read-only selection, truncation, errors, concurrency and ping')
} finally {
  child.kill()
  server.close()
}
