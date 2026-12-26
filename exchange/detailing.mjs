import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { compile, exportIFC, formSchedule } from '../dist/sdk/index.js'
import { reconcileEnvelope, wallIntersections } from '../dist/sdk/envelope.js'
const out = process.argv[2]
mkdirSync(out, { recursive: true })
const save = (name, data) =>
  writeFileSync(join(out, name), typeof data === 'string' ? data : JSON.stringify(data, null, 2))
const r = compile(readFileSync('examples/detailing.arq', 'utf8'))
if (!r.success) throw Error(JSON.stringify(r.diagnostics))
const { model } = r
const report = reconcileEnvelope(model)
if (!report.balanced) throw Error(JSON.stringify(report.issues))
save('Detailing.ifc', await exportIFC(model))
save('Detailing.json', { forms: formSchedule(model), materials: model.quantities, report })
const pilot = compile(readFileSync(join(out, 'Profiles.arq'), 'utf8'))
if (!pilot.success) throw Error('Invalid profiles')
const pairs = wallIntersections(pilot.model)
save('Intersections.json', pairs)
console.log({
  volume: report.wallM3,
  pairs: pairs.length,
  exact: pairs.filter((p) => p.overlapM3 !== null).length,
})
