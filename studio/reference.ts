import encoded from './schependomlaan.b64?raw'
import type { ReferenceGroup } from '../web/view.js'
let pending: Promise<ReferenceGroup[]> | undefined
async function decode() {
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  const { groups } = (await new Response(stream).json()) as { groups: ReferenceGroup[] }
  return groups
}
export function loadReference() {
  return (pending ??= decode())
}

// Keep the decoded reference immutable so Undo can reveal the original products.
export function remaining(groups: ReferenceGroup[], taken: Set<string>) {
  return groups.flatMap((g) => {
    if (!g.ids.some((id) => taken.has(id))) return [g]
    const ids: string[] = [],
      indices: number[] = [],
      ends: number[] = []
    let from = 0
    g.ids.forEach((id, i) => {
      const to = g.ends[i]!
      if (!taken.has(id)) {
        ids.push(id)
        for (let j = from; j < to; j++) indices.push(g.indices[j]!)
        ends.push(indices.length)
      }
      from = to
    })
    return ids.length ? [{ ...g, ids, indices, ends }] : []
  })
}

// Isolate the original triangles of the requested identities, including local divergences.
export function reviewWalls(groups: ReferenceGroup[], ids: Set<string>) {
  const walls = groups.filter((g) => g.kind === 'Wall' && g.ids.some((id) => ids.has(id)))
  const hide = new Set(walls.flatMap((g) => g.ids.filter((id) => !ids.has(id))))
  return remaining(walls, hide).map((g) => ({ ...g, kind: 'ReviewWall' }))
}
