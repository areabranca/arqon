import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from '../sdk/index.js'
import { declarationsFor, idsFromModel } from '../sdk/arq.js'

const roots = ['fixtures/vite']
const check = process.argv.includes('--check')
const files: string[] = []

function walk(dir: string) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) walk(path)
    else if (entry.name.endsWith('.arq')) files.push(path)
  }
}

for (const root of roots) walk(root)
if (!files.length) throw new Error('No .arq fixtures found')

for (const file of files) {
  const result = compile(readFileSync(file, 'utf8'))
  if (!result.success) {
    const diagnostic = result.diagnostics[0]
    throw new Error(
      file +
        ': ' +
        (diagnostic
          ? diagnostic.code + ' · Line ' + diagnostic.line + ' · ' + diagnostic.message
          : 'invalid .arq source'),
    )
  }
  const next = declarationsFor(idsFromModel(result.model))
  const dest = file + '.d.ts'
  if (check) {
    const current = readFileSync(dest, 'utf8').replaceAll('\r\n', '\n')
    if (current !== next) throw new Error(dest + ' is stale. Run npm run generate:arq.')
  } else writeFileSync(dest, next)
}
console.log((check ? 'Checked ' : 'Wrote ') + files.length + ' .arq declaration file(s)')
