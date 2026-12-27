// Explicitly synthetic coordination layer, separate from the Archicad data.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { equal, ok, rejects } from 'node:assert/strict'
import {
  compile,
  findClashes,
  suggestElevation,
  reviewChanges,
  revision,
  exportIFC,
} from '@areabranca/arqon'
const out = process.argv[2]
if (!out) throw Error('Provide a new output directory')
const source = readFileSync('examples/schependomlaan.arq', 'utf8')
  .replace(
    'building Schependomlaan {',
    `// Simulation only. Beam, duct, floor finish and price are invented for this exercise.
building Schependomlaan {
  material DemoOak { color "#BC956D" texture wood price 40 EUR/m2 }`,
  )
  .replace(/(room S032 .+\]) \}/, '$1 finish DemoOak }')
  .replace(
    '  }\n  floor L1',
    `    beam DemoBeam { at (8 m, 1.5 m) size (300 mm, 2.4 m) height 300 mm elevation 2.32 m }
    duct DemoDuct { at (6 m, 2 m) size (6 m, 400 mm) height 200 mm elevation 2.3 m }
  }
  floor L1`,
  )
const before = compile(source)
ok(before.success)
const model = before.model
const clashes = findClashes(model)
equal(clashes.length, 1)
const target = 'L0.DemoDuct'
const elevation = suggestElevation(model, target, 0.1)
ok(elevation !== null)
const request = {
  revision: await revision(source),
  operations: [{ kind: 'service', target, changes: { elevation } }],
}
const preview = await reviewChanges(source, request)
ok(preview.success)
equal(findClashes(preview.model).length, 0)
equal(model.quantities.length, 1)
const finish = model.quantities[0]
equal(finish.source, 'S032')
ok(Math.abs(finish.cost - 44.8614208051 * 40) < 0.4)
await rejects(reviewChanges(preview.source, request), /Stale proposal/)
mkdirSync(out)
const save = (name, data) =>
  writeFileSync(join(out, name), typeof data === 'string' ? data : JSON.stringify(data, null, 2))
save('Simulation.arq', source)
save('proposal.json', request)
save('Preview.arq', preview.source)
save('Simulation.ifc', await exportIFC(model))
save('Preview.ifc', await exportIFC(preview.model))
save('simulation.json', {
  scope: 'Invented beam, duct, finish and price. No headroom, routing or code approval.',
  clashes,
  elevation,
  finish,
  quantities: preview.quantities,
})
