import { readFileSync, writeFileSync, statSync } from 'node:fs'
import { createCompiler } from './runtime.js'
import { wallSnapshot, wallProfile, toArq } from './bridge.js'
const compile = await createCompiler(readFileSync(new URL('./arqon.wasm', import.meta.url)))
const [mode, file, out, floor, ...rest] = process.argv.slice(2)
function modelOf(source) {
  const r = compile(source)
  if (!r.success) throw Error(JSON.stringify(r.diagnostics))
  return r.model
}
try {
  if (!file || !out || rest.length || !(mode === 'walls' ? floor : mode === 'source' && !floor))
    throw Error('Use walls INPUT.arq OUTPUT.json FLOOR or source INPUT.json OUTPUT.arq')
  if (statSync(file).size > 4194304) throw Error('File exceeds 4 MiB')
  const data = readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
  let result
  if (mode === 'walls') {
    const model = modelOf(data)
    const s = wallSnapshot(model, floor, data)
    console.error(
      'Geometry only. Projecting ' +
        s.elements.length +
        ' simple walls on ' +
        floor +
        '. All other storeys and non-wall elements excluded.',
    )
    result = JSON.stringify(s, null, 2) + '\n'
  } else {
    const s = wallProfile(JSON.parse(data))
    result = toArq(s).source
    modelOf(result)
  }
  writeFileSync(out, result, { flag: 'wx' })
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
