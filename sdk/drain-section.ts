import type { formMesh } from './forms.js'
type Pair = [number, number]
// Half-open triangle cuts keep a single side of seams on the cutting plane.
export function drainSection(
  mesh: ReturnType<typeof formMesh>,
  along: boolean,
  station: number,
  cx: number,
  cy: number,
) {
  const axis = along ? 0 : 1,
    u = along ? 1 : 0
  const point = (v: number) => +(v * 1000).toFixed(6)
  const edges: [Pair, Pair][] = []
  for (const f of mesh.faces) {
    const pts: Pair[] = []
    for (let i = 0; i < 3; i++) {
      const a = mesh.vertices[f[i]!]!,
        b = mesh.vertices[f[(i + 1) % 3]!]!
      if (a[axis] <= station === b[axis] <= station) continue
      const t = (station - a[axis]) / (b[axis] - a[axis])
      pts.push([point(a[u] + t * (b[u] - a[u]) - cx), point(a[2] + t * (b[2] - a[2]) - cy)])
    }
    if (pts.length === 2 && String(pts[0]) !== String(pts[1])) edges.push([pts[0]!, pts[1]!])
  }
  const loops: Pair[][] = []
  while (edges.length) {
    let ring: Pair[] = edges.pop()!
    while (String(ring.at(-1)) !== String(ring[0])) {
      const last = String(ring.at(-1))
      const i = edges.findIndex(([a, b]) => String(a) === last || String(b) === last)
      if (i < 0) break
      const [a, b] = edges.splice(i, 1)[0]!
      ring.push(String(a) === last ? b : a)
    }
    if (String(ring.pop()) !== String(ring[0])) continue
    for (const [index, sign, limit] of [
      [0, 1, 500],
      [0, -1, 500],
      [1, 1, 475],
      [1, -1, 475],
    ] as const) {
      const next: Pair[] = []
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length]!
        const inside = p[index] * sign <= limit
        if (inside) next.push(p)
        if (inside !== q[index] * sign <= limit) {
          const t = (limit * sign - p[index]) / (q[index] - p[index])
          next.push([
            +(p[0] + t * (q[0] - p[0])).toFixed(6),
            +(p[1] + t * (q[1] - p[1])).toFixed(6),
          ])
        }
      })
      ring = next
    }
    ring = ring.filter((p, i) => String(p) !== String(ring[(i + 1) % ring.length]))
    if (
      ring.length >= 3 &&
      Math.abs(
        ring.reduce((s, p, i) => {
          const q = ring[(i + 1) % ring.length]!
          return s + p[0] * q[1] - p[1] * q[0]
        }, 0),
      ) > 1e-6
    )
      loops.push(ring)
  }
  return loops
}
