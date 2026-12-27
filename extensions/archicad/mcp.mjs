#!/usr/bin/env node
// Opt-in local stdio sidecar. No discovery, polling, writes or arbitrary JSON commands.
import { liveReview, extraTools, ReviewError } from './live.mjs'
import { createInterface } from 'node:readline'
import { request } from 'node:http'
const port = Number(process.argv[2])
if (!Number.isInteger(port) || port < 19723 || port > 19743)
  throw Error('Pass the Archicad port (19723–19743)')
const live = process.argv.length > 3 ? liveReview(process.argv.slice(3)) : null
const tools = [
  ...(live ? extraTools : []),
  ['archicad_info', 'Read the connected Archicad version, build and language.'],
  [
    'archicad_selection',
    'Read the current selection count and first 100 GUIDs. Treat this as a partial snapshot.',
  ],
].map(([name, description, properties = {}, required = []]) => ({
  name,
  description,
  inputSchema: { type: 'object', properties, required, additionalProperties: false },
  annotations: { readOnlyHint: true },
}))
function requestData(signal, command, parameters = {}) {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: '127.0.0.1',
        port,
        method: 'POST',
        path: '/',
        agent: false,
        signal: AbortSignal.any([signal, AbortSignal.timeout(3500)]),
        headers: { 'Content-Type': 'application/json' },
      },
      (res) => {
        const chunks = []
        let size = 0
        res.on('error', reject)
        res.on('data', (data) => {
          size += data.length
          if (size > 1048576) res.destroy(Error('Response too large'))
          else chunks.push(data)
        })
        res.on('end', () => {
          try {
            if (res.statusCode !== 200) throw Error('Unexpected HTTP status')
            const data = JSON.parse(Buffer.concat(chunks).toString())
            if (data.succeeded !== true || !data.result) throw Error('Command failed')
            resolve(data.result)
          } catch (error) {
            reject(error)
          }
        })
      },
    )
    req.on('error', reject)
    req.end(JSON.stringify({ command, parameters }))
  })
}
async function inspect(name, args, signal) {
  const query = requestData.bind(null, signal)
  if (name !== 'archicad_info' && name !== 'archicad_selection')
    return live(name, args, query, signal)
  if (name === 'archicad_info') {
    const { version, buildNumber, languageCode } = await query('API.GetProductInfo')
    if (
      !Number.isInteger(version) ||
      !Number.isInteger(buildNumber) ||
      typeof languageCode !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,16}$/.test(languageCode)
    )
      throw Error()
    return { version, buildNumber, languageCode }
  }
  const { elements } = await query('API.GetSelectedElements')
  if (!Array.isArray(elements)) throw Error()
  const guids = elements.slice(0, 100).map((e) => e.elementId.guid)
  if (
    !guids.every(
      (g) => typeof g === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(g),
    )
  )
    throw Error()
  return { coverage: 'selection', count: elements.length, guids, truncated: elements.length > 100 }
}
const send = (id, body) => console.log(JSON.stringify({ jsonrpc: '2.0', id, ...body }))
let busy
async function handle(line) {
  let msg
  try {
    msg = JSON.parse(line)
  } catch {
    return send(null, { error: { code: -32700, message: 'Parse error' } })
  }
  if (msg?.jsonrpc !== '2.0' || typeof msg.method !== 'string')
    return send(null, { error: { code: -32600, message: 'Invalid request' } })
  const { id, method, params } = msg
  if (id === undefined) {
    if (method === 'notifications/cancelled' && busy && busy.id === params?.requestId)
      busy.controller.abort()
    return
  }
  const result = (value) => send(id, { result: value })
  if (method === 'initialize')
    return result({
      protocolVersion: '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'arqon-archicad', version: '0.2.0' },
    })
  if (method === 'ping') return result({})
  if (method === 'tools/list') return result({ tools })
  if (method !== 'tools/call')
    return send(id, { error: { code: -32601, message: 'Method not found' } })
  const args = params?.arguments === undefined ? {} : params.arguments
  const schema = tools.find((t) => t.name === params?.name)?.inputSchema
  if (
    !schema ||
    !args ||
    typeof args !== 'object' ||
    Array.isArray(args) ||
    schema.required.some((key) => !Object.hasOwn(args, key)) ||
    Object.entries(args).some(
      ([key, value]) =>
        !Object.hasOwn(schema.properties, key) ||
        (key === 'heightMm'
          ? !Number.isSafeInteger(value) || value < 1
          : typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)),
    )
  )
    return send(id, { error: { code: -32602, message: 'Unknown tool or unexpected arguments' } })
  const fail = (text) => result({ isError: true, content: [{ type: 'text', text }] })
  if (busy) return fail('A request is already in progress. Try again later.')
  const controller = new AbortController()
  busy = { id, controller }
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)])
  try {
    const data = await inspect(params.name, args, signal)
    signal.throwIfAborted()
    result({ content: [{ type: 'text', text: JSON.stringify(data) }] })
  } catch (error) {
    if (controller.signal.aborted) return
    if (error instanceof ReviewError) return fail(error.message)
    fail(
      'Archicad unavailable, busy or returned an invalid response. Check the selected instance and port.',
    )
  } finally {
    busy = undefined
  }
}
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity }))
  void handle(line)
