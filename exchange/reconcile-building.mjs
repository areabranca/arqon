// Compare all storeys as a single transaction.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { readIFC } from '../studio/ifc-reader.ts'
import {
  compile,
  referenceDraft,
  mapCandidates,
  reconcileBuilding,
  attachReference,
  exportIFC,
} from '../dist/sdk/index.js'

const [, , input, out] = process.argv
if (!input || !out) throw Error('Expected file.ifc and an empty output folder')
const ref = await readIFC(readFileSync(input))
const mapping = ref.levels.map((_, i) => 'L' + i)
const source = attachReference(referenceDraft(ref.levels), {
  digest: ref.digest,
  mapping,
  alignment: { x: 0, y: 0, z: 0, rotation: 0 },
})
const { model } = compile(source)
const catalog = mapCandidates(model, ref.levels, mapping, ref.catalog)
mkdirSync(out, { recursive: true })
function inventory(data, list, level) {
  const wallIds = data.products
    .filter((p) => p.kind === 'Wall' && p.storey === data.levels[level].id)
    .map((p) => p.id)
  return {
    floor: mapping[level],
    wallIds,
    catalog: list.filter((c) => c.level === level),
    unsupportedReasons: data.unsupportedReasons,
    allowClearance: true,
  }
}
const floors = mapping.map((_, i) => inventory(ref, catalog, i))
const { next, report: r } = reconcileBuilding(source, { floors }, compile)
const stem = 'Building'
const save = (ext, value) => writeFileSync(join(out, stem + '.' + ext), value, { flag: 'wx' })
save('arq', next)
save('json', JSON.stringify(r, null, 2))
const result = compile(next)
if (!result.success) throw Error('Invalid combined source')
const step = await exportIFC(result.model)
save('ifc', step)
const reload = await readIFC(new TextEncoder().encode(step))
const list = mapCandidates(result.model, reload.levels, mapping, reload.catalog)
const checked = reconcileBuilding(
  next,
  { floors: mapping.map((_, i) => inventory(reload, list, i)) },
  compile,
)
if (
  checked.report.unresolved ||
  checked.report.matched !== r.proposed ||
  Math.abs(r.authoredM3 - checked.report.referenceM3) > 1e-6 ||
  reload.products.filter((p) => p.kind === 'Wall').length !== r.proposed
)
  throw Error('Combined reimport mismatch')
const row = {
  stem,
  inventory: r.inventory,
  proposed: r.proposed,
  reimported: checked.report.matched,
  unsupported: r.rows.filter((r) => r.status === 'unsupported').length,
  blocked: r.rows.filter((r) => r.status === 'blocked').length,
  order: r.order,
  authoredM3: r.authoredM3,
}
console.log(row)
