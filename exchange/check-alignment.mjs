// Recompute per-host feasibility against independent copies of one empty draft.
import { readFileSync } from 'node:fs'
import { readIFC } from '../studio/ifc-reader.ts'
import {
  compile,
  referenceDraft,
  mapCandidates,
  proposeIFC,
  proposeClearance,
} from '../dist/sdk/index.js'

const ref = await readIFC(readFileSync(process.argv[2]))
const source = referenceDraft(ref.levels)
const { model } = compile(source)
const mapping = model.floors.map((f) => f.name)
const rows = mapCandidates(model, ref.levels, mapping, ref.catalog).map((w) => {
  const guid = w.guid
  try {
    const change = proposeIFC(source, w, compile)
    return { guid, result: 'direct', volumeM3: change.volumeM3 }
  } catch (error) {
    if (String(error).includes('Wall base crosses preceding storey'))
      try {
        const change = proposeClearance(source, w, compile)
        return {
          guid,
          result: 'clearance',
          floor: change.lower,
          fromMm: change.old,
          toMm: change.height,
          volumeM3: change.volumeM3,
        }
      } catch (e) {
        return { guid, result: 'blocked', reason: String(e) }
      }
    return { guid, result: 'blocked', reason: String(error) }
  }
})
const totals = Object.fromEntries(
  ['direct', 'clearance', 'blocked'].map((result) => [
    result,
    rows.filter((r) => r.result === result).length,
  ]),
)
console.log(
  JSON.stringify(
    { digest: ref.digest, products: ref.products.length, levels: mapping.length, totals, rows },
    null,
    2,
  ),
)
