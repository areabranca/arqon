import clip from 'polygon-clipping'
import type { Parcel, XY } from './planning.js'
import { distanceToSegment, measure } from './survey.js'
function clearance(a: XY, b: XY, ring: XY[]) {
  const side = (p: XY, q: XY, r: XY) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  return ring.reduce((d, p, i) => {
    const q = ring[(i + 1) % ring.length]!
    if (side(p, q, a) * side(p, q, b) < 0 && side(a, b, p) * side(a, b, q) < 0) return 0
    return Math.min(
      d,
      distanceToSegment(p, a, b),
      distanceToSegment(a, p, q),
      distanceToSegment(b, p, q),
    )
  }, Infinity)
}
// Circumscribe the circular caps so the displayed inset is conservative.
function buffer(a: XY, b: XY, s: number): XY[] {
  const t = Math.atan2(b[1] - a[1], b[0] - a[0])
  return [b, a].flatMap((q, k) =>
    Array.from({ length: 32 }, (_, i): XY => {
      const angle = t - Math.PI / 2 + k * Math.PI + ((i + 0.5) * Math.PI) / 32
      const radius = s / Math.cos(Math.PI / 64)
      return [
        Number((q[0] + radius * Math.cos(angle)).toFixed(9)),
        Number((q[1] + radius * Math.sin(angle)).toFixed(9)),
      ]
    }),
  )
}
export function concaveSite({ boundary: b, setbacks }: Parcel, rings: XY[][]) {
  const contained = rings.every((r) => measure(clip.difference([r], [b])) < 1e-8)
  const cuts: XY[][][] = []
  const edges = b.map((a, i) => {
    const next = b[(i + 1) % b.length]!,
      minimumM = setbacks[i]!
    if (minimumM) cuts.push([buffer(a, next, minimumM)])
    const actualM = rings.reduce((d, r) => Math.min(d, clearance(a, next, r)), Infinity)
    return { edge: i + 1, minimumM, actualM, within: contained && actualM + 1e-8 >= minimumM }
  })
  const parts = cuts.reduce<XY[][][]>(
    (parts, cut) => (parts.length ? clip.difference(parts, cut) : []),
    [[b]],
  )
  return {
    edges,
    contained,
    envelopes: parts.map((p) => p[0]!.slice(0, -1)),
    envelopeM2: measure(parts),
  }
}
