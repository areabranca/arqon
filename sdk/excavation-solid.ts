import type { Point } from './terrain-grid.js'
import type { Mesh } from './grading.js'

// A convex cell is a list of polygonal faces, wound outwards. All coordinates
// and distances are local metres. Keep coplanar faces on just one side.
export type Cell = Point[][]
export type Plane = { normal: Point; distance: (p: Point) => number }
export const eps = 1e-9
export const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
function scale(p: Point, f: number): Point {
  return [p[0] * f, p[1] * f, p[2] * f]
}
export function plane(p: Point, direction: Point): Plane {
  const normal = scale(direction, 1 / Math.hypot(...direction))
  return { normal, distance: (q) => dot(normal, sub(q, p)) }
}
export function bounds(points: Point[]) {
  let x = Infinity,
    y = Infinity,
    r = -Infinity,
    t = -Infinity
  for (const p of points) {
    x = Math.min(x, p[0])
    y = Math.min(y, p[1])
    r = Math.max(r, p[0])
    t = Math.max(t, p[1])
  }
  return { x, y, r, t }
}
export type Mask = ReturnType<typeof bounds> & { planes: Plane[] }
export const overlaps = (a: ReturnType<typeof bounds>, b: ReturnType<typeof bounds>) =>
  a.r > b.x + eps && a.t > b.y + eps && b.r > a.x + eps && b.t > a.y + eps

// Convert one convex built piece to supporting half spaces. Never pass a
// hollow mesh here: the drain and its gravel share one outer envelope.
export function solidMask(mesh: Mesh): Mask {
  const { vertices, faces } = mesh,
    planes: Plane[] = []
  const center: Point = [0, 0, 0]
  for (const p of vertices) for (const k of [0, 1, 2] as const) center[k] += p[k] / vertices.length
  for (const [i, j, k] of faces) {
    const a = vertices[i]!,
      b = vertices[j]!,
      c = vertices[k]!
    const n = cross(sub(b, a), sub(c, a))
    if (Math.hypot(...n) < 1e-15) continue
    const f = plane(a, dot(n, sub(center, a)) > 0 ? scale(n, -1) : n)
    if (
      !planes.some(
        (g) => Math.hypot(...sub(g.normal, f.normal)) < eps && Math.abs(g.distance(a)) < eps,
      )
    )
      planes.push(f)
  }
  return { ...bounds(vertices), planes }
}
const different = (a: Point, b: Point) => Math.hypot(...sub(a, b)) > eps
export function clip(points: Point[], distance: (p: Point) => number) {
  const poly: Point[] = []
  let a = points.at(-1)!
  for (const b of points) {
    const u = distance(a),
      v = distance(b)
    if ((u > eps && v < -eps) || (v > eps && u < -eps)) {
      const f = u / (u - v)
      poly.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2])])
    }
    if (v <= eps) poly.push(b)
    a = b
  }
  return poly
}
export function prism(top: Point[], bottom: (p: Point) => number): Cell {
  const low = top.map((p): Point => [p[0], p[1], Math.min(p[2], bottom(p))])
  const cell = [top, low.slice().reverse()]
  for (const [i, p] of low.entries()) {
    const j = (i + 1) % low.length
    const side = [p, low[j]!]
    if (different(low[j]!, top[j]!)) side.push(top[j]!)
    if (different(p, top[i]!)) side.push(top[i]!)
    if (side.length > 2) cell.push(side)
  }
  return cell
}
function split(cell: Cell, { normal, distance }: Plane): [Cell, Cell] {
  const inside: Cell = [],
    outside: Cell = [],
    cap: Point[] = []
  for (const face of cell) {
    const a = clip(face, distance),
      b = clip(face, (p) => -distance(p))
    if (a.length >= 3) inside.push(a)
    if (b.length >= 3) outside.push(b)
    for (const p of a)
      if (Math.abs(distance(p)) <= eps && cap.every((q) => different(p, q))) cap.push(p)
  }
  // Order the shared section around a basis whose cross product is normal.
  if (cap.length >= 3) {
    const mid: Point = [0, 0, 0]
    for (const p of cap) for (const k of [0, 1, 2] as const) mid[k] += p[k] / cap.length
    const u = sub(cap[0]!, mid),
      v = cross(normal, u)
    const angle = (p: Point) => Math.atan2(dot(v, sub(p, mid)), dot(u, sub(p, mid)))
    cap.sort((p, q) => angle(p) - angle(q))
    inside.push(cap)
    outside.push(cap.slice().reverse())
  }
  return [inside, outside]
}
// Discard only the common interior. A miss returns the original cell,
// preventing fragment growth along extended planes of distant objects.
export function subtract(cell: Cell, mask: Mask, common?: Mesh): Cell[] {
  let rest = cell
  const keep: Cell[] = []
  for (const p of mask.planes) {
    let inside = false,
      outside = false
    for (const f of rest)
      for (const v of f) {
        const d = p.distance(v)
        if (d < -eps) inside = true
        if (d > eps) outside = true
      }
    if (!inside) return [cell]
    if (!outside) continue
    const [a, b] = split(rest, p)
    rest = a
    keep.push(b)
  }
  if (common) volume(rest, common)
  return keep
}
export function volume(cell: Cell, mesh?: Mesh) {
  const origin = cell[0]![0]!
  let sum = 0
  const indices = new Map<Point, number>()
  function vertex(p: Point) {
    const prev = indices.get(p)
    if (prev !== undefined) return prev
    const index = mesh!.vertices.push(p) - 1
    indices.set(p, index)
    return index
  }
  for (const face of cell) {
    const a = face[0]!
    for (let i = 2; i < face.length; i++) {
      const b = face[i - 1]!,
        c = face[i]!
      const n = cross(sub(b, a), sub(c, a))
      sum += dot(sub(a, origin), n)
      if (mesh && Math.hypot(...n) > 1e-14) mesh.faces.push([vertex(a), vertex(b), vertex(c)])
    }
  }
  return Math.max(0, sum / 6)
}
