import { readFileSync } from 'node:fs'
import { compile } from '@areabranca/arqon'
const result = compile(readFileSync(new URL('../example.arq', import.meta.url), 'utf8'))
if (!result.success) {
  console.error(result.diagnostics)
  process.exitCode = 1
} else {
  console.log(result.model.building, result.model.floors.map(floor => floor.name))
}
