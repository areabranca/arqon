import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { compile, exportIFC, formSchedule, previewAuthoring } from '../dist/sdk/index.js'
import { reconcileEnvelope } from '../dist/sdk/envelope.js'
import { billOfQuantities } from '../dist/sdk/bill.js'
const out = process.argv[2]
mkdirSync(out, { recursive: true })
const source = readFileSync('examples/parametric.arq', 'utf8')
const variants = {
  hip: source,
  cross: source.replace('roof hip', 'roof cross').replace(' gutter 140 mm downpipe 90 mm', ''),
  revised: previewAuthoring(source, 'Ground.Cover', { field: 'rise', mm: 1500 }, compile).next,
}
for (const [name, text] of Object.entries(variants)) {
  const r = compile(text)
  if (!r.success) throw Error(JSON.stringify(r.diagnostics))
  const report = reconcileEnvelope(r.model)
  if (!report.balanced) throw Error(JSON.stringify(report.issues))
  const save = (ext, data) => writeFileSync(join(out, name + '.' + ext), data)
  save('arq', text)
  save('ifc', await exportIFC(r.model))
  const schedule = formSchedule(r.model)
  const drainage = billOfQuantities(r.model).filter((row) =>
    ['gutter', 'downpipe'].includes(row.item),
  )
  save('json', JSON.stringify({ schedule, drainage, report }, null, 2))
  console.log(name, report.wallM3)
}
