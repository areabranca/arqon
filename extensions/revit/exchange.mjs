import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { createCompiler } from './runtime.js'
import { levelProfile, levelSnapshot, toArq, compareRevisions } from './bridge.js'
const compile = await createCompiler(readFileSync(new URL('./arqon.wasm', import.meta.url)))
const load = (path) => {
  if (statSync(path).size > 4194304) throw Error('Exceeds 4 MiB')
  return readFileSync(path, 'utf8').replace(/^\uFEFF/, '')
}
const snapshot = (p) => levelProfile(JSON.parse(load(p)))
function model(source) {
  const r = compile(source)
  if (!r.success) throw Error(JSON.stringify(r.diagnostics))
  return r.model
}
try {
  const [mode, input, output, extra, ...tail] = process.argv.slice(2)
  if (!input || !output || tail.length) throw Error('See README.md for commands')
  if (mode === 'compare' && extra) {
    const [base, local, incoming] = [input, output, extra].map(snapshot)
    const rows = compareRevisions(base, local, incoming)
    const expected = rows.length
    if ([base, local, incoming].some(s => s.elements.length !== expected))
      throw Error('Selection IDs differ. Use arqon-bridge review with explicit coverage and removed IDs.')
    console.log(JSON.stringify(rows, null, 2))
  } else {
    let data
    if (mode === 'level' && extra) {
      const source = load(input)
      const s = levelSnapshot(model(source), extra, source)
      console.error(
        'Projection only: ' +
          s.elements.length +
          ' elements on ' +
          extra +
          '. Excludes all other storeys and non-profile objects. Check type mappings before importing.',
      )
      data = JSON.stringify(s, null, 2) + '\n'
    } else if (mode === 'source' && !extra) {
      data = toArq(snapshot(input)).source
      model(data)
    } else
      throw Error(
        'Expected level INPUT.arq OUTPUT.json FLOOR, source INPUT.json OUTPUT.arq or compare BASE LOCAL INCOMING',
      )
    writeFileSync(output, data, { flag: 'wx' })
  }
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
