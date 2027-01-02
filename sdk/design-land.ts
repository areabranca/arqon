import clip from 'polygon-clipping'
import { projectAreas, type XY } from './planning.js'
import { measure } from './survey.js'
import { positive, terrainMesh } from './terrain-grid.js'
import type { Model } from './model.js'

// Study a horizontal platform at the entry storey, independently of any authored grading.
// Triangles are affine, so a signed fan integrates the two sides of zero even for concave rings.
export function designLand(model: Model) {
  const t = model.routingMm?.terrain
  if (!t) return null
  const floor = model.floors.find((f) => f.name === t.floor)
  if (!floor) throw Error('Piso de referência do terreno desconhecido.')
  const { rings } = projectAreas({ ...model, floors: [{ ...floor, elevation: 0 }] })
  if (!rings.length) return null
  const shape = clip.union([rings[0]!], ...rings.slice(1).map((r) => [r]))
  const areaM2 = measure(shape)
  const { vertices, faces } = terrainMesh(t, 'existing')
  if (
    faces.length * shape.reduce((sum, p) => sum + p.reduce((n, r) => n + r.length, 0), 0) >
    8000000
  )
    throw Error('Reduza o levantamento ao âmbito da implantação.')
  let covered = 0,
    cut = 0,
    fill = 0
  const cross = (a: XY, b: XY, c: XY) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
  for (const face of faces) {
    const pts = face.map((i) => vertices[i]!)
    const tri = pts.map(([x, y]): XY => [x, y])
    const [a, b, c] = tri as [XY, XY, XY]
    const det = cross(a, b, c)
    if (!det) continue
    const level = (p: XY) =>
      (cross(b, c, p) * pts[0]![2] + cross(c, a, p) * pts[1]![2] + cross(a, b, p) * pts[2]![2]) /
      det
    const region = clip.intersection(shape, [tri])
    covered += measure(region)
    for (const poly of region)
      for (const ring of poly) {
        const first = ring[0]!,
          z0 = level(first)
        for (let i = 1; i + 1 < ring.length; i++) {
          const u = ring[i]!,
            v = ring[i + 1]!
          const area = cross(first, u, v) / 2
          const [hi, mid, lo] = [z0, level(u), level(v)].sort((a, b) => b - a) as [
            number,
            number,
            number,
          ]
          cut += area * positive(hi, mid, lo)
          fill += area * positive(-lo, -mid, -hi)
        }
      }
  }
  const clean = (n: number) => Number(Math.max(0, n).toFixed(4))
  const complete = Math.abs(covered - areaM2) < 1e-6 && areaM2 > 0
  return {
    floor: t.floor,
    datumM: t.datum / 1000,
    surface: t.tin ? 'tin' : 'grid',
    areaM2: clean(areaM2),
    coveredM2: clean(covered),
    complete,
    cutM3: complete ? clean(cut) : null,
    fillM3: complete ? clean(fill) : null,
  }
}
