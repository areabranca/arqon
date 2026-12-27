import type { Projection, Point2 } from '../web/view.js'
import type { RoomTarget, RoomValues } from '../sdk/room-edit.js'

export type Handle = 'width' | 'depth' | 'move'
export function point(p: Projection, x: number, y: number) {
  return {
    x: p.origin.x + x * p.east.x + y * p.north.x,
    y: p.origin.y + x * p.east.y + y * p.north.y,
  }
}
export function delta(p: Projection, offset: Point2) {
  const det = p.east.x * p.north.y - p.east.y * p.north.x
  if (Math.abs(det) < 0.001) return
  return {
    x: (offset.x * p.north.y - offset.y * p.north.x) / det,
    y: (offset.y * p.east.x - offset.x * p.east.y) / det,
  }
}
export function resize(target: RoomTarget, handle: Handle, d: Point2, step: number) {
  const changes: Partial<RoomValues> = {}
  const snap = (base: number, n: number) =>
    (Math.round(base * 1000) + Math.round(n / step) * Math.round(step * 1000)) / 1000
  const v = target.values
  if (handle === 'move') {
    if (target.slots.x) changes.x = snap(v.x, d.x)
    if (target.slots.y) changes.y = snap(v.y, d.y)
  } else if (handle === 'width')
    changes.width = snap(v.width, (target.anchor === 'west' ? -1 : 1) * d.x)
  else changes.depth = snap(v.depth, (target.anchor === 'south' ? -1 : 1) * d.y)
  return changes
}
export function preview(target: RoomTarget, changes: Partial<RoomValues>) {
  const v = { ...target.values, ...changes }
  if (target.anchor === 'west') v.x += target.values.width - v.width
  if (target.anchor === 'south') v.y += target.values.depth - v.depth
  return v
}

type XY = [number, number]
// Rank in CSS pixels, but calculate coordinates in floor space. A nearby
// vertex takes priority over an edge, then independent X/Y guides.
export function snapWall(p: Projection, xy: XY, paths: XY[][], radius = 9) {
  const [x, y] = xy,
    cursor = point(p, x, y)
  const distance = ([a, b]: XY) => {
    const q = point(p, a, b)
    return Math.hypot(q.x - cursor.x, q.y - cursor.y)
  }
  let vertex: XY | undefined,
    edge: XY | undefined,
    vDist = radius,
    eDist = radius
  let ax = x,
    ay = y,
    xDist = radius,
    yDist = radius
  for (const path of paths)
    for (let i = 0; i < path.length; i++) {
      const a = path[i]!,
        dv = distance(a)
      if (dv < vDist) {
        vertex = a
        vDist = dv
      }
      const cx = distance([a[0], y]),
        cy = distance([x, a[1]])
      if (cx < xDist) {
        xDist = cx
        ax = a[0]
      }
      if (cy < yDist) {
        yDist = cy
        ay = a[1]
      }
      if (!i) continue
      const b = path[i - 1]!,
        dx = b[0] - a[0],
        dy = b[1] - a[1]
      const t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)
      if (!(t > 0 && t < 1)) continue
      const q: XY = [a[0] + t * dx, a[1] + t * dy],
        d = distance(q)
      if (d < eDist) {
        edge = q
        eDist = d
      }
    }
  if (vertex) return { xy: vertex, mode: 'vertex' }
  if (edge) return { xy: edge, mode: 'wall' }
  return { xy: [ax, ay] as XY, mode: xDist < radius || yDist < radius ? 'axis' : 'grid' }
}
