import { readFileSync, writeFileSync } from 'node:fs'
import { compile } from '../dist/sdk/index.js'
import { detailBook } from '../dist/sdk/junctions.js'
const [file, out] = process.argv.slice(2)
if (!file?.endsWith('.arq') || !out?.endsWith('.html')) throw Error('Use input.arq details.html')
const r = compile(readFileSync(file, 'utf8'))
if (!r.success) throw Error(JSON.stringify(r.diagnostics))
writeFileSync(out, detailBook(r.model), { flag: 'wx' })
