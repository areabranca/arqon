// Run from the repository root after building. Outputs are created exclusively.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { deepStrictEqual, ok, rejects } from 'node:assert'
import {
  checkSource,
  revision,
  reviewChanges,
  parseChangeRequest,
  compile,
  exportIFC,
} from '@areabranca/arqon'

const source = readFileSync('examples/components.arq', 'utf8')
const report = await checkSource(source)
ok(report.valid)
const proposal = parseChangeRequest({
  revision: await revision(source),
  operations: [{ kind: 'room', target: 'Ground.East', changes: { width: 6 } }],
})
const preview = await reviewChanges(source, proposal)
ok(preview.success)
const replay = compile(preview.source)
ok(replay.success)
deepStrictEqual(replay.model, preview.model)
await rejects(reviewChanges(preview.source, proposal), /Stale proposal/)
const out = process.argv[2]
if (!out) throw Error('Provide a new output directory')
mkdirSync(out)
const save = (name, data) => writeFileSync(join(out, name), data, { flag: 'wx' })
save('Studios.arq', source)
save('proposal.json', JSON.stringify(proposal, null, 2))
save('Preview.arq', preview.source)
save('Preview.ifc', await exportIFC(preview.model))
save(
  'changes.json',
  JSON.stringify({ changed: preview.changed, quantities: preview.quantities }, null, 2),
)
