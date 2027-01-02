import type { Floor, Opening, Room, Tiling } from './model.js'

type XY = [number, number]
export interface SurfaceOpening {
  id: string
  kind: Opening['kind']
  /** Distance along the finished wall face, in metres. */
  start: number
  end: number
  bottom: number
  top: number
}
export interface SurfaceEdge {
  from: XY
  to: XY
  length: number
  openings: SurfaceOpening[]
}
export interface RoomSurfaces {
  /** Floor area between finished walls, in square metres. */
  area: number
  perimeter: number
  /** One wall face for each side of the room outline, in the same order. */
  edges: SurfaceEdge[]
}
const cross = (a: XY, b: XY) => a[0] * b[1] - a[1] * b[0]
const dot = (a: XY, b: XY) => a[0] * b[0] + a[1] * b[1]
const minus = (a: XY, b: XY): XY => [a[0] - b[0], a[1] - b[1]]
function signedArea(ring: XY[]) {
  return ring.reduce((n, p, i) => n + cross(p, ring[(i + 1) % ring.length]!), 0) / 2
}
/** On an anticlockwise ring the edge runs right to left when seen from inside. */
export function reversedElevation(room: Room) {
  return signedArea(room.boundary) > 0
}
/**
 * Wall faces inside a room. Derived rooms follow wall axes, so each side moves in by half of
 * its wall. Explicit rooms already follow the faces.
 */
export function roomSurfaces(floor: Floor, room: Room): RoomSurfaces {
  const ring = room.boundary
  const turn = Math.sign(signedArea(ring))
  const sides = ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length]!
    const length = Math.hypot(...minus(b, a))
    const along: XY = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
    // Points into the room for either winding.
    const inward: XY = [-along[1] * turn, along[0] * turn]
    let inset = 0
    const walls = floor.walls.filter((w) => {
      const run = minus(w.to, w.from)
      if (Math.abs(cross(along, run)) > 1e-6 * Math.hypot(...run)) return false
      const distance = dot(minus(w.from, a), inward)
      const [u, v] = [dot(minus(w.from, a), along), dot(minus(w.to, a), along)].sort(
        (p, q) => p - q,
      )
      if (Math.min(v!, length) - Math.max(u!, 0) < 0.01) return false
      if (Math.abs(distance) < 0.002) {
        inset = Math.max(inset, w.thickness / 2)
        return true
      }
      return Math.abs(distance + w.thickness / 2) < 0.02
    })
    return { a, along, inward, walls, inset: () => inset }
  })
  const corner = (i: number): XY => {
    const p = sides[(i + sides.length - 1) % sides.length]!,
      q = sides[i]!
    const at = (s: typeof q): XY => [
      s.a[0] + s.inward[0] * s.inset(),
      s.a[1] + s.inward[1] * s.inset(),
    ]
    const k = cross(minus(at(q), at(p)), q.along) / cross(p.along, q.along)
    return [at(p)[0] + p.along[0] * k, at(p)[1] + p.along[1] * k]
  }
  const inner = sides.map((_, i) => corner(i))
  const edges = sides.map(({ a, along, walls }, i): SurfaceEdge => {
    const from = inner[i]!,
      to = inner[(i + 1) % inner.length]!
    const shift = dot(minus(from, a), along)
    const length = Math.max(dot(minus(to, from), along), 0)
    const openings = walls.flatMap((w) => {
      const run = minus(w.to, w.from)
      const size = Math.hypot(...run)
      return w.openings.flatMap((o) => {
        const ends = [o.offset, o.offset + o.width].map(
          (d) =>
            dot(
              minus([w.from[0] + (run[0] * d) / size, w.from[1] + (run[1] * d) / size], a),
              along,
            ) - shift,
        )
        const start = Math.max(Math.min(...ends), 0),
          end = Math.min(Math.max(...ends), length)
        const bottom = (w.baseOffset ?? 0) + o.sill
        return end - start > 1e-6
          ? [{ id: o.id, kind: o.kind, start, end, bottom, top: bottom + o.height }]
          : []
      })
    })
    return { from, to, length, openings }
  })
  return {
    area: Math.abs(signedArea(inner)),
    perimeter: edges.reduce((n, e) => n + e.length, 0),
    edges,
  }
}
/** Keep the directed wall frame for the viewer. Offsets are measured from
 * the left as seen inside the room, independent of boundary winding. */
function finishEdge(edge: SurfaceEdge, t: Tiling, reverse: boolean): SurfaceEdge {
  if (!t.offset && t.width == null) return edge
  const left = t.offset ?? 0
  const right =
    t.width == null || Math.round((left + t.width) * 1000) === Math.round(edge.length * 1000)
      ? edge.length
      : Math.min(edge.length, left + t.width)
  const start = reverse ? edge.length - right : left
  const end = reverse ? edge.length - left : right
  const at = (d: number): XY => [
    edge.from[0] + ((edge.to[0] - edge.from[0]) * d) / edge.length,
    edge.from[1] + ((edge.to[1] - edge.from[1]) * d) / edge.length,
  ]
  const openings = edge.openings
    .map((o) => ({
      ...o,
      start: Math.max(o.start, start) - start,
      end: Math.min(o.end, end) - start,
    }))
    .filter((o) => o.end - o.start > 1e-6)
  return { from: at(start), to: at(end), length: end - start, openings }
}

/** Wall faces covered by one tiling statement. Door and window openings are left out. */
export function tiledSurfaces(floor: Floor, tiling: Tiling) {
  const room = floor.rooms.find((r) => r.name === tiling.room)
  if (!room) return []
  const { edges } = roomSurfaces(floor, room)
  const reverse = reversedElevation(room)
  const top = tiling.base + tiling.height
  return tiling.edges.map((index) => {
    const edge = finishEdge(edges[index]!, tiling, reverse)
    const holes = edge.openings
      .map((o) => ({
        ...o,
        bottom: Math.max(o.bottom, tiling.base),
        top: Math.min(o.top, top),
      }))
      .filter((o) => o.top - o.bottom > 1e-6)
    const area = holes.reduce(
      (n, o) => n - (o.end - o.start) * (o.top - o.bottom),
      edge.length * tiling.height,
    )
    return { index, edge, holes, area: Math.max(area, 0) }
  })
}
