import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { compile, exportIFC, formSchedule } from '../dist/sdk/index.js'
import { wallIntersections } from '../dist/sdk/envelope.js'
import { readIFC } from '../studio/ifc-reader.ts'
const out = process.argv[2]
mkdirSync(out, { recursive: true })
for (const stem of ['Connections', 'Roofs']) {
  const r = compile(readFileSync('examples/' + stem.toLowerCase() + '.arq', 'utf8'))
  if (!r.success) throw Error(JSON.stringify(r.diagnostics))
  const step = await exportIFC(r.model)
  writeFileSync(join(out, stem + '.ifc'), step)
  const pairs = wallIntersections(r.model)
  const schedule = formSchedule(r.model)
  writeFileSync(
    join(out, stem + '.json'),
    JSON.stringify({ schedule, pairs, quantities: r.model.quantities }, null, 2),
  )
  console.log(
    stem,
    pairs,
    schedule.map((x) => x.volumeM3),
  )
  if (stem === 'Connections') {
    const reloaded = await readIFC(new TextEncoder().encode(step))
    const fills = reloaded.products.filter((p) => ['Door', 'Window'].includes(p.kind))
    console.log('Reimported fills', fills.length)
    if (fills.length !== 6) throw Error('Missing fills')
  }
}
