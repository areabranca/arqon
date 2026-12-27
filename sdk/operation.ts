import type { Form, Model } from './model.js'
import { formMesh, roofDrainage } from './forms.js'
import { axisRise, pipeDiameter } from './services.js'

type XY = [number, number]
export function wallAxis(g: Form): XY[] {
  const d = g.detailing
  if (!d) return []
  return d.layers[0]!.stations.map(([x, y], i) => {
    const other = d.layers.at(-1)!.stations[i]!
    return [(x + other[2]) / 2, (y + other[3]) / 2]
  })
}

// Clip a segment to the positive quadrant in hinge coordinates, then
// minimise the distance to the hinge over the remaining parameter interval.
function inSweep(a: XY, b: XY, r: number) {
  let lo = 0,
    hi = 1
  const dx = b[0] - a[0],
    dy = b[1] - a[1]
  for (const [v, d] of [
    [a[0], dx],
    [a[1], dy],
  ] as const) {
    if (d > 0) lo = Math.max(lo, -v / d)
    else if (d < 0) hi = Math.min(hi, -v / d)
    else if (v < 0) return false
  }
  if (lo > hi) return false
  const t = Math.max(lo, Math.min(hi, -(a[0] * dx + a[1] * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(a[0] + t * dx, a[1] + t * dy) < r - 1e-6
}

function trace(g: Form, z: number) {
  const lines: [XY, XY][] = []
  for (let layer = 0; layer < (g.detailing?.layers.length ?? 1); layer++) {
    const { vertices, faces } = formMesh(g, layer)
    for (const face of faces) {
      const points: XY[] = []
      for (let i = 0; i < 3; i++) {
        const a = vertices[face[i]!]!,
          b = vertices[face[(i + 1) % 3]!]!
        if (a[2] > z === b[2] > z) continue
        const t = (z - a[2]) / (b[2] - a[2])
        points.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
      }
      if (points.length === 2) lines.push([points[0]!, points[1]!])
    }
  }
  return lines
}

export function swingConflicts(model: Model) {
  const rows: { wall: string; door: string; obstacle: string; height: number }[] = []
  for (const floor of model.floors) {
    const walls = (floor.forms ?? []).filter((g) => g.role === 'wall')
    const cache = new Map<number, Map<Form, ReturnType<typeof trace>>>()
    for (const wall of walls)
      for (const opening of wall.detailing?.openings ?? []) {
        const h = opening.hosted
        if (!h?.swing) continue
        const axis = wallAxis(wall),
          [x, y] = axis[h.innerStart]!,
          [u, v] = axis[h.innerEnd]!
        const r = Math.hypot(u - x, v - y),
          c = (u - x) / r,
          s = (v - y) / r
        const local = ([a, b]: XY): XY => [
          (a - x) * c + (b - y) * s,
          ((b - y) * c - (a - x) * s) * (h.swing === 'left' ? 1 : -1),
        ]
        const height = Math.min(1, (opening.head - h.frame) / 2)
        if (!cache.has(height)) cache.set(height, new Map())
        const sections = cache.get(height)!
        for (const g of walls) {
          if (g === wall) continue
          if (!sections.has(g)) sections.set(g, trace(g, height))
          if (sections.get(g)!.some(([a, b]) => inSweep(local(a), local(b), r)))
            rows.push({
              wall: floor.name + '.' + wall.id,
              door: opening.id,
              obstacle: floor.name + '.' + g.id,
              height,
            })
        }
      }
  }
  return rows
}

// Match physical end centres in project coordinates. A match is a coordination
// candidate only. Do not silently add network topology or size a pipe.
export function rainConnections(model: Model) {
  const ends = model.floors.flatMap((f) =>
    (f.members ?? []).flatMap((m) => {
      if (m.kind !== 'pipe' || !m.systems?.includes('rain_water')) return []
      const diameter = pipeDiameter(m),
        rise = axisRise(m)
      return [0, 1].map((i) => ({
        id: f.name + '.' + m.id,
        diameter,
        x: m.x + (!m.vertical && m.alongX ? i * m.width : diameter / 2),
        y: m.y + (!m.vertical && !m.alongX ? i * m.depth : diameter / 2),
        z:
          f.elevation +
          m.elevation +
          (m.vertical ? i * m.height : diameter / 2 + Math.max(0, -rise) + i * rise),
      }))
    }),
  )
  return model.floors.flatMap((f) =>
    (f.forms ?? []).flatMap((g) =>
      roofDrainage(g)
        .filter((p) => p.kind === 'downpipe')
        .map((p, i) => {
          const mid = (k: 0 | 1) => {
            const a = p.mesh.vertices.map((v) => v[k])
            return (Math.min(...a) + Math.max(...a)) / 2
          }
          const x = mid(0),
            y = mid(1),
            z = f.elevation,
            diameter = g.pitch!.edge!.downpipe
          const matches = ends.filter((e) => Math.hypot(x - e.x, y - e.y, z - e.z) <= 0.001000001)
          return {
            roof: f.name + '.' + g.id,
            outlet: i + 1,
            x,
            y,
            z,
            diameter,
            pipes: matches.map((e) => e.id),
            status: !matches.length
              ? 'open'
              : matches.length > 1
                ? 'ambiguous'
                : Math.abs(matches[0]!.diameter - diameter) > 1e-7
                  ? 'diameter'
                  : 'aligned',
          }
        }),
    ),
  )
}
