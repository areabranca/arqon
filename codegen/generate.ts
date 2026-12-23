import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { compile, type JSONSchema } from 'json-schema-to-typescript'

const contracts = JSON.parse(
  execFileSync('cargo', ['run', '--locked', '--quiet', '--example', 'schema'], {
    encoding: 'utf8',
  }),
) as Record<'model' | 'result', JSONSchema>
const files = new Map<string, string>()
for (const [id, value] of Object.entries(contracts)) {
  files.set('schema/' + id + '.schema.json', JSON.stringify(value, null, 2) + '\n')
}
files.set(
  'sdk/model.ts',
  await compile(contracts.result, 'Result', {
    bannerComment: '// Generated from src/model.rs by npm run generate. Do not edit by hand.',
    additionalProperties: false,
    style: { singleQuote: true, semi: false, printWidth: 100 },
  }),
)
if (process.argv.includes('--check')) {
  for (const [path, data] of files) {
    if (readFileSync(path, 'utf8').replaceAll('\r\n', '\n') !== data)
      throw Error(path + ' is stale. Run npm run generate.')
  }
} else {
  mkdirSync('schema', { recursive: true })
  for (const [path, data] of files) writeFileSync(path, data)
}
