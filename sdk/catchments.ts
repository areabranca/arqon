import type { Model } from './model.js'
import { formMesh } from './forms.js'
type V = [number, number, number]
type Spec = { id: string; floor: string; mm: number; points: V[]; faces: V[]; outlets: number[] }
type Side = { a: number; b: number; face: number; rate: number }
type State = { origin: V; here: V }
const round = (n: number) => +n.toFixed(9)
const cross = (a: V, b: V, c: V) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
const minus = (p: V, q: V): V => [p[0] - q[0], p[1] - q[1], p[2] - q[2]]
const mix = (p: V, q: V, t: number): V => [
  p[0] + (q[0] - p[0]) * t,
  p[1] + (q[1] - p[1]) * t,
  p[2] + (q[2] - p[2]) * t,
]
const area = (p: State[]) =>
  Math.abs(p.slice(2).reduce((s, c, i) => s + cross(p[0]!.origin, p[i + 1]!.origin, c.origin), 0)) /
  2
const key = (a: number, b: number) => Math.min(a, b) + '/' + Math.max(a, b)
function clip(poly: State[], cost: (p: V) => number) {
  const out: State[] = []
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]!,
      a = cost(p.here),
      b = cost(q.here)
    if (a >= 0) out.push(p)
    if (a >= 0 !== b >= 0) {
      const t = a / (a - b)
      out.push({ origin: mix(p.origin, q.origin, t), here: mix(p.here, q.here, t) })
    }
  })
  return out
}
function build(m: Model, s: Spec, line: number) {
  if (
    !s ||
    typeof s.id !== 'string' ||
    !/^\w{1,48}$/.test(s.id) ||
    !m.floors.some((f) => f.name === s.floor) ||
    !Number.isInteger(s.mm) ||
    s.mm < 1 ||
    s.mm > 1000 ||
    Object.keys(s).some((k) => !['id', 'floor', 'points', 'faces', 'mm', 'outlets'].includes(k))
  )
    throw Error('Check roof fields, floor and vertical thickness')
  const { points, faces, outlets } = s
  const triple = (p: V) =>
    Array.isArray(p) &&
    p.length === 3 &&
    p.every((x) => Number.isSafeInteger(x) && Math.abs(x) <= 1000000)
  if (
    !Array.isArray(points) ||
    points.length > 128 ||
    !points.every(triple) ||
    new Set(points.map((p) => p.slice(0, 2).join())).size !== points.length
  )
    throw Error('Use unique XY vertices in whole mm')
  const valid = (n: number) => Number.isInteger(n) && n >= 0 && n < points.length
  if (
    !Array.isArray(faces) ||
    !faces.length ||
    faces.length > 192 ||
    faces.some((t) => !triple(t) || !t.every(valid)) ||
    new Set(faces.flat()).size !== points.length ||
    !Array.isArray(outlets) ||
    !outlets.every(valid) ||
    new Set(outlets).size !== outlets.length
  )
    throw Error('Check triangle indices, unused vertices and unique outlets')
  const xyz = points.map((p) => p.map((x) => x / 1000) as V)
  const pairs = new Map<string, Side[]>()
  const neighbours = points.map(() => new Set<number>())
  const planes = faces.map((indices, face) => {
    const [i, j, k] = indices,
      a = xyz[i]!,
      b = xyz[j]!,
      c = xyz[k]!
    const det = cross(a, b, c)
    if (det <= 1e-9) throw Error('Use nondegenerate counterclockwise faces')
    const u = minus(b, a),
      v = minus(c, a)
    const dx = (u[2] * v[1] - v[2] * u[1]) / det,
      dy = (v[2] * u[0] - u[2] * v[0]) / det
    const gradient = Math.hypot(dx, dy)
    const sides = indices.map((l, n) => {
      const r = indices[(n + 1) % 3]!,
        p = xyz[l]!,
        q = xyz[r]!
      const rate = (q[0] - p[0]) * dy - (q[1] - p[1]) * dx
      const side = { a: l, b: r, face, rate: Math.abs(rate) < 1e-12 ? 0 : rate }
      const id = key(l, r),
        list = pairs.get(id) ?? []
      if (list.length > 1 || list[0]?.a === l) throw Error('Overlapping or non-manifold faces')
      pairs.set(id, [...list, side])
      neighbours[l]!.add(r)
      neighbours[r]!.add(l)
      return side
    })
    const depth = s.mm / 1000
    const mesh = formMesh({
      id: s.id,
      role: 'roof',
      plane: 'xy',
      shift: [0, 0],
      at: 0,
      depth,
      volume: 0,
      cuts: [],
      boundary: [a, b, c].map(([x, y]) => [x, y]),
    })
    for (const p of mesh.vertices) p[2] += a[2] + dx * (p[0] - a[0]) + dy * (p[1] - a[1]) - depth
    const plan = det / 2
    return {
      face,
      dx,
      dy,
      sides,
      slope: round(gradient * 100),
      planM2: round(plan),
      surfaceM2: round(plan * Math.hypot(1, gradient)),
      mesh,
    }
  })
  // Reject crossings, T-junctions and contained triangles using integer plan coordinates.
  const edges = [...pairs.values()].map(([first, other]) => {
    const { a, b, rate } = first!
    const kind = !other
      ? 'boundary'
      : rate >= 0 && other.rate >= 0 && (rate || other.rate)
        ? 'valley'
        : rate <= 0 && other.rate <= 0 && (rate || other.rate)
          ? points[a]![2] === points[b]![2]
            ? 'ridge'
            : 'hip'
          : 'transfer'
    return { a, b, kind, length: round(Math.hypot(...minus(xyz[a]!, xyz[b]!))) } as const
  })
  for (const [i, { a, b }] of edges.entries()) {
    const p = points[a]!,
      q = points[b]!
    for (const [n, r] of points.entries())
      if (
        n !== a &&
        n !== b &&
        cross(p, q, r) === 0 &&
        (p[0] - r[0]) * (q[0] - r[0]) + (p[1] - r[1]) * (q[1] - r[1]) <= 0
      )
        throw Error('Unsplit edge')
    for (const e of edges.slice(i + 1)) {
      const u = points[e.a]!,
        v = points[e.b]!
      if (cross(p, q, u) * cross(p, q, v) < 0 && cross(u, v, p) * cross(u, v, q) < 0)
        throw Error('Crossing edges')
    }
  }
  for (const f of planes)
    if (points.some((p) => f.sides.every((e) => cross(points[e.a]!, points[e.b]!, p) > 0)))
      throw Error('Nested faces')
  const boundary = new Set(edges.filter((e) => e.kind === 'boundary').flatMap((e) => [e.a, e.b]))
  for (const v of boundary)
    if (edges.filter((e) => e.kind === 'boundary' && (e.a === v || e.b === v)).length !== 2)
      throw Error('Disconnected vertex fan')
  const visited = new Set([0])
  for (const n of visited)
    for (const e of planes[n]!.sides) for (const q of pairs.get(key(e.a, e.b))!) visited.add(q.face)
  if (visited.size !== faces.length) throw Error('Use separate roofs for disconnected faces')
  // A valley terminates at a vertex. Follow the steepest strictly descending incident edge.
  function sink(n: number): string {
    if (outlets.includes(n)) return 'outlet/' + n
    const p = xyz[n]!
    let best = 0,
      next = -1
    for (const j of neighbours[n]!) {
      const [x, y, z] = minus(p, xyz[j]!),
        k = z / Math.hypot(x, y)
      if (k > best || (k === best && j < next)) {
        best = k
        next = j
      }
    }
    return next < 0 ? (boundary.has(n) ? 'open/' : 'pond/') + n : sink(next)
  }
  const regions: {
    face: number
    target: string
    planM2: number
    surfaceM2: number
    polygon: V[]
  }[] = []
  let calls = 0
  function trace(start: number, index: number, poly: State[], depth: number) {
    if (++calls > 8192 || depth > 192) throw Error('Flow subdivision limit exceeded')
    const f = planes[index]!,
      origin = planes[start]!
    const exits = f.sides.filter((e) => e.rate > 0)
    function finish(part: State[], target: string) {
      const plan = area(part)
      if (plan > 1e-11)
        regions.push({
          face: start,
          target,
          planM2: plan,
          surfaceM2: plan * Math.hypot(1, origin.dx, origin.dy),
          polygon: part
            .map((p) => p.origin)
            .filter((p, i, all) => Math.hypot(...minus(p, all[(i + 1) % all.length]!)) > 1e-10),
        })
    }
    if (!exits.length) return finish(poly, 'flat/' + index)
    // Each time-to-edge is affine. Clip the source footprint at the earliest intersection.
    const time = (p: V, e: Side) => cross(xyz[e.a]!, xyz[e.b]!, p) / e.rate
    for (const e of exits) {
      let part = poly
      for (const other of exits)
        if (e !== other) part = clip(part, (p) => time(p, other) - time(p, e))
      if (area(part) < 1e-11) continue
      const adjacent = pairs.get(key(e.a, e.b))!.find((q) => q.face !== index)
      if (!adjacent) {
        finish(part, 'edge/' + key(e.a, e.b))
        continue
      }
      if (adjacent.rate >= 0) {
        const a = xyz[e.a]!,
          b = xyz[e.b]!
        finish(part, a[2] === b[2] ? 'level/' + key(e.a, e.b) : sink(a[2] < b[2] ? e.a : e.b))
      } else
        trace(
          start,
          adjacent.face,
          part.map(({ here: p, origin }) => {
            const t = time(p, e)
            return {
              origin,
              here: [p[0] - t * f.dx, p[1] - t * f.dy, p[2] - t * (f.dx * f.dx + f.dy * f.dy)],
            }
          }),
          depth + 1,
        )
    }
  }
  faces.forEach((indices, i) =>
    trace(
      i,
      i,
      indices.map((n) => ({ origin: xyz[n]!, here: xyz[n]! })),
      0,
    ),
  )
  const total = planes.reduce((s, p) => s + p.planM2, 0)
  if (Math.abs(total - regions.reduce((s, p) => s + p.planM2, 0)) > 1e-6)
    throw Error('Unbalanced catchment areas')
  const targets = new Set([...outlets.map((n) => 'outlet/' + n), ...regions.map((r) => r.target)])
  const basins = [...targets].map((target) => {
    const parts = regions.filter((r) => r.target === target)
    return {
      target,
      planM2: round(parts.reduce((s, p) => s + p.planM2, 0)),
      surfaceM2: round(parts.reduce((s, p) => s + p.surfaceM2, 0)),
    }
  })
  const issues = basins.filter((b) => !b.target.startsWith('outlet/') || !b.planM2)
  const terminals = outlets.map((n) => {
    const [x, y, z] = xyz[n]!
    const mesh = formMesh({
      id: s.id,
      role: 'solid',
      plane: 'xy',
      at: z - 0.03,
      depth: 0.04,
      volume: 0,
      shift: [0, 0],
      boundary: Array.from({ length: 24 }, (_, i) => [
        x + 0.06 * Math.cos((i * Math.PI) / 12),
        y + 0.06 * Math.sin((i * Math.PI) / 12),
      ]),
      cuts: [],
    })
    return { n, mesh }
  })
  return {
    spec: s,
    line,
    planes,
    edges,
    regions,
    basins,
    issues,
    terminals,
    planM2: round(total),
    surfaceM2: round(planes.reduce((s, p) => s + p.surfaceM2, 0)),
    unassignedM2: round(issues.reduce((s, p) => s + p.planM2, 0)),
  }
}
const cache = new WeakMap<Model, ReturnType<typeof build>[]>()
export const catchments = (m: Model) => cache.get(m) ?? []
export function attachCatchments(m: Model, source: string) {
  const result: ReturnType<typeof build>[] = []
  for (const [i, text] of source.split(/\r?\n/).entries()) {
    const match = text.match(/^\s*\/\/\s*@catchment\b(.*)$/)
    if (!match) continue
    try {
      const s: Spec = JSON.parse(match[1]!)
      if (result.length >= 16 || result.some((r) => r.spec.id === s.id))
        throw Error('Use up to 16 unique roofs')
      result.push(build(m, s, i + 1))
    } catch (e) {
      throw Error(
        '@catchment at line ' + (i + 1) + ' · ' + (e instanceof Error ? e.message : String(e)),
      )
    }
  }
  cache.set(m, result)
}
