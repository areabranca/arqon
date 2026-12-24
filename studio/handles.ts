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
