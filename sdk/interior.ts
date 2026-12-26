import type { Ceiling, Floor, Member, Model, PointType, Underfloor } from './model.js'
import { serviceEnvelope } from './services.js'

export interface CeilingRow {
  element: string
  floor: string
  room: string
  material: string | null
  areaM2: number
  /** Finished underside above the floor, in metres. */
  heightM: number
  thicknessMm: number
  /** Free height above the panel, up to the storey height. */
  voidMm: number
  /** Pipes, ducts, boxes and beams that fit above the panel. */
  above: string[]
  /** Runs, boxes, beams and stairs that cut through the panel. */
  crossing: string[]
  /** Lights, detectors and similar points left above the panel. */
  hidden: string[]
  /** Doors and windows of the room that rise above the panel. */
  openings: string[]
}
export interface UnderfloorRow {
  element: string
  floor: string
  room: string
  manifold: string
  material: string | null
  diameterMm: number
  spacingMm: number
  /** Heated zone inside the margins. */
  areaM2: number
  /** Pipe in the zone, with semicircular turns. */
  loopM: number
  /** Both leads to the manifold, measured along x, y and z. */
  leadM: number
  totalM: number
}
export interface ManifoldRow {
  manifold: string
  loops: number
  areaM2: number
  totalM: number
}
export interface InteriorSchedule {
  ceilings: CeilingRow[]
  underfloor: UnderfloorRow[]
  manifolds: ManifoldRow[]
}
type Box = { x: number; y: number; width: number; depth: number }
/** Area shared by a polygon and a rectangle. */
function sharedArea(polygon: [number, number][], b: Box) {
  let points = polygon
  const clip = (axis: 0 | 1, limit: number, sign: 1 | -1) => {
    const inside = (p: [number, number]) => sign * (p[axis] - limit) >= 0
    points = points.flatMap((p, i) => {
      const q = points[(i + 1) % points.length]!
      const out: [number, number][] = inside(p) ? [p] : []
      if (inside(p) !== inside(q)) {
        const t = (limit - p[axis]) / (q[axis] - p[axis])
        out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])])
      }
      return out
    })
  }
  clip(0, b.x, 1)
  clip(0, b.x + b.width, -1)
  clip(1, b.y, 1)
  clip(1, b.y + b.depth, -1)
  return Math.abs(
    points.reduce((n, [x, y], i) => {
      const [u, v] = points[(i + 1) % points.length]!
      return n + (x * v - u * y) / 2
    }, 0),
  )
}
const mm = (v: number) => Math.round(v * 1000)
const metres = (v: number) => Number(v.toFixed(3))
/** Points that work from the visible face of a ceiling. */
const exposed: PointType[] = [
  'light',
  'sensor',
  'access_point',
  'camera',
  'speaker',
  'motion_detector',
  'smoke_detector',
  'heat_detector',
  'siren',
]
function ceilingRow(floor: Floor, above: Floor | undefined, c: Ceiling): CeilingRow {
  const id = (name: string) => floor.name + '.' + name
  const low = mm(c.height),
    high = low + mm(c.thickness)
  const row: CeilingRow = {
    element: id(c.id),
    floor: floor.name,
    room: c.room,
    material: c.materialId ?? null,
    areaM2: c.area,
    heightM: c.height,
    thicknessMm: mm(c.thickness),
    voidMm: mm(floor.height) - high,
    above: [],
    crossing: [],
    hidden: [],
    openings: [],
  }
  for (const m of floor.members ?? []) {
    const outer = serviceEnvelope(m)
    if (sharedArea(c.boundary, outer) < 1e-6) continue
    const bottom = mm(outer.elevation),
      top = bottom + mm(outer.height)
    if (m.kind === 'point') {
      if (bottom >= high && m.pointType && exposed.includes(m.pointType)) row.hidden.push(id(m.id))
    } else if (bottom >= high) row.above.push(id(m.id))
    // Risers and columns pass through every ceiling by design.
    else if (top > low && !m.vertical && m.kind !== 'column') row.crossing.push(id(m.id))
  }
  if (above?.stair && sharedArea(c.boundary, above.stair) >= 1e-6)
    row.crossing.push(above.name + '.' + above.stair.id)
  for (const w of floor.walls)
    if (w.sides.some((s) => s.startsWith(c.room + '.')))
      for (const o of w.openings)
        if (mm(w.baseOffset ?? 0) + mm(o.sill) + mm(o.height) > low) row.openings.push(id(o.id))
  return row
}
/** Flow and return leads from the ends of a loop, at pipe level, then up to the manifold. */
export function loopLeads(u: Underfloor, manifold: Member) {
  const z = u.elevation + u.pipeDiameter / 2
  const x = manifold.x + manifold.width / 2,
    y = manifold.y + manifold.depth / 2
  const lead = ([a, b]: [number, number]): [number, number, number][] => [
    [a, b, z],
    [x, b, z],
    [x, y, z],
    [x, y, manifold.elevation + manifold.height / 2],
  ]
  return [
    { system: 'heating_flow' as const, path: lead(u.path[0]!) },
    { system: 'heating_return' as const, path: lead(u.path.at(-1)!) },
  ]
}
/** Suspended ceilings with their voids, and underfloor loops by manifold. */
export function interiorSchedule(model: Model): InteriorSchedule {
  const ceilings: CeilingRow[] = []
  const underfloor: UnderfloorRow[] = []
  const manifolds = new Map<string, ManifoldRow>()
  model.floors.forEach((floor, i) => {
    for (const c of floor.ceilings ?? []) ceilings.push(ceilingRow(floor, model.floors[i + 1], c))
    for (const u of floor.underfloor ?? []) {
      const source = floor.members?.find((m) => floor.name + '.' + m.id === u.manifold)
      const lead = (source ? loopLeads(u, source) : []).reduce(
        (n, { path }) =>
          n +
          path
            .slice(1)
            .reduce((m, p, i) => m + p.reduce((k, v, j) => k + Math.abs(v - path[i]![j]!), 0), 0),
        0,
      )
      const row: UnderfloorRow = {
        element: floor.name + '.' + u.id,
        floor: floor.name,
        room: u.room,
        manifold: u.manifold,
        material: u.materialId ?? null,
        diameterMm: mm(u.pipeDiameter),
        spacingMm: mm(u.spacing),
        areaM2: u.area,
        loopM: u.length,
        leadM: metres(lead),
        totalM: metres(u.length + lead),
      }
      underfloor.push(row)
      const group = manifolds.get(u.manifold) ?? {
        manifold: u.manifold,
        loops: 0,
        areaM2: 0,
        totalM: 0,
      }
      group.loops++
      group.areaM2 = metres(group.areaM2 + row.areaM2)
      group.totalM = metres(group.totalM + row.totalM)
      manifolds.set(u.manifold, group)
    }
  })
  return { ceilings, underfloor, manifolds: [...manifolds.values()] }
}
