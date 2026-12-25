// Run each storey independently from the same unconverted IFC draft.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { readIFC } from '../studio/ifc-reader.ts'
import {
  compile,
  referenceDraft,
  mapCandidates,
  reconcileStorey,
  attachReference,
  exportIFC,
} from '../dist/sdk/index.js'

const [, , input, out] = process.argv
if (!input || !out) throw Error('Expected file.ifc and an empty output folder')
const ref = await readIFC(readFileSync(input))
const mapping = ref.levels.map((_, i) => 'L' + i)
const source = attachReference(referenceDraft(ref.levels), { digest: ref.digest, mapping })
const { model } = compile(source)
const catalog = mapCandidates(model, ref.levels, mapping, ref.catalog)
mkdirSync(out, { recursive: true })
const summary = []
for (const [level, l] of ref.levels.entries()) {
  const floor = mapping[level]
  const wallIds = ref.products
    .filter((p) => p.kind === 'Wall' && p.storey === l.id)
    .map((p) => p.id)
  if (!wallIds.length) continue
  const request = {
    floor,
    wallIds,
    catalog: catalog.filter((c) => c.level === level),
    allowClearance: true,
  }
  const { next, report } = reconcileStorey(source, request, compile)
  const { rows, ...counts } = report
  const result = compile(next)
  if (!result.success) throw Error('Invalid combined source')
  const step = await exportIFC(result.model)
  const save = (ext, data) => writeFileSync(join(out, floor + '.' + ext), data, { flag: 'wx' })
  save('arq', next)
  save('json', JSON.stringify(report, null, 2))
  save('ifc', step)
  if (report.proposed) {
    const reloaded = await readIFC(new TextEncoder().encode(step))
    const checked = reconcileStorey(
      next,
      {
        floor,
        wallIds: reloaded.products
          .filter((p) => p.kind === 'Wall' && p.storey === reloaded.levels[level].id)
          .map((p) => p.id),
        catalog: mapCandidates(result.model, reloaded.levels, mapping, reloaded.catalog).filter(
          (c) => c.level === level,
        ),
      },
      compile,
    )
    if (
      checked.report.unresolved ||
      checked.report.matched !== report.proposed ||
      Math.abs(checked.report.referenceM3 - report.authoredM3) > 1e-6
    )
      throw Error('Reimport geometry mismatch on ' + floor)
    counts.reimported = checked.report.matched
    const expected = rows.filter((r) => r.status === 'proposed')
    if (
      reloaded.products.filter((p) => p.kind === 'Wall').length !== expected.length ||
      expected.some((r) => !reloaded.products.some((p) => p.id === r.guid && p.kind === 'Wall'))
    )
      throw Error('Reimport identity mismatch')
  }
  summary.push({ ...counts, blocked: rows.filter((r) => r.status === 'blocked').length })
  console.log(floor, report.inventory, report.candidates, report.proposed, report.authoredM3)
}
writeFileSync(join(out, 'Summary.json'), JSON.stringify(summary, null, 2), { flag: 'wx' })
