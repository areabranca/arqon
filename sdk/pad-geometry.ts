import earcut from 'earcut'
import type { BuildingPad } from './model.js'

export type XY = [number, number]
type Footprint = Pick<BuildingPad, 'at' | 'size' | 'boundary'>
export function padRing(p: Footprint): XY[] {
  const [x, y] = p.at,
    [w, h] = p.size
  return (
    p.boundary ?? [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ]
  )
}
type Surface = Pick<BuildingPad, 'at' | 'boundary' | 'slope' | 'level' | 'vertexLevels'>
export function padZ(p: Surface, [x, y]: number[]): number {
  if (p.vertexLevels) {
    const i = p.boundary?.findIndex(([u, v]) => x === u && y === v) ?? -1
    if (i >= 0) return p.vertexLevels[i]!
    const xy = [x!, y!]
    const part = facets(p).find((f) => f.cell.every((s) => s.distance(xy) <= 1e-7))
    if (!part) throw Error('Outside the pad boundary')
    return part.height(xy)
  }
  const [u, v] = p.boundary?.[0] ?? p.at
  const [sx, sy] = p.slope ?? [0, 0]
  return p.level + ((x! - u) * sx + (y! - v) * sy) / 100
}
export function signedArea(ring: XY[]) {
  const [x, y] = ring[0] ?? [0, 0]
  return (
    ring.reduce((s, [u, v], i) => {
      const [a, b] = ring[(i + 1) % ring.length]!
      return s + (u - x) * (b - y) - (a - x) * (v - y)
    }, 0) / 2
  )
}
function normals(ring: XY[]) {
  const sign = Math.sign(signedArea(ring))
  return ring.map(([x, y], i): XY => {
    const [u, v] = ring[(i + 1) % ring.length]!
    const length = Math.hypot(u - x, v - y)
    return [(sign * (v - y)) / length, (sign * (x - u)) / length]
  })
}
export function supportingEdges(ring: XY[]) {
  return normals(ring).map(([dx, dy], i) => {
    const [x, y] = ring[i]!
    return ring.every(([u, v]) => (u - x) * dx + (v - y) * dy <= 1e-7)
  })
}
export const rectSides = ['south', 'east', 'north', 'west']
export function padSides(p: Footprint & Pick<BuildingPad, 'walls'>) {
  const ring = padRing(p)
  const supporting = supportingEdges(ring)
  const sides = ring.map((_, i) => (p.boundary ? 'edge' + i : rectSides[i]!))
  const retained = sides.map((side) => p.walls.find((w) => w.side === side))
  return normals(ring).map(([dx, dy], i) => {
    const [x, y] = ring[i]!,
      side = sides[i]!
    const distance = ([a, b]: number[]) => dx * (a! - x) + dy * (b! - y)
    // Only a completely retained supporting line can truncate all slopes.
    // Recesses and partial runs must leave the rest of the pad intact.
    const touches = ring.map((p) => Math.abs(distance(p)) <= 1e-7)
    const continuous =
      !!retained[i] &&
      !!supporting[i] &&
      touches.every((hit, j) => !hit || !touches[(j + 1) % ring.length] || retained[j]) &&
      // Two arms of a U may end on the same line, with open ground between.
      touches.filter((hit, j) => hit && !touches[(j + 1) % ring.length]).length === 1
    return {
      side,
      dx,
      dy,
      wall: retained[i],
      continuous,
      distance,
      // Collinear wall segments share a plane. Assign each profile to
      // the closest finite segment, including extensions to daylight.
      beyond: (a: number, b: number) => {
        const [u, v] = ring[(i + 1) % ring.length]!
        return Math.max(
          0,
          Math.min(x, u) - a,
          a - Math.max(x, u),
          Math.min(y, v) - b,
          b - Math.max(y, v),
        )
      },
    }
  })
}
function directions(list: XY[]) {
  const seen = new Set<string>()
  return list.filter(([x, y]) => {
    const key = Math.round(x * 1e12) + '/' + Math.round(y * 1e12)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
// Slopes are measured in a vertical section perpendicular to the actual edge.
// Subtract the platform's own rise along that normal before measuring the
// envelope relative to its plane.
function run(p: BuildingPad, dx: number, dy: number, ratio: number, sign: number) {
  const [sx, sy] = p.slope ?? [0, 0]
  const rise = 1 / ratio - (sign * (sx * dx + sy * dy)) / 100
  if (rise <= 1e-10) throw Error('Incompatible grading slopes at line ' + p.line)
  return 1 / rise
}
// For a concave pad, offset a union of triangles by the SAME convex polygon.
// Intersect adjacent supporting lines for one unit of relative height.
function offsetKernel(p: BuildingPad, axes: XY[], sign: number) {
  const runs = axes.map(([x, y]) => run(p, x, y, sign === 1 ? p.cut : p.fill, sign))
  const points = axes.map(([x, y], i): XY => {
    const j = (i + 1) % axes.length
    const [a, b] = axes[j]!,
      d = x * b - y * a
    if (d < 1e-12) throw Error('Degenerate grading angles at line ' + p.line)
    return [(runs[i]! * b - y * runs[j]!) / d, (x * runs[j]! - runs[i]! * a) / d]
  })
  if (axes.some(([x, y], i) => points.some(([u, v]) => x * u + y * v > runs[i]! * (1 + 1e-7))))
    throw Error('Incompatible grading slopes at line ' + p.line)
  return (dx: number, dy: number) => Math.max(...points.map(([x, y]) => x * dx + y * dy))
}
// Minkowski addition distributes over union; using the support at the internal
// diagonals prevents the choice of triangulation from creating extra slopes.
export function padCells(p: BuildingPad, bounds: ReturnType<typeof padSides>) {
  const ring = padRing(p)
  if (supportingEdges(ring).every(Boolean))
    return [
      bounds.map((s, i) => {
        const ratios = p.edgeSlopes?.find((e) => e.edge === i) ?? p
        return {
          distance: s.distance,
          cut: s.wall ? 1 : run(p, s.dx, s.dy, ratios.cut, 1),
          fill: s.wall ? 1 : run(p, s.dx, s.dy, ratios.fill, -1),
          vertical: !!s.wall,
        }
      }),
    ]
  const axes = directions(
    normals(ring).flatMap(([x, y]): XY[] => [
      [x, y],
      [-x, -y],
    ]),
  )
  axes.sort(([x, y], [a, b]) => Math.atan2(y, x) - Math.atan2(b, a))
  const cut = offsetKernel(p, axes, 1),
    fill = offsetKernel(p, axes, -1)
  const ids = earcut(ring.flat())
  const cells = []
  let area = 0
  for (let k = 0; k < ids.length; k += 3) {
    const tri = ids.slice(k, k + 3).map((i) => ring[i]!)
    area += Math.abs(signedArea(tri))
    const [u, v] = tri[0]!
    cells.push(
      directions([...axes, ...normals(tri)]).map(([dx, dy]) => {
        const offset = Math.max(...tri.map(([x, y]) => (x - u) * dx + (y - v) * dy))
        return {
          distance: ([x, y]: number[]) => (x! - u) * dx + (y! - v) * dy - offset,
          cut: cut(dx, dy),
          fill: fill(dx, dy),
          vertical: false,
        }
      }),
    )
  }
  if (!cells.length || Math.abs(area - Math.abs(signedArea(ring))) > 1e-6 * Math.max(1, area))
    throw Error('Invalid grading boundary at line ' + p.line)
  return cells
}

// Use a canonical winding and first XY so rotating/reversing the declarations
// cannot flip a diagonal on a non-planar quad. Return original vertex indices.
export function padTriangles(ring: XY[]): [number, number, number][] {
  if (ring.length < 3) return []
  const order = ring.map((_, i) => i)
  if (signedArea(ring) < 0) order.reverse()
  const first = order.reduce((a, b) =>
    ring[a]![0] < ring[b]![0] || (ring[a]![0] === ring[b]![0] && ring[a]![1] < ring[b]![1]) ? a : b,
  )
  order.push(...order.splice(0, order.indexOf(first)))
  const ids = earcut(order.flatMap((i) => ring[i]!)).map((i) => order[i]!)
  const faces: [number, number, number][] = []
  for (let i = 0; i < ids.length; i += 3) faces.push([ids[i]!, ids[i + 1]!, ids[i + 2]!])
  return faces
}
export function padDiagonals(ring: XY[]) {
  const pairs: [number, number][] = []
  // Each shared side occurs in opposite directions on its two triangles.
  for (const face of padTriangles(ring))
    for (const [i, a] of face.entries()) {
      const b = face[(i + 1) % 3]!
      if (b > a + 1 && b - a < ring.length - 1) pairs.push([a, b])
    }
  return pairs
}
export function facets(p: Surface & Partial<Pick<BuildingPad, 'line'>>) {
  const ring = p.boundary ?? []
  const faces = padTriangles(ring)
  let area = 0
  const pieces = faces.map((face) => {
    const tri = face.map((i) => ring[i]!)
    const [[x, y], [u, v], [a, b]] = tri as [XY, XY, XY]
    const det = (u - x) * (b - y) - (a - x) * (v - y)
    if (det <= 0) throw Error('Invalid grading boundary at line ' + p.line)
    area += det / 2
    const [z, r, s] = face.map((i) => p.vertexLevels?.[i] ?? padZ(p, ring[i]!)) as [
      number,
      number,
      number,
    ]
    const gx = ((r - z) * (b - y) - (s - z) * (v - y)) / det,
      gy = ((u - x) * (s - z) - (a - x) * (r - z)) / det
    const height = ([X, Y]: number[]) => z + gx * (X! - x) + gy * (Y! - y)
    const cell = normals(tri).map(([dx, dy], i) => {
      const [a, b] = tri[i]!
      return { distance: ([X, Y]: number[]) => (X! - a) * dx + (Y! - b) * dy }
    })
    return { face, cell, height }
  })
  if (
    faces.length !== ring.length - 2 ||
    Math.abs(area - Math.abs(signedArea(ring))) > 1e-6 * Math.max(1, area)
  )
    throw Error('Invalid grading boundary at line ' + p.line)
  return pieces
}

// Signed upper envelopes. A side has an affine profile along its finite
// length and the specified H/V normal to it. End planes tie the corner
// to the two neighbouring rates. Only the outside of the pad uses these.
export function edgeEnvelopes(p: BuildingPad, bounds: ReturnType<typeof padSides>) {
  const ring = padRing(p)
  const n = ring.length
  const edges = bounds.map(({ wall, distance }, i) => {
    const a = ring[i]!,
      b = ring[(i + 1) % n]!,
      length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const za = p.vertexLevels?.[i] ?? padZ(p, a),
      zb = p.vertexLevels?.[(i + 1) % n] ?? padZ(p, b)
    const along = ([x, y]: number[]) =>
      ((x! - a[0]) * (b[0] - a[0]) + (y! - a[1]) * (b[1] - a[1])) / length
    const ratio = p.edgeSlopes?.find((e) => e.edge === i) ?? p
    return {
      a,
      b,
      za,
      zb,
      along,
      length,
      grade: (zb - za) / length,
      wall,
      distance,
      cut: 1 / ratio.cut,
      fill: 1 / ratio.fill,
    }
  })
  const steep = Math.max(...edges.map((e) => Math.abs(e.grade)))
  const back = 2 * steep + Math.max(...edges.flatMap((e) => [e.cut, e.fill]))
  return edges.flatMap(({ za, zb, along, length, grade, wall, distance }, i) => {
    if (wall) return []
    return ([1, -1] as const).map((sign) => {
      const k = sign === 1 ? 'cut' : 'fill'
      const rate = edges[i]![k]
      const end = (j: number) =>
        Math.max(rate, edges[j]![k]) + Math.abs(grade) + Math.abs(edges[j]!.grade)
      const startRate = end((i + n - 1) % n),
        finishRate = end((i + 1) % n)
      const profile = (q: number[]) => sign * (za + grade * along(q))
      const planes = [
        (q: number[]) => profile(q) + distance(q) * rate,
        (q: number[]) => profile(q) - distance(q) * back,
        (q: number[]) => sign * za - startRate * along(q),
        (q: number[]) => sign * zb + finishRate * (along(q) - length),
      ]
      // No neighbouring envelope may contradict an authored boundary Z.
      // Intersect strict linear inequalities on each segment, including
      // between its endpoints where the active plane can change.
      for (const e of edges) {
        // A retained edge can intentionally have a different outside level.
        if (e.wall) continue
        let lo = 0,
          hi = 1
        for (const plane of planes) {
          const a = plane(e.a) - sign * e.za + 1e-6,
            b = plane(e.b) - sign * e.zb + 1e-6
          if (a >= 0 && b >= 0) {
            hi = 0
            break
          }
          if (a >= 0) lo = Math.max(lo, a / (a - b))
          if (b >= 0) hi = Math.min(hi, a / (a - b))
        }
        if (hi > lo + 1e-10)
          throw Error('Conflicting grading slopes near edge ' + i + ' at line ' + p.line)
      }
      return { sign, planes }
    })
  })
}
