import type { Form, Model, Wall } from './model.js'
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

type XYZ = [number, number, number]
type Mesh = ReturnType<typeof formMesh>

// Intersect each triangle with the clear height and hinge quadrant. The
// closest point on the resulting projected polygon is on an edge (or at
// the hinge). Include the leaf half-depth as a conservative margin.
function sweep(mesh: Mesh, local: (v: XYZ) => XYZ, top: number, r: number, pad: number) {
  const points = mesh.vertices.map(local)
  for (const face of mesh.faces) {
    let poly = face.map((i) => points[i]!)
    if (poly.every((p) => p[2] <= 0) || poly.every((p) => p[2] >= top)) continue
    for (const [k, limit, sign] of [
      [2, 0, 1],
      [2, top, -1],
      [0, -pad, 1],
      [1, -pad, 1],
    ] as const) {
      const next: XYZ[] = []
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i]!,
          b = poly[(i + 1) % poly.length]!
        const u = sign * (a[k] - limit),
          v = sign * (b[k] - limit)
        if (u >= 0) next.push(a)
        if (u >= 0 !== v >= 0) {
          const t = u / (u - v)
          next.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])])
        }
      }
      poly = next
    }
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!,
        b = poly[(i + 1) % poly.length]!,
        dx = b[0] - a[0],
        dy = b[1] - a[1]
      const t = Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / (dx * dx + dy * dy || 1)))
      if (Math.hypot(a[0] + t * dx, a[1] + t * dy) < Math.hypot(r, pad))
        return a[2] + t * (b[2] - a[2])
    }
  }
}

function conventional(w: Wall): Mesh[] {
  const angle = Math.atan2(w.to[1] - w.from[1], w.to[0] - w.from[0]),
    c = Math.cos(angle),
    s = Math.sin(angle)
  return w.solids.map((part) => {
    const vertices: XYZ[] = [],
      faces: XYZ[] = []
    for (const z of [part.bottom, part.top]) {
      for (const [u, v] of [
        [part.start, -1],
        [part.end, -1],
        [part.end, 1],
        [part.start, 1],
      ] as const) {
        const offset = (v * w.thickness) / 2
        const slope = u === w.solidStart ? w.mitre?.[0] : u === w.solidEnd ? w.mitre?.[1] : 0
        const x = u - w.start + (slope ?? 0) * offset
        vertices.push([
          w.from[0] + c * x - s * offset,
          w.from[1] + s * x + c * offset,
          z + (w.baseOffset ?? 0),
        ])
      }
    }
    faces.push([0, 1, 2], [0, 2, 3], [4, 5, 6], [4, 6, 7])
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      faces.push([i, j, j + 4], [i, j + 4, i + 4])
    }
    return { vertices, faces }
  })
}

export function swingConflicts(model: Model) {
  const rows: { wall: string; door: string; obstacle: string; height: number }[] = []
  for (const floor of model.floors) {
    const walls = (floor.forms ?? []).filter((g) => g.role === 'wall')
    const cache = new Map<Form | Wall, Mesh[]>()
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
        const local = ([a, b, z]: XYZ): XYZ => [
          (a - x) * c + (b - y) * s,
          ((b - y) * c - (a - x) * s) * (h.swing === 'left' ? 1 : -1),
          z,
        ]
        for (const g of [...walls, ...floor.walls]) {
          if (g === wall) continue
          if (!cache.has(g))
            cache.set(
              g,
              'solids' in g
                ? conventional(g)
                : Array.from({ length: g.detailing?.layers.length ?? 1 }, (_, i) => formMesh(g, i)),
            )
          for (const mesh of cache.get(g)!) {
            const height = sweep(
              mesh,
              local,
              opening.head - h.frame,
              r,
              Math.min(0.045, h.depth) / 2,
            )
            if (height === undefined) continue
            rows.push({
              wall: floor.name + '.' + wall.id,
              door: opening.id,
              obstacle: floor.name + '.' + g.id,
              height,
            })
            break
          }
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
