import type { Member, Model } from './model.js'
import {
  axisRise,
  pipeDiameter,
  runLength,
  serviceDiscipline,
  serviceEnvelope,
  type Discipline,
} from './services.js'

export interface Clash {
  id: string
  floor: string
  structure: string
  service: string
  assignedTo: Discipline
  /** Floor-relative centre of the overlapping envelopes in metres. */
  center: [number, number, number]
  overlap: [number, number, number]
}
export const isService = (m: Member) => m.kind === 'duct' || m.kind === 'pipe' || m.kind === 'box'
const mm = (v: number) => Math.round(v * 1000)
const bounds = (v: number, d: number): [number, number] => [mm(v), mm(v) + mm(d)]
function shared(a: [number, number], b: [number, number]) {
  const start = Math.max(a[0], b[0]),
    end = Math.min(a[1], b[1])
  return { size: (end - start) / 1000, center: (start + end) / 2000 }
}
function footprint(a: Member, b: Member) {
  const x = shared(bounds(a.x, a.width), bounds(b.x, b.width))
  const y = shared(bounds(a.y, a.depth), bounds(b.y, b.depth))
  return x.size > 0 && y.size > 0 ? { x, y } : null
}
function distance(c: number, start: number, size: number) {
  return Math.max(mm(start) - c, c - mm(start) - mm(size), 0)
}
// Compare a straight cylinder against a structural box in cross section. A sloped
// axis moves vertically over the stretch it shares with the box.
function intersectsPipe(p: Member, s: Member) {
  const bare = mm(pipeDiameter(p)) / 2,
    r = bare + mm(p.insulation ?? 0)
  if (p.vertical) {
    const x = distance(mm(p.x) + bare, s.x, s.width),
      y = distance(mm(p.y) + bare, s.y, s.depth)
    return x * x + y * y < r * r
  }
  const lateral = p.alongX
    ? distance(mm(p.y) + bare, s.y, s.depth)
    : distance(mm(p.x) + bare, s.x, s.width)
  const rise = mm(axisRise(p)),
    length = mm(runLength(p)),
    start = mm(p.alongX ? p.x : p.y),
    [from, size] = p.alongX ? [mm(s.x), mm(s.width)] : [mm(s.y), mm(s.depth)]
  const axis = (at: number) =>
    mm(p.elevation) +
    bare +
    Math.max(-rise, 0) +
    (rise * Math.min(Math.max(at - start, 0), length)) / length
  const a = axis(from),
    b = axis(from + size),
    low = mm(s.elevation)
  const vertical = Math.max(low - Math.max(a, b), Math.min(a, b) - low - mm(s.height), 0)
  return lateral * lateral + vertical * vertical < r * r
}
export function findClashes(model: Model): Clash[] {
  const result: Clash[] = []
  for (const floor of model.floors) {
    const members = floor.members ?? []
    const structure = members.filter((m) => !isService(m))
    for (const a of members.filter(isService)) {
      const outer = serviceEnvelope(a)
      for (const b of structure) {
        const xy = footprint(outer, b)
        if (!xy) continue
        const z = shared(bounds(outer.elevation, outer.height), bounds(b.elevation, b.height))
        if (z.size <= 0 || (a.kind === 'pipe' && !intersectsPipe(a, b))) continue
        const { x, y } = xy,
          service = floor.name + '.' + a.id,
          host = floor.name + '.' + b.id
        result.push({
          id: host + '/' + service,
          floor: floor.name,
          structure: host,
          service,
          assignedTo: serviceDiscipline(a),
          center: [x.center, y.center, z.center],
          overlap: [x.size, y.size, z.size],
        })
      }
    }
  }
  return result
}

/** Nearest free elevation for one complete run. Other services use conservative envelopes. */
export function suggestElevation(model: Model, target: string, clearance = 0.1): number | null {
  if (
    !Number.isFinite(clearance) ||
    clearance < 0 ||
    Math.abs(mm(clearance) - clearance * 1000) > 1e-7
  )
    throw Error('Use a nonnegative millimetre clearance.')
  const floor = model.floors.find((f) => target.startsWith(f.name + '.'))
  const members = floor?.members ?? []
  const service = members.find((m) => floor!.name + '.' + m.id === target && isService(m))
  if (!floor || !service) throw Error('Unknown service ' + target)
  const outer = serviceEnvelope(service)
  // Elements joined to this run touch it by design.
  const joined = (m: Member) => {
    const id = floor.name + '.' + m.id
    return (
      service.startsAt === id ||
      service.endsAt === id ||
      m.startsAt === target ||
      m.endsAt === target
    )
  }
  const obstacles = members
    .filter((m) => m !== service && !joined(m))
    .map(serviceEnvelope)
    .filter((m) => footprint(outer, m))
  const margin = mm(clearance),
    height = mm(outer.height),
    wrap = mm(service.elevation) - mm(outer.elevation),
    origin = mm(outer.elevation)
  // Runs already in the ground may stay there. Others remain above the finished floor.
  const lowest = Math.min(origin, 0)
  const ranges = obstacles.map(
    (m) => [mm(m.elevation) - margin - height, mm(m.elevation) + mm(m.height) + margin] as const,
  )
  const candidates = [origin, ...ranges.flat()].sort(
    (a, b) => Math.abs(a - origin) - Math.abs(b - origin) || a - b,
  )
  const best = candidates.find(
    (v) => v >= lowest && v + height <= mm(floor.height) && ranges.every(([a, b]) => v <= a || v >= b),
  )
  return best === undefined ? null : (best + wrap) / 1000
}
