import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { compileProject } from '@areabranca/arqon'
const files = Object.fromEntries(
  readdirSync('team', { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.arq'))
    .map((e) => [e.name, readFileSync('team/' + e.name, 'utf8')]),
)
const { source, result, diagnostics } = compileProject({ entry: 'Main.arq', files })
if (!result.success) throw Error(JSON.stringify(diagnostics))
if (process.argv.includes('--build')) {
  mkdirSync('dist', { recursive: true })
  writeFileSync('dist/combined.arq', source)
}
console.log(
  result.model.building,
  result.model.floors.map((f) => f.name),
)
