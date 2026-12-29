import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { Ajv } from 'ajv'
const standalone = createRequire(import.meta.url)(
  'ajv/dist/standalone',
) as typeof import('ajv/dist/standalone/index.js').default

copyFileSync('arqon.wasm', 'dist/sdk/arqon.wasm')
// Compile structural validators at build time. Neither the core package
// entry point nor the browser playground has to load Ajv.
const ajv = new Ajv({ code: { source: true, esm: true }, strict: true, ownProperties: true })
const validators = { isModel: 'model', isResult: 'result' }
for (const name of Object.values(validators)) {
  ajv.addSchema(JSON.parse(readFileSync('schema/' + name + '.schema.json', 'utf8')), name)
}
const source = standalone(ajv, validators)
if (source.includes('require(')) throw Error('Schema now needs an external Ajv runtime helper')
writeFileSync('dist/sdk/validate.js', source)
writeFileSync(
  'dist/sdk/validate.d.ts',
  Object.keys(validators)
    .map(
      (name) =>
        'export declare function ' +
        name +
        '(data: unknown): data is import("./model.js").' +
        name.slice(2) +
        ';\n',
    )
    .join(''),
)
copyFileSync('node_modules/ajv/LICENSE', 'dist/sdk/AJV-LICENSE')
copyFileSync('sdk/cycles.py', 'dist/sdk/cycles.py')
copyFileSync('sdk/interiors.py', 'dist/sdk/interiors.py')
copyFileSync('sdk/enhance.py', 'dist/sdk/enhance.py')
