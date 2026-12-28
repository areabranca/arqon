#!/usr/bin/env node
// Run a bounded, read-only MCP session. The report excludes identifiers and source.
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { readFileSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
const [port, output, mode, ...extra] = process.argv.slice(2)
if (
  !/^197(?:2[3-9]|3[0-9]|4[0-3])$/.test(port) ||
  !output ||
  extra.length ||
  (mode && mode !== '--demo-walls')
)
  throw Error('Use node pilot.mjs PORT NEW_REPORT.json [--demo-walls]')
const report = {
  schema: 1,
  started: new Date().toISOString(),
  mode: mode ? 'demo-walls' : 'connection',
  checks: [],
  passed: false,
  desktopUndo: 'unverified',
  uiResponsiveness: 'unverified',
}
async function session(anchor, fn) {
  const child = spawn(
    process.execPath,
    [
      fileURLToPath(new URL('mcp.mjs', import.meta.url)),
      port,
      ...(anchor ? ['--anchor=' + anchor] : []),
    ],
    { stdio: ['pipe', 'pipe', 'inherit'] },
  )
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  let id = 0
  const call = async (name) => {
    const start = performance.now()
    child.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: ++id,
        method: 'tools/call',
        params: { name: 'archicad_' + name, arguments: {} },
      }) + '\n',
    )
    const timer = setTimeout(() => child.kill(), 15000)
    try {
      const line = await lines.next()
      if (line.done) throw Error('MCP stopped or timed out')
      const msg = JSON.parse(line.value)
      if (msg.id !== id || msg.error || msg.result?.isError)
        throw Error(msg.result?.content?.[0]?.text ?? 'MCP request failed')
      const value = JSON.parse(msg.result.content[0].text)
      report.checks.push({ name, elapsedMs: Math.round(performance.now() - start) })
      return value
    } finally {
      clearTimeout(timer)
    }
  }
  try {
    return await fn(call)
  } finally {
    child.stdin.end()
    child.kill()
  }
}
function dimensions(s) {
  return s.elements
    .map((e) => [e.elevation, e.floorHeight, ...e.min, ...e.max])
    .sort((a, b) => a.join(',').localeCompare(b.join(',')))
}
try {
  const ids = await session(null, async (call) => {
    report.host = await call('native_status')
    if (!mode) return
    const selected = await call('selection')
    if (selected.count !== 2) throw Error('Select exactly the two imported demo walls')
    return selected.guids.slice().sort()
  })
  if (ids)
    await session(ids[0], async (call) => {
      const expected = JSON.parse(readFileSync(new URL('walls.json', import.meta.url)))
      const first = await call('bridge'),
        second = await call('bridge')
      const guids = first.snapshot.elements
        .map((e) => e.externalId.replace(/[{}]/g, '').toLowerCase())
        .sort()
      if (
        !isDeepStrictEqual(guids, ids.map((g) => g.toLowerCase()).sort()) ||
        first.wallRevision !== second.wallRevision
      )
        throw Error('Selection or wall geometry changed during pilot')
      if (!isDeepStrictEqual(dimensions(first.snapshot), dimensions(expected)))
        throw Error('Selected walls differ from walls.json in mm')
      if (!isDeepStrictEqual(await call('native_status'), report.host))
        throw Error('Archicad host changed')
      report.matchedWalls = 2
    })
  report.passed = true
} catch (e) {
  report.failure = e.message
  process.exitCode = 1
}
writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
console.log(JSON.stringify(report))
