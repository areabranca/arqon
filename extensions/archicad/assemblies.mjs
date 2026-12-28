import { readFileSync, writeFileSync } from 'node:fs'
import { createCompiler } from './runtime.js'
import { check, read, plan } from './wall-plan.mjs'
try {
  const [file, out, floor, map, flag, ...extra] = process.argv.slice(2)
  check(
    map && !extra.length && (!flag || flag === '--defer-openings'),
    'Use node assemblies.mjs INPUT.arq OUTPUT.json FLOOR mapping.json [--defer-openings]',
  )
  const source = read(file)
  const compile = await createCompiler(readFileSync(new URL('./arqon.wasm', import.meta.url)))
  const r = compile(source)
  check(r.success, JSON.stringify(r.diagnostics))
  const data = plan(r.model, source, floor, JSON.parse(read(map)), !!flag)
  const output = JSON.stringify(data, null, 2) + '\n'
  check(Buffer.byteLength(output) <= 4194304, 'Plan exceeds 4 MiB')
  writeFileSync(out, output, { flag: 'wx' })
  console.error(
    data.walls.length +
      ' solid walls on ' +
      floor +
      ' only. Deferred openings: ' +
      data.deferredOpenings.length +
      '. Other elements excluded.',
  )
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
