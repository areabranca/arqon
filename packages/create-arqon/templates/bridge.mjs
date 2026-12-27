import { readFileSync } from 'node:fs'
import { compile } from '@areabranca/arqon'
import { toArq } from '@areabranca/arqon-bridge'
const { source, mapping } = toArq(JSON.parse(readFileSync('bridge.json', 'utf8')))
const result = compile(source)
if (!result.success) throw Error(JSON.stringify(result.diagnostics))
console.error(mapping.length + ' mapped elements')
process.stdout.write(source)
