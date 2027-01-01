import type { Model, ServiceRoute } from './model.js'
type Point = [number, number, number]
type Envelope = { min: Point; max: Point }
type RouteFinding = {
  code:
    | 'wallFit'
    | 'shaftFit'
    | 'shaftAccess'
    | 'structure'
    | 'opening'
    | 'wallCrossing'
    | 'slabCrossing'
    | 'inside'
    | 'cover'
    | 'hostExtent'
  target: string
}
const box = (x: number, y: number, z: number, w: number, d: number, h: number): Envelope => ({
  min: [x, y, z],
  max: [x + w, y + d, z + h],
})
// Conservative segment / expanded box intersection in building coordinates (mm).
function crosses(a: Point, b: Point, e: Envelope, r: number) {
  let lo = 0,
    hi = 1
  for (const i of [0, 1, 2] as const) {
    const delta = b[i] - a[i],
      min = e.min[i] - r,
      max = e.max[i] + r
    if (delta === 0) {
      if (a[i] < min || a[i] > max) return false
      continue
    }
    const u = (min - a[i]) / delta,
      v = (max - a[i]) / delta
    lo = Math.max(lo, Math.min(u, v))
    hi = Math.min(hi, Math.max(u, v))
    if (lo > hi) return false
  }
  return true
}
export function reviewRoute(m: Model, run: ServiceRoute, a: Point, b: Point) {
  const r = run.diameter / 2 + run.clearance
  const findings: RouteFinding[] = []
  const flag = (code: RouteFinding['code'], target: string) => findings.push({ code, target })
  const { mode, host } = run
  if (mode === 'shaft') {
    const s = m.routingMm?.shafts.find((v) => v.id === host)
    if (!s) throw Error('Missing shaft ' + host)
    if (!s.access) flag('shaftAccess', s.id)
    if (
      [a, b].some((p) =>
        ([0, 1, 2] as const).some(
          (i) =>
            p[i] < s.at[i] + (i === 2 ? 0 : r) || p[i] > s.at[i] + s.size[i] - (i === 2 ? 0 : r),
        ),
      )
    )
      flag('shaftFit', s.id)
  }
  if (mode === 'buried' && Math.max(a[2], b[2]) + r > 0) flag('cover', run.id)
  for (const f of m.floors) {
    const z = f.elevation * 1000
    for (const member of f.members ?? []) {
      if (member.kind !== 'beam' && member.kind !== 'column') continue
      const e = box(
        member.x * 1000,
        member.y * 1000,
        z + member.elevation * 1000,
        member.width * 1000,
        member.depth * 1000,
        member.height * 1000,
      )
      if (crosses(a, b, e, r)) flag('structure', f.name + '/' + member.id)
    }
    for (const room of f.rooms) {
      if (room.kind !== 'room') continue
      const bounds = (lo: number, h: number) =>
        box(room.x * 1000, room.y * 1000, lo, room.width * 1000, room.depth * 1000, h)
      const id = f.name + '/' + room.name
      if (mode === 'external' && crosses(a, b, bounds(z, f.height * 1000), r)) flag('inside', id)
      if (f.slab && crosses(a, b, bounds(z - f.slab * 1000, f.slab * 1000), r))
        flag('slabCrossing', id + '/floor')
      if (f.roofThickness && crosses(a, b, bounds(z + f.height * 1000, f.roofThickness * 1000), r))
        flag('slabCrossing', id + '/roof')
    }
    for (const w of f.walls) {
      const key = f.name + '/' + w.id
      const start = w.start * 1000,
        end = w.end * 1000,
        axis = w.axis * 1000,
        t = w.thickness * 1000
      const bottom = z + (w.baseOffset ?? 0) * 1000,
        top = bottom + w.height * 1000
      const envelope = (x: number, l: number, base: number, h: number) =>
        w.alongX ? box(x, axis - t / 2, base, l, t, h) : box(axis - t / 2, x, base, t, l, h)
      if (mode === 'embedded' && host === key) {
        if (
          [a, b].some(
            (p) =>
              Math.abs(p[w.alongX ? 1 : 0] - axis) + r > t / 2 + 1e-6 ||
              p[w.alongX ? 0 : 1] < start + r ||
              p[w.alongX ? 0 : 1] > end - r,
          )
        )
          flag('wallFit', key)
        if (Math.min(a[2], b[2]) < bottom || Math.max(a[2], b[2]) > top) flag('hostExtent', key)
      } else if (crosses(a, b, envelope(start, end - start, bottom, top - bottom), r))
        flag('wallCrossing', key)
      for (const o of w.openings)
        if (
          crosses(
            a,
            b,
            envelope(
              start + 1000 * o.offset,
              o.width * 1000,
              bottom + o.sill * 1000,
              o.height * 1000,
            ),
            r,
          )
        )
          flag('opening', key + '/' + o.id)
    }
  }
  return { ...run, findings }
}
