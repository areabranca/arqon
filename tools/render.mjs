import { readFileSync, writeFileSync } from 'node:fs'
import { compile, revision, versions } from '../dist/sdk/index.js'
import { preview } from '../dist/sdk/preview.js'
const [file, out, view = 'axon', floor, flag, ...extra] = process.argv.slice(2)
if (
  !file?.endsWith('.arq') ||
  !out?.endsWith('.png') ||
  extra.length ||
  (flag !== undefined && flag !== '--roof')
)
  throw Error('Use node tools/render.mjs INPUT.arq NEW.png [axon|top] [FLOOR] [--roof]')
const source = readFileSync(file, 'utf8')
if (Buffer.byteLength(source) > versions.maxBytes) throw Error('Source too large')
const result = compile(source)
if (!result.success) throw Error(JSON.stringify(result.diagnostics))
const { image, ...metadata } = preview(result.model, { view, floor, roof: flag === '--roof' })
writeFileSync(out, image, { flag: 'wx' })
console.log(JSON.stringify({ ...metadata, revision: await revision(source) }))
