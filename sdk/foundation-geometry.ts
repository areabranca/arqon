import type { FoundationMember, Model, ServiceOpening, Form } from './model.js'
import { formMesh } from './forms.js'
type Point = [number, number, number]
export const axes = { x: [0, 1, 2], y: [1, 0, 2], z: [2, 0, 1] } as const
const planes = { x: 'yz', y: 'xz', z: 'xy' }
export function foundationMesh(
  h: FoundationMember,
  holes: ServiceOpening[],
  part?: 'bore' | 'sleeve',
) {
  const [k, i, j] = axes[h.axis]
  const depth = h.size[k] / 1000,
    x = h.at[i] / 1000,
    y = h.at[j] / 1000,
    w = h.size[i] / 1000,
    d = h.size[j] / 1000
  const circle = (o: ServiceOpening, thickness = 0) =>
    Array.from({ length: 64 }, (_, n) => {
      const angle = (n * Math.PI) / 32,
        r = o.diameter / 2 - thickness
      return [(o.at[0] + Math.cos(angle) * r) / 1000, (o.at[1] + Math.sin(angle) * r) / 1000] as [
        number,
        number,
      ]
    })
  const form: Form = {
    id: h.id,
    role: 'solid',
    plane: planes[h.axis],
    shift: [0, 0],
    at: h.at[k] / 1000,
    depth,
    volume: 0,
    boundary: part
      ? circle(holes[0]!)
      : [
          [x, y],
          [x + w, y],
          [x + w, y + d],
          [x, y + d],
        ],
    cuts:
      part === 'bore'
        ? []
        : holes.map((o) => ({ depth, boundary: circle(o, part === 'sleeve' ? o.sleeve : 0) })),
  }
  return formMesh(form)
}

export interface Crossing {
  system: string
  host: string
  floor: string
  route: string
  opening: string | null
  status: 'missing' | 'misaligned' | 'partial' | 'undersized' | 'fits'
  clearMm: number | null
  faceEnvelope?: { centre: [number, number]; radius: number }
  issues: string[]
}
// Screen a finite segment, allowing for the service envelope. Only a
// complete traversal through both faces can be matched to a circular bore.
export function crossings(m: Model, floor: string, route: string, a: Point, b: Point, r: number) {
  const result: Crossing[] = []
  if (!m.routingMm?.foundations) return result
  const elevation = m.floors.find((f) => f.name === floor)!.elevation
  for (const s of m.routingMm.foundations) {
    const dz = Math.round((elevation - m.floors.find((f) => f.name === s.floor)!.elevation) * 1000)
    const p: Point = [a[0], a[1], a[2] + dz],
      q: Point = [b[0], b[1], b[2] + dz]
    for (const h of s.members) {
      let lo = 0,
        hi = 1
      for (const k of [0, 1, 2] as const) {
        const delta = q[k] - p[k],
          min = h.at[k] - r,
          max = h.at[k] + h.size[k] + r
        if (delta === 0) {
          if (p[k] <= min || p[k] >= max) {
            lo = 2
            break
          }
        } else {
          const t0 = (min - p[k]) / delta,
            t1 = (max - p[k]) / delta
          lo = Math.max(lo, Math.min(t0, t1))
          hi = Math.min(hi, Math.max(t0, t1))
        }
      }
      if (lo >= hi) continue
      const [k, i, j] = axes[h.axis],
        delta = q[k] - p[k]
      const start = h.at[k],
        end = start + h.size[k]
      const full = Math.min(p[k], q[k]) <= start && Math.max(p[k], q[k]) >= end
      const c: Crossing = {
        system: s.id,
        host: h.id,
        floor: s.floor,
        route,
        opening: null,
        status: full ? 'missing' : 'partial',
        clearMm: null,
        issues: ['structureReview'],
      }
      if (full) {
        const outer = (r * Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])) / Math.abs(delta)
        let best: ServiceOpening | undefined
        for (const o of s.openings)
          if (o.host === h.id) {
            const offset = (v: number): [number, number] => [
              p[i] + ((q[i] - p[i]) * (v - p[k])) / delta - o.at[0],
              p[j] + ((q[j] - p[j]) * (v - p[k])) / delta - o.at[1],
            ]
            const first = offset(start),
              last = offset(end)
            const centre = Math.hypot(...first) >= Math.hypot(...last) ? first : last
            const drift = Math.hypot(...centre)
            if (drift >= outer + o.diameter / 2) continue
            const clear = o.diameter / 2 - o.sleeve - drift - outer
            if (c.clearMm === null || clear > c.clearMm) {
              best = o
              c.faceEnvelope = { centre, radius: outer }
              c.clearMm = clear
              c.opening = o.id
              c.status =
                clear >= -1e-6
                  ? 'fits'
                  : o.diameter / 2 - o.sleeve >= outer
                    ? 'misaligned'
                    : 'undersized'
            }
          }
        if (best && !best.sleeve) c.issues.push('missingSleeve')
        if (h.waterproof && !best?.sealed) c.issues.push('sealReview')
      }
      result.push(c)
    }
  }
  return result
}
