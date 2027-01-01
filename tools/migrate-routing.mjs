import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { deepStrictEqual } from 'node:assert'
import { compile, exportIFC } from '../dist/sdk/index.js'
import { stormwater } from '../dist/sdk/stormwater.js'
import { drainage } from '../dist/sdk/drainage.js'
import { runs } from '../dist/sdk/membranes.js'
import { networkText, sheetText, drainText } from '../dist/sdk/native-routing.js'
import { billOfQuantities } from '../dist/sdk/bill.js'
function model(source) {
  const r = compile(source)
  if (!r.success) throw Error(JSON.stringify(r.diagnostics))
  return r.model
}
async function snapshot(m) {
  const ifc = await exportIFC(m, { timestamp: new Date(0) })
  return {
    ifc,
    bill: billOfQuantities(m),
    networks: stormwater(m).map(({ routes, outfalls, issues, pipes, boxes }) => ({
      routes,
      outfalls,
      issues,
      boxes,
      pipes: pipes.map(({ from, to, mm, start, end, mesh }) => ({
        from,
        to,
        mm,
        start,
        end,
        mesh,
      })),
    })),
    drains: drainage(m).map(({ line, ...d }) => d),
  }
}
async function migrate(path) {
  const original = readFileSync(path, 'utf8')
  const source = execFileSync(
    process.execPath,
    [fileURLToPath(new URL('./migrate-physical.mjs', import.meta.url)), path],
    { encoding: 'utf8' },
  )
  const m = model(source)
  const nl = source.includes('\r\n') ? '\r\n' : '\n'
  const lines = source.split(nl)
  const blocks = [],
    remove = new Set()
  const legacy = (row, tag) => new RegExp('^\\s*//\\s*@' + tag + '\\b').test(lines[row.line - 1])
  for (const d of drainage(m)) {
    if (!legacy(d, 'drainage')) continue
    const sheet = runs(m).find((s) => s.id === d.roof)
    if (legacy(sheet, 'membrane')) {
      if (!Number.isInteger(sheet.mm)) throw Error('Roof sheet requires whole millimetres')
      blocks.push(sheetText(sheet))
      remove.add(sheet.line)
    }
    blocks.push(drainText(d))
    remove.add(d.line)
  }
  for (const n of stormwater(m)) {
    if (!legacy(n, 'stormwater')) continue
    blocks.push(networkText(n.spec))
    remove.add(n.line)
  }
  if (!blocks.length) return source
  if (/^[ \t]*\/\/[ \t]*@fieldReview\b/m.test(source))
    throw Error('Preserve field review, use an unreviewed working copy')
  const clean = lines.filter((_, i) => !remove.has(i + 1)).join(nl)
  const end = clean.replace(/\/\/[^\r\n]*/g, (x) => ' '.repeat(x.length)).lastIndexOf('}')
  const candidate =
    clean.slice(0, end) + '  ' + blocks.join('\n  ').replaceAll('\n', nl) + nl + clean.slice(end)
  deepStrictEqual(
    await snapshot(model(candidate)),
    await snapshot(model(original)),
    'Geometry, quantities, IFC or runoff changed',
  )
  return candidate
}
try {
  const [path, out, ...extra] = process.argv.slice(2)
  if (!path || extra.length) throw Error('Use INPUT.arq [NEW.arq]')
  const result = await migrate(path)
  if (out) writeFileSync(out, result, { flag: 'wx' })
  else process.stdout.write(result)
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
