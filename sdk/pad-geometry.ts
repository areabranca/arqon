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
export function padZ(
  p: Pick<BuildingPad, 'at' | 'boundary' | 'slope' | 'level'>,
  [x, y]: number[],
) {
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
  return normals(ring).map(([dx, dy], i) => {
    const [x, y] = ring[i]!,
      side = p.boundary ? 'edge' + i : rectSides[i]!
    return {
      side,
      dx,
      dy,
      wall: p.walls.find((w) => w.side === side),
      distance: ([a, b]: number[]) => dx * (a! - x) + dy * (b! - y),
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
