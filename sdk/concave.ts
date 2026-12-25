import clip from 'polygon-clipping'
import type { Parcel, XY } from './planning.js'
import { distanceToSegment, measure } from './survey.js'
type Rect = [number, number, number, number]
function corners([x, y, X, Y]: Rect): XY[] {
  return [
    [x, y],
    [X, y],
    [X, Y],
    [x, Y],
  ]
}
function clearance(a: XY, b: XY, r: Rect) {
  const [x, y, X, Y] = r
  const gap = ([u, v]: XY) => Math.hypot(Math.max(x - u, 0, u - X), Math.max(y - v, 0, v - Y))
  // Intersect segment parameter intervals with the two coordinate slabs.
  let lo = 0,
    hi = 1
  for (const i of [0, 1] as const) {
    const delta = b[i] - a[i]
    if (delta === 0) {
      if (a[i] < r[i] || a[i] > r[i + 2]!) hi = -1
      continue
    }
    const u = (r[i] - a[i]) / delta,
      v = (r[i + 2]! - a[i]) / delta
    lo = Math.max(lo, Math.min(u, v))
    hi = Math.min(hi, Math.max(u, v))
  }
  return lo <= hi
    ? 0
    : Math.min(gap(a), gap(b), ...corners(r).map((q) => distanceToSegment(q, a, b)))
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
export function concaveSite({ boundary: b, setbacks }: Parcel, rects: Rect[]) {
  const contained = rects.every((r) => measure(clip.difference([corners(r)], [b])) < 1e-8)
  const cuts: XY[][][] = []
  const edges = b.map((a, i) => {
    const next = b[(i + 1) % b.length]!,
      minimumM = setbacks[i]!
    if (minimumM) cuts.push([buffer(a, next, minimumM)])
    const actualM = rects.reduce((d, r) => Math.min(d, clearance(a, next, r)), Infinity)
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
