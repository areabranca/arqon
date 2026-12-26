import earcut from 'earcut'
import type { Form, Model } from './model.js'

type Point = [number, number, number]
type Ring = [number, number][]
export function formMesh(form: Form, layer?: number) {
  if (form.detailing) return sweptMesh(form.detailing, layer)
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
      openings: g.detailing?.openings.length ?? g.cuts.filter((c) => c.depth === g.depth).length,
      recesses: g.cuts.filter((c) => c.depth < g.depth).length,
    })),
  )
}

// Generate one boundary shell per layer. Shared interface triangles cancel
// when the caller requests the complete wall, including stepped reveals.
function sweptMesh(detail: NonNullable<Form['detailing']>, layer?: number) {
  const vertices: Point[] = [],
    ids = new Map<string, number>(),
    surface = new Map<string, Point>()
  function vertex(p: Point) {
    const key = p.join(',')
    if (!ids.has(key)) ids.set(key, vertices.push(p) - 1)
    return ids.get(key)!
  }
  function triangle(t: Point) {
    const key = [...t].sort((a, b) => a - b).join(',')
    if (!surface.delete(key)) surface.set(key, t)
  }
  function quad(a: number, b: number, c: number, d: number, reverse = false) {
    triangle(reverse ? [a, c, b] : [a, b, c])
    triangle(reverse ? [a, d, c] : [a, c, d])
  }
  const levels = [...new Set([0, ...detail.openings.flatMap((o) => [o.sill, o.head])])].sort(
    (a, b) => a - b,
  )
  const layers = layer === undefined ? detail.layers : [detail.layers[layer]]
  for (const band of layers) {
    if (!band) throw Error('Unknown wall layer')
    const stations = band.stations
    const cut = stations.map((_, i) => detail.openings.find((o) => o.start <= i && i < o.end))
    function solid(i: number, j: number) {
      if (i < 0 || i >= stations.length - 1 || j < 0 || j >= levels.length) return false
      const opening = cut[i],
        z = levels[j]!
      return !opening || z < opening.sill || z >= opening.head
    }
    function corners(i: number, j: number) {
      const [x, y, u, v, top] = stations[i]!,
        z = levels[j] ?? top
      return [vertex([x, y, z]), vertex([u, v, z])] as const
    }
    for (let i = 0; i < stations.length - 1; i++)
      for (let j = 0; j < levels.length; j++) {
        if (!solid(i, j)) continue
        const [a, d] = corners(i, j),
          [b, c] = corners(i + 1, j),
          [A, D] = corners(i, j + 1),
          [B, C] = corners(i + 1, j + 1)
        quad(a, b, B, A)
        quad(d, c, C, D, true)
        if (!solid(i, j - 1)) quad(a, b, c, d, true)
        if (!solid(i, j + 1)) quad(A, B, C, D)
        if (!solid(i - 1, j)) quad(a, d, D, A, true)
        if (!solid(i + 1, j)) quad(b, c, C, B)
      }
  }
  return { vertices, faces: [...surface.values()] }
}
