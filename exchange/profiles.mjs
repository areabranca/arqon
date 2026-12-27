import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { readIFC } from '../studio/ifc-reader.ts'
import { compile, exportIFC, proposeProfiles, formSchedule } from '../dist/sdk/index.js'
const [, , input, draft, out] = process.argv
mkdirSync(out, { recursive: true })
const save = (name, data) =>
  writeFileSync(join(out, name), typeof data === 'string' ? data : JSON.stringify(data, null, 2))
const pavilion = compile(readFileSync('examples/advanced.arq', 'utf8'))
if (!pavilion.success) throw Error(JSON.stringify(pavilion.diagnostics))
save('Pavilion.ifc', await exportIFC(pavilion.model))
save('Volumes.json', formSchedule(pavilion.model))
const original = await readIFC(readFileSync(input))
const p = proposeProfiles(
  readFileSync(draft, 'utf8'),
  original,
  compile,
  [],
  process.argv.includes('--below'),
  process.argv.includes('--fit'),
)
if (!p.rows.length) throw Error('No profiles')
save('Profiles.arq', p.next)
save('Adjustments.json',p.adjustments)
save('Profiles.json', p.selected)
const result = compile(p.next)
if (
  !result.success ||
  proposeProfiles(p.next, original, compile, [], process.argv.includes('--below')).rows.length
)
  throw Error('Not stable')
const step = await exportIFC(result.model)
save('Profiles.ifc', step)
const reload = await readIFC(new TextEncoder().encode(step))
const ids = new Set(reload.products.filter((x) => x.kind === 'Wall').map((x) => x.id))
if (!p.selected.every((x) => ids.has(x.guid))) throw Error('Missing identities')
console.log({ profiles: p.selected.length, net: p.volume, walls: ids.size })
