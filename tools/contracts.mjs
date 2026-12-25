import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { posix } from 'node:path'
import { deepStrictEqual } from 'node:assert'
import { versions, changeRequestSchema } from '../dist/sdk/index.js'

const read = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const json = (file) => JSON.parse(read(file))
const hash = (text) => createHash('sha256').update(text).digest('hex')
const pkg = json('package.json')
const declarations = {}
function visit(path) {
  path = posix.normalize(path)
  if (Object.hasOwn(declarations, path)) return
  const source = read(path)
  declarations[path] = hash(source)
  // Follow relative re-exports, imports and inline import types, including private dependencies.
  for (const [, ref] of source.matchAll(/['"](\.{1,2}\/[^'"\n]+)\.js['"]/g))
    visit(posix.join(posix.dirname(path), ref + '.d.ts'))
}
const runtime = {}
for (const [key, entry] of Object.entries(pkg.exports)) {
  if (typeof entry === 'string') continue
  visit(entry.types)
  runtime[key] = Object.keys(await import('../' + entry.import)).sort()
}
const schemas = Object.fromEntries(
  Object.entries(pkg.exports)
    .filter(([, path]) => typeof path === 'string' && path.endsWith('.json'))
    .map(([key, path]) => [key, hash(JSON.stringify(json(path)))]),
)
deepStrictEqual(changeRequestSchema(), json('schema/changes.schema.json'))
const current = {
  versions,
  exports: pkg.exports,
  bin: pkg.bin,
  runtime,
  schemas,
  declarations,
  grammar: hash(read('rfcs/edition-1.ebnf')),
}
if (process.argv[2] === '--print') console.log(JSON.stringify(current, null, 2))
else {
  deepStrictEqual(
    current,
    json('fixtures/compatibility/edition-1.json'),
    'Contract drift. Inspect node tools/contracts.mjs --print against the edition 1 baseline.',
  )
  console.log(
    'Edition 1 contracts matched:',
    Object.keys(runtime).length,
    'modules,',
    Object.keys(declarations).length,
    'declarations,',
    Object.keys(schemas).length,
    'schemas.',
  )
}
