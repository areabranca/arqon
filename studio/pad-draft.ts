import { padRing, padZ, rectSides, type XY } from '../sdk/pad-geometry.js'
import type { BuildingPad, PadWall } from '../sdk/model.js'
import type { PadInput } from '../sdk/grading-edit.js'

export type Edge =
  | { kind: 'default' }
  | { kind: 'slope'; cut: number; fill: number }
  | ({ kind: 'wall' } & Omit<PadWall, 'side'>)
export type Draft = {
  id: string
  points: XY[]
  edges: Edge[]
  closed: boolean
  slope: XY
  levels: number[] | null
  level: number
  cut: number
  fill: number
}
export function draftFrom(p?: BuildingPad): Draft {
  const points = p ? padRing(p) : []
  const edges = points.map((_, i): Edge => {
    const w = p!.walls.find((w) => w.side === (p!.boundary ? 'edge' + i : rectSides[i]))
    if (w) {
      const { side: _side, ...spec } = w
      return { kind: 'wall', ...spec }
    }
    const e = p!.edgeSlopes?.find((e) => e.edge === i)
    return e ? { kind: 'slope', cut: e.cut, fill: e.fill } : { kind: 'default' }
  })
  return {
    id: p?.id ?? '',
    points,
    edges,
    closed: !!p,
    levels: p?.vertexLevels?.slice() ?? null,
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
    ...(d.levels
      ? { vertexLevels: d.levels, level: d.levels[0]! }
      : { level: d.level, slope: d.slope }),
    cut: d.cut,
    fill: d.fill,
    walls: d.edges.flatMap((e, i) => {
      if (e.kind !== 'wall') return []
      const { kind: _kind, ...spec } = e
      return [{ side: 'edge' + i, ...spec }]
    }),
    edgeSlopes: d.edges.flatMap((e, i) =>
      e.kind === 'slope' ? [{ edge: i, cut: e.cut, fill: e.fill }] : [],
    ),
  }
}
export function zAt(d: Draft, p: XY) {
  if (d.levels) {
    const i = d.points.indexOf(p)
    return d.levels[i >= 0 ? i : d.points.findIndex(([a, b]) => p[0] === a && p[1] === b)]!
  }
  return padZ({ at: d.points[0] ?? [0, 0], level: d.level, slope: d.slope }, p)
}
export function setLevelMode(d: Draft, independent: boolean): Draft {
  if (independent === !!d.levels) return d
  const levels = independent ? d.points.map((p) => Math.round(zAt(d, p))) : null
  return { ...d, levels, level: d.levels?.[0] ?? d.level }
}
export function setZ(d: Draft, i: number, z: number, lock: boolean): Draft {
  if (d.levels)
    return { ...d, levels: d.levels.map((v, j) => (i === j ? z : v)), level: i === 0 ? z : d.level }
  const [x, y] = d.points[i]!,
    [a, b] = d.points[0]!
  const dx = x - a,
    dy = y - b
  const diff = z - zAt(d, d.points[i]!)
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
    level: !d.levels && i === 0 ? Math.round(zAt(d, xy)) : d.level,
  }
}
export function insertPoint(d: Draft, i: number, xy: XY): Draft {
  const points = d.points.slice(),
    edges = d.edges.slice()
  points.splice(i, 0, xy)
  edges.splice(i, 0, d.closed ? edges[i - 1]! : { kind: 'default' })
  const levels = d.levels?.slice() ?? null
  let z = levels?.[i - 1] ?? d.level
  if (d.closed) {
    const a = d.points[i - 1]!,
      j = i % d.points.length,
      b = d.points[j]!
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    const f = Math.max(
      0,
      Math.min(1, ((xy[0] - a[0]) * dx + (xy[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
    )
    if (levels) z = Math.round(z + f * (levels[j]! - z))
    const e = edges[i]!
    if (e.kind === 'wall' && e.heights) {
      const [start, end] = e.heights,
        mid = Math.round(start + f * (end - start))
      edges[i - 1] = { ...e, heights: [start, mid] }
      edges[i] = { ...e, heights: [mid, end] }
    }
  }
  levels?.splice(i, 0, z)
  return { ...d, points, edges, levels }
}
export function removePoint(d: Draft, i: number): Draft {
  const points = d.points.filter((_, k) => k !== i)
  const edges = d.edges.filter((_, k) => k !== i)
  const before = (i + edges.length - 1) % edges.length
  const left = edges[before],
    right = d.edges[i]
  if (d.closed && left?.kind === 'wall' && right?.kind === 'wall' && left.heights && right.heights)
    edges[before] = { ...left, heights: [left.heights[0], right.heights[1]] }
  return {
    ...d,
    points,
    levels: d.levels?.filter((_, k) => k !== i) ?? null,
    edges,
    closed: d.closed && points.length >= 3,
    level: i === 0 && points.length ? Math.round(zAt(d, points[0]!)) : d.level,
  }
}
