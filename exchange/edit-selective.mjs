// Run from a built repository with a directory containing the Studio draft.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile, reviewChanges, revision, exportIFC, compareAuthored } from '../dist/sdk/index.js'

const folder = process.argv[2]
const source = readFileSync(join(folder, 'Selective.arq'), 'utf8')
const result = compile(source)
if (!result.success) throw Error(result.diagnostics[0].message)
const opening = result.model.floors[0].walls
  .flatMap((w) => w.openings)
  .find((o) => o.ifcId === '2YXmX7u6r4yOOh$kIa$Gd6')
if (!opening || opening.width !== 1.186) throw Error('Expected pilot window')
const edit = await reviewChanges(source, {
  revision: await revision(source),
  operations: [{ kind: 'opening', target: 'L0.' + opening.id, changes: { width: 1.286 } }],
})
if (!edit.success) throw Error('Invalid window change')
const catalog = JSON.parse(readFileSync(new URL('./authoring.json', import.meta.url)))
const report = compareAuthored(edit.model, catalog)
const save = (name, data) => writeFileSync(join(folder, name), data, { flag: 'wx' })
save('Edited.arq', edit.source)
save('Edited.ifc', await exportIFC(edit.model))
save('Edited.json', JSON.stringify(report, null, 2))
