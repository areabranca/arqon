import { readFileSync, writeFileSync } from 'node:fs'
import { compile } from '../dist/sdk/index.js'
import { facade, choices } from '../dist/sdk/facade.js'
const [path, kind, out, ...extra] = process.argv.slice(2)
if (!path?.endsWith('.arq') || !out?.endsWith('.arq') || extra.length || !choices.includes(kind))
  throw Error('Use input.arq masonry|lsf|icf|concrete|timber|clt new.arq')
const source = readFileSync(path, 'utf8')
if (!compile(source).success) throw Error('Fix input before generating a variant')
const next = facade(source, kind)
const r = compile(next)
if (!r.success) throw Error(JSON.stringify(r.diagnostics))
writeFileSync(out, next, { flag: 'wx' })
