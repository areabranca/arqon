import { readFileSync, writeFileSync } from 'node:fs'
import { compile, revision, versions } from '../dist/sdk/index.js'
import { render } from '../dist/sdk/visual.js'
import { readLibrary } from './render-library.mjs'
const [file, out, view = 'axon', floor, flag, ...extra] = process.argv.slice(2)
if (
  !file?.endsWith('.arq') ||
  !out?.endsWith('.png') ||
  (view === '--options' && flag === '--library' ? extra.length !== 1 : extra.length > 0) ||
  (view === '--options' && (!floor || (flag !== undefined && flag !== '--library'))) ||
  (view !== '--options' && flag !== undefined && flag !== '--roof')
)
  throw Error(
    'Use node tools/render.mjs INPUT.arq NEW.png [axon|top] [FLOOR] [--roof] or INPUT.arq NEW.png --options SETTINGS.json [--library CATALOG.json]',
  )
const source = readFileSync(file, 'utf8')
if (Buffer.byteLength(source) > versions.maxBytes) throw Error('Source too large')
const result = compile(source)
if (!result.success) throw Error(JSON.stringify(result.diagnostics))
const library = flag === '--library' ? readLibrary(extra[0], result.model) : undefined
const { image, ...metadata } = await render(
  result.model,
  source,
  view === '--options'
    ? JSON.parse(readFileSync(floor, 'utf8'))
    : { view, floor, roof: flag === '--roof' },
  library,
)
writeFileSync(out, image, { flag: 'wx' })
console.log(
  JSON.stringify({ ...metadata, libraryHash: library?.digest, revision: await revision(source) }),
)
