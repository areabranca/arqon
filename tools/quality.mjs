import { readFileSync } from 'node:fs'
import { compile } from '../dist/sdk/index.js'
import { quality } from '../dist/sdk/quality.js'
import { revision } from '../dist/sdk/review.js'
const [path, config, ...rest] = process.argv.slice(2)
if (!path || rest.length) throw Error('Use MODEL.arq [STUDY.json]')
const source = readFileSync(path, 'utf8')
const result = compile(source)
if (!result.success) throw Error(JSON.stringify(result.diagnostics))
const study = config ? JSON.parse(readFileSync(config, 'utf8')) : {}
console.log(
  JSON.stringify(
    { revision: await revision(source), study, quality: quality(result.model, study) },
    null,
    2,
  ),
)
