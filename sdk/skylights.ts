import type { Model } from './model.js'
import { formMesh } from './forms.js'
import { catchments } from './catchments.js'
import { runs } from './membranes.js'

type Ring = [number, number][]
type Spec = {
  id: string
  roof: string
  x: number
  y: number
  width: number
  length: number
  curb: number
  insulation: number
  flashing: number
  open?: boolean
}
export const grossRoof = new WeakMap<object, ReturnType<typeof formMesh>>()
const cache = new WeakMap<Model, ReturnType<typeof build>[]>()
export const skylights = (model: Model) => cache.get(model) ?? []
const round = (v: number) => +v.toFixed(9)
function rectangle(s: Spec, margin: number): Ring {
  const x = (s.x - margin) / 1000,
    y = (s.y - margin) / 1000,
    X = (s.x + s.width + margin) / 1000,
    Y = (s.y + s.length + margin) / 1000
  return [
    [x, y],
    [X, y],
    [X, Y],
    [x, Y],
  ]
}
// A concave room can contain all four corners and still cross the rectangle.
function contains(poly: Ring, r: Ring) {
  const [[x, y], , [X, Y]] = r as [
    [number, number],
    [number, number],
    [number, number],
    [number, number],
  ]
  let inside = false
  for (const [i, [a, b]] of poly.entries()) {
    const [u, v] = poly[(i + 1) % poly.length]!
    if (b > y !== v > y && a + ((y - b) * (u - a)) / (v - b) > x) inside = !inside
    let lo = 0,
      hi = 1
    for (const [start, d, min, max] of [
      [a, u - a, x, X],
      [b, v - b, y, Y],
    ] as const) {
      if (!d) {
        if (start < min || start > max) lo = 2
        continue
      }
      const l = (min - start) / d,
        h = (max - start) / d
      lo = Math.max(lo, Math.min(l, h))
      hi = Math.min(hi, Math.max(l, h))
    }
    if (lo <= hi + 1e-10) return false
  }
  return inside
}
function prism(boundary: Ring, holes: Ring[], at: number, depth: number, dx = 0, dy = 0) {
  const m = formMesh({
    id: 'Light',
    role: 'roof',
    plane: 'xy',
    shift: [0, 0],
    at,
    depth,
    volume: 0,
    boundary,
    cuts: holes.map((boundary) => ({ boundary, depth })),
  })
  for (const p of m.vertices) p[2] += dx * p[0] + dy * p[1]
  return m
}
function build(m: Model, s: Spec, line: number) {
  const fields = ['x', 'y', 'width', 'length', 'curb', 'insulation', 'flashing'] as const
  if (
    !s ||
    typeof s.id !== 'string' ||
    !/^\w{1,40}$/.test(s.id) ||
    typeof s.roof !== 'string' ||
    Object.keys(s).some((k) => !['roof', 'id', 'open', ...fields].includes(k)) ||
    ('open' in s && typeof s.open !== 'boolean') ||
    fields.some((k) => !Number.isSafeInteger(s[k]) || Math.abs(s[k]) > 1000000) ||
    Math.min(s.width, s.length) <= 120 ||
    s.curb < 10 ||
    s.curb > 2000 ||
    s.insulation < 1 ||
    s.flashing < 1
  )
    throw Error(
      'Use an ID, roof and whole mm. Leave space for the 60 mm frame, insulation and flashing',
    )
  const c = catchments(m).find((q) => q.spec.id === s.roof)
  const f = m.floors.find((q) => q.name === (c?.spec.floor ?? s.roof.split('/')[0]))
  if (!f) throw Error('Unknown roof')
  const apron = 50 + s.insulation + 2 + s.flashing,
    footprint = rectangle(s, apron),
    ring = rectangle(s, 0)
  const room = f.rooms.find((r) => r.kind === 'room' && contains(r.boundary, footprint))
  const slab = f.roofThickness ?? 0
  if ((slab && !room) || (!c && (!slab || s.roof !== f.name + '/' + room?.name)))
    throw Error('Keep the flashing within a single roof room or use a catchment ID')
  if (
    runs(m).some((r) => r.floor === f.name && r.role === 'roof') ||
    f.forms?.some((q) => q.role === 'roof') ||
    f.ceilings?.length ||
    catchments(m).some((q) => q.spec.floor === f.name && q !== c)
  )
    throw Error(
      'Separate independent roof membranes, ceilings and other roof systems before cutting',
    )
  const triangle = (i: number): Ring =>
    c!.spec.faces[i]!.map((n) => {
      const [x, y] = c!.spec.points[n]!
      return [x / 1000, y / 1000]
    })
  const p = c?.planes.find((q) => contains(triangle(q.face), footprint))
  if (c && !p)
    throw Error('Keep the full apron inside one face, clear of edges, ridges and valleys')
  if (
    c?.spec.outlets.some((n) => {
      const [x, y] = c.spec.points[n]!
      return (
        Math.hypot(
          Math.max(s.x - apron - x, x - s.x - s.width - apron, 0),
          Math.max(s.y - apron - y, y - s.y - s.length - apron, 0),
        ) <= 60
      )
    })
  )
    throw Error('Flashing intersects a drain')
  const dx = p?.dx ?? 0,
    dy = p?.dy ?? 0
  const a = p ? c!.spec.points[c!.spec.faces[p.face]![0]]! : null
  const top = a ? (a[2] - dx * a[0] - dy * a[1]) / 1000 : f.height + slab
  const depth = c ? c.spec.mm / 1000 : 0
  const z = (x: number, y: number) => top + x * dx + y * dy
  if (Math.min(...footprint.map(([x, y]) => z(x, y))) - depth < f.height + slab - 1e-7)
    throw Error('Roof underside intersects the slab or room')
  const planM2 = (s.width * s.length) / 1e6
  const parts: { kind: string; mesh: ReturnType<typeof formMesh>; color: string }[] = []
  function add(
    kind: string,
    color: string,
    outer: number,
    inner: number | null,
    base: number,
    t: number,
  ) {
    parts.push({
      kind,
      color,
      mesh: prism(
        rectangle(s, outer),
        inner === null ? [] : [rectangle(s, inner)],
        top + base,
        t,
        dx,
        dy,
      ),
    })
  }
  const h = s.curb / 1000,
    b = 50 + s.insulation
  // The shaft has a horizontal base and follows the inclined soffit above.
  if (depth && slab) {
    const base = f.height + slab
    const gap = z(s.x / 1000, s.y / 1000) - depth - base
    if (gap > 1e-7) {
      for (const [kind, color, outer, inner] of [
        ['shaftWall', '#ded4bc', 50, 0],
        ['shaftInsulation', '#e4bc57', b, 50],
      ] as const) {
        const mesh = prism(rectangle(s, outer), [rectangle(s, inner)], base, 1)
        for (const v of mesh.vertices) if (v[2] > base + 0.5) v[2] = z(v[0], v[1]) - depth
        parts.push({ kind, color, mesh })
      }
    }
  }
  add('curb', '#e2c29c', 50, 0, 0, h)
  add('insulation', '#e4bc57', b, 50, 0, h)
  add('upstand', '#27776f', b + 2, b, 0, h)
  add('apron', '#438e88', apron, b + 2, 0, 0.002)
  if (!s.open) {
    add('frame', '#314e5a', b + 2, -60, h, 0.06)
    add('glass', '#8ad2ed', -60, null, h + 0.028, 0.024)
  }
  const host = c ? 'Catchment/' + s.roof + '/plane/' + p!.face : f.name + '.' + room!.name + '.roof'
  return {
    spec: s,
    line,
    floor: f.name,
    room: slab ? room!.name : null,
    host,
    face: p?.face ?? null,
    top,
    dx,
    dy,
    depth,
    slab,
    ring,
    footprint,
    apron,
    parts,
    planM2,
    surfaceM2: round(planM2 * Math.hypot(1, dx, dy)),
    removedM3: round(planM2 * (slab + depth)),
    glassM2: s.open
      ? 0
      : round((((s.width - 120) * (s.length - 120)) / 1e6) * Math.hypot(1, dx, dy)),
    drainage: p ? (p.slope ? 'diversion' : 'ponding') : 'flat',
    targets: [...new Set(c?.regions.filter((r) => r.face === p?.face).map((r) => r.target))],
    voidMesh: prism(ring, [], top - depth - 0.01, depth + 0.02, dx, dy),
  }
}
export function attachSkylights(m: Model, source: string) {
  const list: ReturnType<typeof build>[] = []
  for (const [i, t] of source.split('\n').entries()) {
    const match = t.match(/^\s*\/\/\s*@skylight\b(.*)$/)
    if (!match) continue
    try {
      if (list.length >= 64) throw Error('Maximum 64 openings')
      const row = build(m, JSON.parse(match[1]!), i + 1)
      const s = row.spec
      for (const q of list) {
        if (q.spec.id === s.id) throw Error('Duplicate skylight ID')
        const d = row.apron + q.apron
        if (
          q.floor === row.floor &&
          s.x <= q.spec.x + q.spec.width + d &&
          q.spec.x <= s.x + s.width + d &&
          s.y <= q.spec.y + q.spec.length + d &&
          q.spec.y <= s.y + s.length + d
        )
          throw Error('Overlapping skylight aprons')
      }
      list.push(row)
    } catch (e) {
      throw Error('@skylight at line ' + (i + 1) + ' · ' + String(e))
    }
  }
  cache.set(m, list)
  for (const c of catchments(m))
    for (const p of c.planes) {
      const lights = list.filter((l) => l.spec.roof === c.spec.id && l.face === p.face)
      if (!lights.length) continue
      const boundary: Ring = c.spec.faces[p.face]!.map((n) => {
        const [x, y] = c.spec.points[n]!
        return [x / 1000, y / 1000]
      })
      grossRoof.set(p, p.mesh)
      p.mesh = prism(
        boundary,
        lights.map((l) => l.ring),
        lights[0]!.top - c.spec.mm / 1000,
        c.spec.mm / 1000,
        p.dx,
        p.dy,
      )
    }
}
