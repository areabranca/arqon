import type { Model } from './model.js'
type Point = [number, number]
type Item = {
  id: string
  room: string
  x: number
  y: number
  width: number
  depth: number
  clearance: number
}
export type Study = {
  entry?: string
  north?: number
  zones?: Record<string, 'private' | 'social' | 'service' | 'circulation'>
  routes?: { id: string; from: string; to: string }[]
  furniture?: Item[]
}
type Door = { id: string; rooms: string[]; point: Point; alongX: boolean; width: number }
const round = (v: number) => Number(v.toFixed(3))
function validate(s: Study) {
  const id = (x: unknown) => typeof x === 'string' && /^[\w.-]{1,128}$/.test(x)
  const list = (a: { id: string }[]) =>
    Array.isArray(a) &&
    a.length <= 100 &&
    a.every((x) => id(x?.id)) &&
    new Set(a.map((x) => x.id)).size === a.length
  if (
    !s ||
    typeof s !== 'object' ||
    Array.isArray(s) ||
    Object.keys(s).some((k) => !['entry', 'north', 'zones', 'routes', 'furniture'].includes(k)) ||
    (s.entry !== undefined && !id(s.entry)) ||
    (s.north !== undefined && (!Number.isFinite(s.north) || s.north < 0 || s.north >= 360)) ||
    (s.zones !== undefined &&
      (!s.zones ||
        typeof s.zones !== 'object' ||
        Array.isArray(s.zones) ||
        Object.entries(s.zones).some(
          ([k, v]) => !id(k) || !['private', 'social', 'service', 'circulation'].includes(v),
        ))) ||
    (s.routes !== undefined &&
      (!list(s.routes) || s.routes.some((x) => !id(x.from) || !id(x.to)))) ||
    (s.furniture !== undefined &&
      (!list(s.furniture) ||
        s.furniture.some(
          (x) =>
            !id(x.room) ||
            ![x.x, x.y, x.width, x.depth, x.clearance].every(Number.isFinite) ||
            x.width <= 0 ||
            x.depth <= 0 ||
            x.clearance < 0,
        )))
  )
    throw Error('Invalid quality study')
}
type Box = { x: number; y: number; width: number; depth: number }
function crosses(a: Point, b: Point, r: Box) {
  let lo = 0,
    hi = 1
  for (const [x, y, min, max] of [
    [a[0], b[0], r.x, r.x + r.width],
    [a[1], b[1], r.y, r.y + r.depth],
  ] as const) {
    if (x === y) {
      if (x <= min || x >= max) return false
      continue
    }
    const u = (min - x) / (y - x),
      v = (max - x) / (y - x)
    lo = Math.max(lo, Math.min(u, v))
    hi = Math.min(hi, Math.max(u, v))
  }
  return lo < hi
}
export function quality(m: Model, s: Study = {}) {
  validate(s)
  const zones = new Map(Object.entries(s.zones ?? {}))
  const spaces = m.floors.flatMap((f) =>
    f.rooms
      .filter((r) => r.kind === 'room')
      .map((r) => {
        const id = f.name + '.' + r.name
        const rectangular = r.boundary.length === 4 && Math.abs(r.area - r.width * r.depth) < 1e-5
        return {
          id,
          floor: f.name,
          zone: zones.get(id) ?? null,
          rectangular,
          boundary: r.boundary,
          area: r.area,
          center: r.centroid,
          x: r.x,
          y: r.y,
          width: r.width,
          depth: r.depth,
          reachable: null as boolean | null,
          windowPercent: 0,
          windows: [] as { id: string; area: number; azimuth: number | null }[],
        }
      }),
  )
  const rooms = new Map(spaces.map((r) => [r.id, r]))
  const adjacency: { wall: string; rooms: string[]; doors: string[] }[] = []
  const doors: Door[] = []
  const unresolved: string[] = []
  for (const f of m.floors)
    for (const w of f.walls) {
      const names = w.sides.map((side) => f.name + '.' + side.slice(0, side.lastIndexOf('.')))
      const ids = names.filter((k) => rooms.has(k))
      const wall = f.name + '.' + w.id
      const dx = w.to[0] - w.from[0],
        dy = w.to[1] - w.from[1],
        length = Math.hypot(dx, dy)
      if (!length || !ids.length || names.length > 2) {
        unresolved.push(wall)
        continue
      }
      const link = { wall, rooms: ids, doors: [] as string[] }
      if (ids.length === 2) adjacency.push(link)
      for (const o of w.openings) {
        const id = f.name + '.' + o.id
        const t = (o.offset + o.width / 2) / length
        const point: Point = [w.from[0] + t * dx, w.from[1] + t * dy]
        if (o.kind === 'door') {
          link.doors.push(id)
          doors.push({ id, rooms: ids, point, width: o.width, alongX: w.alongX })
        } else if (o.kind === 'window' && ids.length === 1) {
          const face = w.sides[names.indexOf(ids[0]!)]!.split('.').pop()!
          const i = ['north', 'east', 'south', 'west'].indexOf(face)
          rooms
            .get(ids[0]!)!
            .windows.push({
              id,
              area: o.width * o.height,
              azimuth: i < 0 || s.north === undefined ? null : (i * 90 - s.north + 360) % 360,
            })
        }
      }
    }
  const exterior = (id?: string) => doors.find((d) => d.id === id && d.rooms.length === 1)
  const entry = exterior(s.entry)
  const graph = new Map(spaces.map((r) => [r.id, [] as Door[]]))
  for (const d of doors) if (d.rooms.length === 2) for (const k of d.rooms) graph.get(k)!.push(d)
  function walk(start: string) {
    const prev = new Map<string, { room: string; door: Door }>()
    const seen = new Set([start])
    for (const k of seen)
      for (const door of graph.get(k) ?? []) {
        for (const next of door.rooms)
          if (!seen.has(next)) {
            seen.add(next)
            prev.set(next, { room: k, door })
          }
      }
    return (target: string) => {
      if (!seen.has(target)) return null
      const path = [target],
        via: Door[] = []
      while (path[0] !== start) {
        const p = prev.get(path[0]!)!
        via.unshift(p.door)
        path.unshift(p.room)
      }
      return { path, via, measured: path.every((k) => rooms.get(k)!.rectangular) }
    }
  }
  const visit = entry ? walk(entry.rooms[0]!) : null
  const sightlines: { room: string; through: string[]; points: Point[] }[] = []
  for (const r of spaces) {
    r.windowPercent = round((100 * r.windows.reduce((v, o) => v + o.area, 0)) / r.area)
    if (!entry || !visit || r.floor !== rooms.get(entry.rooms[0]!)!.floor) continue
    const trip = visit(r.id)
    r.reachable = !!trip
    if (r.zone !== 'private' || !trip?.measured || !trip.via.length) continue
    // Test one ray through open thresholds, in traversal order.
    const a = entry.point,
      b = trip.via.at(-1)!.point
    let previous = 0
    if (
      trip.via.every((d) => {
        const i = d.alongX ? 1 : 0,
          j = d.alongX ? 0 : 1
        const t = (d.point[i] - a[i]) / (b[i] - a[i])
        if (
          !(t > previous && t <= 1 && Math.abs(a[j] + t * (b[j] - a[j]) - d.point[j]) < d.width / 2)
        )
          return false
        previous = t
        return true
      })
    )
      sightlines.push({ room: r.id, through: trip.via.map((d) => d.id), points: [a, b] })
  }
  const furniture = (s.furniture ?? []).map((item) => {
    const r = rooms.get(item.room),
      c = item.clearance
    const body = {
      x: (r?.x ?? 0) + item.x,
      y: (r?.y ?? 0) + item.y,
      width: item.width,
      depth: item.depth,
    }
    const use = {
      x: body.x - c,
      y: body.y - c,
      width: item.width + 2 * c,
      depth: item.depth + 2 * c,
    }
    const fits = (b: Box) =>
      r?.rectangular
        ? b.x >= r.x - 1e-7 &&
          b.y >= r.y - 1e-7 &&
          b.x + b.width <= r.x + r.width + 1e-7 &&
          b.y + b.depth <= r.y + r.depth + 1e-7
        : null
    return {
      id: item.id,
      room: item.room,
      body,
      use,
      fits: fits(body),
      clear: fits(use),
      conflicts: [] as string[],
    }
  })
  for (const a of furniture)
    for (const b of furniture) {
      const x = a.use,
        y = b.body
      if (
        a !== b &&
        a.room === b.room &&
        a.clear !== null &&
        x.x < y.x + y.width &&
        x.x + x.width > y.x &&
        x.y < y.y + y.depth &&
        x.y + x.depth > y.y
      ) {
        a.conflicts.push(b.id)
        a.clear = false
      }
    }
  const routes = (s.routes ?? []).map((req) => {
    const origin = exterior(req.from)
    const start = origin?.rooms[0] ?? req.from
    const dest = rooms.get(req.to),
      src = rooms.get(start)
    if (!src || !dest || src.floor !== dest.floor) return { ...req, status: 'unknown' as const }
    const trip = walk(start)(req.to)
    if (!trip) return { ...req, status: 'disconnected' as const }
    const { path, via, measured } = trip
    const steps = origin ? [origin, ...via] : via
    const points: Point[] = origin ? [origin.point] : []
    path.forEach((k, i) => {
      points.push(rooms.get(k)!.center)
      if (via[i]) points.push(via[i]!.point)
    })
    const conflicts = measured
      ? furniture
          .filter(
            (a) =>
              path.includes(a.room) &&
              points.some((p, i) => i > 0 && crosses(points[i - 1]!, p, a.use)),
          )
          .map((a) => a.id)
      : null
    return {
      ...req,
      status: 'connected' as const,
      path,
      doors: steps.map((d) => d.id),
      floor: src.floor,
      points: measured ? points : [],
      distanceM: measured
        ? round(
            points.reduce(
              (sum, p, i) =>
                i ? sum + Math.hypot(p[0] - points[i - 1]![0], p[1] - points[i - 1]![1]) : sum,
              0,
            ),
          )
        : null,
      minOpeningM: steps.length ? Math.min(...steps.map((d) => d.width)) : null,
      conflicts,
      privateTransit: path.slice(origin ? 0 : 1, -1).filter((k) => zones.get(k) === 'private'),
    }
  })
  const area = spaces.reduce((v, r) => v + r.area, 0)
  const circulation = round(
    spaces.filter((r) => r.zone === 'circulation').reduce((v, r) => v + r.area, 0),
  )
  return {
    spaces,
    adjacency,
    doors,
    routes,
    furniture,
    unresolved,
    sightlines,
    missingZones: [...zones.keys()].filter((k) => !rooms.has(k)),
    entry: entry?.id ?? null,
    circulationM2: circulation,
    circulationPercent:
      area && spaces.every((r) => r.zone) ? round((100 * circulation) / area) : null,
    privacyReview: doors
      .filter(
        (d) =>
          d.rooms.some((k) => zones.get(k) === 'private') &&
          (d.rooms.some((k) => zones.get(k) === 'social') || d.id === entry?.id),
      )
      .map((d) => d.id),
  }
}
