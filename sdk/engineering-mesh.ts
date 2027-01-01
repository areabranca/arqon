import { isService } from './coordination.js'
import { serviceEnvelope } from './services.js'
import type { Model } from './model.js'
import { alignXY, type Alignment } from './reference.js'

export interface MeshGroup {
  level: number
  kind: string
  ids: string[]
  ends: number[]
  xyz: number[]
  indices: number[]
}
export type V3 = [number, number, number]
type Box = { min: V3; max: V3 }
export type Mesh = Box & { group: MeshGroup; start: number; end: number; id: string }
type Target = Box & { id: string; kind: string; center: V3; half: V3; cos: number; sin: number }
const axes = [0, 1, 2] as const
const mm = (v: number) => Math.round(v * 1000)
const snap = (n: number) => Math.round(n * 1e6) / 1e6
const midpoint = (a: V3, b: V3) => axes.map((i) => snap((a[i] + b[i]) / 2)) as V3
export function alignMesh(
  g: MeshGroup,
  elevationMm: number,
  a: Alignment,
  level: number,
  baseMm: number,
): MeshGroup {
  const xyz = g.xyz.slice()
  // The viewer stores storey-relative X,Z,-Y in mm. Keep vertical offsets even on unmatched levels.
  for (let i = 0; i < xyz.length; i += 3) {
    const [x, y] = alignXY(xyz[i]!, -xyz[i + 2]!, a)
    xyz[i] = x
    xyz[i + 1] = xyz[i + 1]! + elevationMm + a.z - baseMm
    xyz[i + 2] = -y
  }
  return { ...g, level, xyz }
}
function vertex(group: MeshGroup, index: number): V3 {
  const i = group.indices[index]! * 3
  return [group.xyz[i]!, -group.xyz[i + 2]!, group.xyz[i + 1]!]
}
export function meshes(group: MeshGroup) {
  let start = 0
  if (group.ends.length !== group.ids.length || group.ends.at(-1) !== group.indices.length)
    throw Error('Índices IFC incompletos.')
  return group.ids.map((id, i) => {
    const end = group.ends[i]!
    if (!Number.isInteger(end) || end <= start || end % 3) throw Error('Malha IFC incompleta.')
    const min: V3 = [Infinity, Infinity, Infinity],
      max: V3 = [-Infinity, -Infinity, -Infinity]
    for (let j = start; j < end; j++) {
      const v = vertex(group, j)
      for (const k of axes) {
        if (!Number.isFinite(v[k])) throw Error('Coordenadas IFC inválidas.')
        min[k] = Math.min(min[k], v[k])
        max[k] = Math.max(max[k], v[k])
      }
    }
    const mesh = { group, id, min, max, start, end }
    start = end
    return mesh
  })
}
function box(id: string, kind: string, center: V3, half: V3, cos = 1, sin = 0): Target {
  const [x, y, z] = half,
    c = Math.abs(cos),
    s = Math.abs(sin)
  const d: V3 = [c * x + s * y, s * x + c * y, z]
  const min = axes.map((i) => snap(center[i] - d[i])) as V3
  const max = axes.map((i) => snap(center[i] + d[i])) as V3
  return { id, kind, center, half, min, max, cos, sin }
}
export function targets(model: Model) {
  const checks: Target[] = [],
    mapped = new Map<string, Target>(),
    skipped: string[] = []
  for (const floor of model.floors) {
    const prefix = floor.name + '.',
      level = mm(floor.elevation)
    for (const wall of floor.walls) {
      const dx = wall.to[0] - wall.from[0],
        dy = wall.to[1] - wall.from[1],
        length = Math.hypot(dx, dy)
      for (const o of wall.openings) {
        const id = prefix + o.id
        if (!length) {
          skipped.push(id)
          continue
        }
        const c = dx / length,
          s = dy / length,
          offset = mm(o.offset) + mm(o.width) / 2
        checks.push(
          box(
            id,
            o.kind,
            [
              mm(wall.from[0]) + c * offset,
              mm(wall.from[1]) + s * offset,
              level + mm(wall.baseOffset ?? 0) + mm(o.sill) + mm(o.height) / 2,
            ],
            [mm(o.width) / 2, mm(wall.thickness) / 2, mm(o.height) / 2],
            c,
            s,
          ),
        )
      }
    }
    for (const m of floor.members ?? []) {
      const service = isService(m)
      if (!service && !['column', 'beam', 'deck'].includes(m.kind)) continue
      const p = service ? serviceEnvelope(m) : m
      const half: V3 = [mm(p.width) / 2, mm(p.depth) / 2, mm(p.height) / 2]
      const b = box(
        prefix + p.id,
        p.kind,
        [mm(p.x) + half[0], mm(p.y) + half[1], level + mm(p.elevation) + half[2]],
        half,
      )
      if (service) checks.push(b)
      else mapped.set(b.id, b)
    }
    for (const f of floor.forms ?? [])
      if (f.cuts.length || f.detailing?.openings.length) skipped.push(prefix + f.id)
  }
  return { checks, mapped, skipped }
}
export function boundsDelta(a: Box, b: Box) {
  return Math.max(
    ...axes.flatMap((i) => [Math.abs(a.min[i] - b.min[i]), Math.abs(a.max[i] - b.max[i])]),
  )
}
export function overlap(a: Box, b: Box) {
  const min = axes.map((i) => Math.max(a.min[i], b.min[i])) as V3
  const max = axes.map((i) => Math.min(a.max[i], b.max[i])) as V3
  if (axes.some((i) => max[i] <= min[i])) return null
  return {
    centerMm: midpoint(min, max),
    boundsOverlapMm: axes.map((i) => snap(max[i] - min[i])) as V3,
  }
}
// Clip one triangle against the six open faces of the oriented target. Mere touching is excluded.
function clips(poly: V3[], half: V3) {
  for (const i of axes)
    for (const sign of [-1, 1]) {
      const cut = half[i] - 1e-6
      const next: V3[] = []
      let a = poly.at(-1)!
      for (const b of poly) {
        const inside = sign * a[i] <= cut
        if (inside !== sign * b[i] <= cut) {
          const t = (sign * cut - a[i]) / (b[i] - a[i])
          next.push(axes.map((k) => a[k] + t * (b[k] - a[k])) as V3)
        }
        if (sign * b[i] <= cut) next.push(b)
        a = b
      }
      if (!next.length) return false
      poly = next
    }
  return true
}
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export function intersects(m: Mesh, b: Target) {
  const local = (j: number): V3 => {
    const v = vertex(m.group, j),
      x = v[0] - b.center[0],
      y = v[1] - b.center[1]
    return [b.cos * x + b.sin * y, b.cos * y - b.sin * x, v[2] - b.center[2]]
  }
  let angle = 0
  for (let i = m.start; i < m.end; i += 3) {
    const p = local(i),
      q = local(i + 1),
      r = local(i + 2)
    if (clips([p, q, r], b.half)) return 'surface'
    // No surface enters a fully enclosed target. Sum signed solid angles about its centre.
    const det =
      p[0] * (q[1] * r[2] - q[2] * r[1]) +
      p[1] * (q[2] * r[0] - q[0] * r[2]) +
      p[2] * (q[0] * r[1] - q[1] * r[0])
    const u = Math.hypot(...p),
      v = Math.hypot(...q),
      w = Math.hypot(...r)
    angle += 2 * Math.atan2(det, u * v * w + dot(p, q) * w + dot(p, r) * v + dot(q, r) * u)
  }
  if (Math.abs(angle) > 2 * Math.PI) return 'contained'
  if (Math.abs(angle) > 1e-4) return 'uncertain'
  return null
}
