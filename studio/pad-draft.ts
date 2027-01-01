import { padRing, padZ, rectSides, type XY } from '../sdk/pad-geometry.js'
import type { BuildingPad } from '../sdk/model.js'
import type { PadInput } from '../sdk/grading-edit.js'

export type Edge =
  | { kind: 'default' }
  | { kind: 'slope'; cut: number; fill: number }
  | { kind: 'wall'; thickness: number }
export type Draft = {
  id: string
  points: XY[]
  edges: Edge[]
  closed: boolean
  slope: XY
  level: number
  cut: number
  fill: number
}
export function draftFrom(p?: BuildingPad): Draft {
  const points = p ? padRing(p) : []
  const edges = points.map((_, i): Edge => {
    const w = p!.walls.find((w) => w.side === (p!.boundary ? 'edge' + i : rectSides[i]))
    if (w) return { kind: 'wall', thickness: w.thickness }
    const e = p!.edgeSlopes?.find((e) => e.edge === i)
    return e ? { kind: 'slope', cut: e.cut, fill: e.fill } : { kind: 'default' }
  })
  return {
    id: p?.id ?? '',
    points,
    edges,
    closed: !!p,
    level: p?.level ?? 0,
    slope: p?.slope ?? [0, 0],
    cut: p?.cut ?? 2,
    fill: p?.fill ?? 2,
  }
}
export function asInput(d: Draft): PadInput {
  const xs = d.points.map((p) => p[0]),
    ys = d.points.map((p) => p[1])
  const x = Math.min(...xs),
    y = Math.min(...ys)
  return {
    id: d.id,
    boundary: d.points,
    at: [x, y],
    size: [Math.max(...xs) - x, Math.max(...ys) - y],
    level: d.level,
    slope: d.slope,
    cut: d.cut,
    fill: d.fill,
    walls: d.edges.flatMap((e, i) =>
      e.kind === 'wall' ? [{ side: 'edge' + i, thickness: e.thickness }] : [],
    ),
    edgeSlopes: d.edges.flatMap((e, i) =>
      e.kind === 'slope' ? [{ edge: i, cut: e.cut, fill: e.fill }] : [],
    ),
  }
}
export function zAt(d: Draft, p: XY) {
  return padZ({ at: d.points[0] ?? [0, 0], level: d.level, slope: d.slope }, p)
}
export function setZ(d: Draft, i: number, z: number, lock: boolean): Draft {
  const [x, y] = d.points[i]!,
    [a, b] = d.points[0]!
  const dx = x - a,
    dy = y - b
  const diff = z - zAt(d, [x, y])
  // Least change in gradient that reaches the edited level with V1 fixed.
  if (lock && (dx || dy)) {
    const k = (100 * diff) / (dx * dx + dy * dy)
    const clean = (n: number) => Math.round(n * 1e8) / 1e8
    return { ...d, slope: [clean(d.slope[0] + k * dx), clean(d.slope[1] + k * dy)] }
  }
  return { ...d, level: Math.round(d.level + diff) }
}
export function movePoint(d: Draft, i: number, xy: XY): Draft {
  return {
    ...d,
    points: d.points.map((p, j) => (j === i ? xy : p)),
    level: i === 0 ? Math.round(zAt(d, xy)) : d.level,
  }
}
export function insertPoint(d: Draft, i: number, xy: XY): Draft {
  const points = d.points.slice(),
    edges = d.edges.slice()
  points.splice(i, 0, xy)
  edges.splice(i, 0, d.closed ? edges[i - 1]! : { kind: 'default' })
  return { ...d, points, edges }
}
export function removePoint(d: Draft, i: number): Draft {
  const points = d.points.filter((_, k) => k !== i)
  return {
    ...d,
    points,
    edges: d.edges.filter((_, k) => k !== i),
    closed: d.closed && points.length >= 3,
    level: i === 0 && points.length ? Math.round(zAt(d, points[0]!)) : d.level,
  }
}
