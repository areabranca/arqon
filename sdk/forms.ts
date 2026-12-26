import earcut from 'earcut'
import type { Form, Model } from './model.js'

type Point = [number, number, number]
type Ring = [number, number][]
export function formMesh(form: Form) {
  const vertices: Point[] = [],
    faces: Point[] = [],
    index = new Map<string, number>()
  function vertex([x, y]: Ring[number], d: number) {
    const u = x + (form.shift[0] * d) / form.depth,
      v = y + (form.shift[1] * d) / form.depth,
      w = form.at + d
    const p: Point = form.plane === 'xy' ? [u, v, w] : form.plane === 'xz' ? [u, w, v] : [w, u, v]
    const key = p.join(',')
    if (!index.has(key)) index.set(key, vertices.push(p) - 1)
    return index.get(key)!
  }
  function face(a: number, b: number, c: number, reverse = false) {
    faces.push(reverse !== (form.plane === 'xz') ? [a, c, b] : [a, b, c])
  }
  function cap(rings: Ring[], d: number, reverse: boolean) {
    const points = rings.flat()
    let n = 0
    const holes = rings.slice(0, -1).map((r) => (n += r.length))
    const ids = points.map((p) => vertex(p, d))
    const triangles = earcut(points.flat(), holes)
    for (let i = 0; i < triangles.length; i += 3)
      face(ids[triangles[i]!]!, ids[triangles[i + 1]!]!, ids[triangles[i + 2]!]!, reverse)
  }
  function sides(ring: Ring, d: number, reverse: boolean) {
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length]!
      const a = vertex(p, 0),
        b = vertex(q, 0),
        c = vertex(q, d),
        e = vertex(p, d)
      face(a, b, c, reverse)
      face(a, c, e, reverse)
    })
  }
  cap([form.boundary, ...form.cuts.map((c) => c.boundary)], 0, true)
  cap(
    [form.boundary, ...form.cuts.filter((c) => c.depth === form.depth).map((c) => c.boundary)],
    form.depth,
    false,
  )
  sides(form.boundary, form.depth, false)
  for (const c of form.cuts) {
    sides(c.boundary, c.depth, true)
    if (c.depth < form.depth) cap([c.boundary], c.depth, true)
  }
  return { vertices, faces }
}
export function formSchedule(model: Model) {
  return model.floors.flatMap((f) =>
    (f.forms ?? []).map((g) => ({
      key: f.name + '.' + g.id,
      role: g.role,
      volumeM3: g.volume,
      openings: g.cuts.filter((c) => c.depth === g.depth).length,
      recesses: g.cuts.filter((c) => c.depth < g.depth).length,
    })),
  )
}
