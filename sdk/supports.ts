import { bearings } from './bearing.js'
import type { Model, Wall } from './model.js'
import { slabs } from './details.js'

type Point = [number, number]
export type Box = {
  id: string
  kind: 'column' | 'beam' | 'footing' | 'wall'
  x: number
  y: number
  z: number
  width: number
  depth: number
  height: number
}
export type Surface = { id: string; z: number; top: number; ring: Point[]; holes: Point[][] }
type State = 'aligned' | 'transfer' | 'gap' | 'unknown'
const eps = 1e-6
const near = (x: number, y: number) => Math.abs(x - y) < eps
const between = (n: number, a: number, b: number) => n >= a - eps && n <= b + eps
const round = (n: number) => Math.round(n * 1e6) / 1e6
export function footings(source: string) {
  const boxes: Box[] = []
  for (const line of source.split(/\r?\n/)) {
    if (!/^\s*\/\/\s*@footing\b/.test(line)) continue
    const m = line.match(/^\s*\/\/\s*@footing\s+([A-Za-z_]\w*)\s+(\[.*\])\s*$/)
    if (!m || boxes.length >= 512 || boxes.some((b) => b.id === m[1]))
      throw Error('Invalid or duplicate @footing')
    const a = JSON.parse(m[2]!)
    if (
      !Array.isArray(a) ||
      a.length !== 6 ||
      !a.every((n, i) => Number.isFinite(n) && Math.abs(n) <= 100000 && (i < 3 || n > 0))
    )
      throw Error('Expected @footing ID [x,y,z,width,depth,height] in metres')
    const [x, y, z, width, depth, height] = a
    boxes.push({ id: m[1]!, kind: 'footing', x, y, z, width, depth, height })
  }
  return boxes
}
function inside(r: Point[], x: number, y: number) {
  let hit = false
  for (let i = 0; i < r.length; i++) {
    const [a, b] = r[i]!,
      [c, d] = r[(i + 1) % r.length]!
    if (
      between(x, Math.min(a, c), Math.max(a, c)) &&
      between(y, Math.min(b, d), Math.max(b, d)) &&
      Math.abs((x - a) * (d - b) - (y - b) * (c - a)) <= eps * Math.hypot(c - a, d - b)
    )
      return true
    if (b > y !== d > y && x < a + ((c - a) * (y - b)) / (d - b)) hit = !hit
  }
  return hit
}
const covers = (s: Surface, x: number, y: number) =>
  inside(s.ring, x, y) && !s.holes.some((h) => inside(h, x, y))
const contains = (b: Box, x: number, y: number) =>
  between(x, b.x, b.x + b.width) && between(y, b.y, b.y + b.depth)
export function connections(m: Model, pads = footings('')) {
  const members: Box[] = [...pads],
    walls: Box[] = [],
    plates: Surface[] = [],
    roofs: Surface[] = []
  const axes: { id: string; w: Wall; z: number }[] = [],
    skipped: string[] = []
  const base = Math.min(...m.floors.map((f) => f.elevation))
  for (const f of m.floors) {
    const id = (s: string) => f.name + '/' + s
    const rooms = f.rooms.filter((r) => r.kind === 'room')
    const explicit = slabs(f)
    const floors = explicit.length
      ? explicit
      : rooms.map((r) => ({
          id: '@slab/' + r.name,
          thickness: f.slab,
          geometry: { boundary: r.boundary, voids: [] },
        }))
    for (const p of floors)
      if (p.thickness > 0)
        plates.push({
          id: id(p.id),
          z: f.elevation - p.thickness,
          top: f.elevation,
          ring: p.geometry.boundary,
          holes: p.geometry.voids,
        })
    const boundary = f.envelope ?? f.construction?.boundary
    if (f.roofThickness)
      for (const ring of boundary ? [boundary] : rooms.map((r) => r.boundary))
        roofs.push({
          id: id('@roof'),
          ring,
          holes: [],
          z: f.elevation + f.height,
          top: f.elevation + f.height + f.roofThickness,
        })
    for (const a of f.members ?? [])
      if (a.kind === 'column' || a.kind === 'beam')
        members.push({
          id: id(a.id),
          kind: a.kind,
          x: a.x,
          y: a.y,
          z: f.elevation + a.elevation,
          width: a.width,
          depth: a.depth,
          height: a.height,
        })
    for (const g of f.forms ?? []) skipped.push(id(g.id))
    for (const w of f.walls) {
      if (w.mitre || !near(w.from[w.alongX ? 1 : 0], w.to[w.alongX ? 1 : 0])) {
        skipped.push(id(w.id))
        continue
      }
      const z = f.elevation + (w.baseOffset ?? 0),
        edge = w.axis - w.thickness / 2
      axes.push({ id: id(w.id), w, z })
      for (const s of w.solids)
        walls.push({
          id: id(w.id),
          kind: 'wall',
          x: w.alongX ? s.start : edge,
          y: w.alongX ? edge : s.start,
          z: z + s.bottom,
          width: w.alongX ? s.end - s.start : w.thickness,
          depth: w.alongX ? w.thickness : s.end - s.start,
          height: s.top - s.bottom,
        })
    }
  }
  const boxes = [...members, ...walls]
  if ((members.length + axes.length) * (boxes.length + plates.length) > 15000000)
    throw Error('Support study too large')
  function probe(x: number, y: number, z: number) {
    const at = (h: number) =>
      boxes.filter((b) => near(b.z + b.height, h) && contains(b, x, y)).map((b) => b.id)
    const slab = plates.filter((s) => near(s.top, z) && covers(s, x, y))
    const below = [...new Set([...at(z), ...slab.flatMap((s) => at(s.z))])].sort()
    const state: State = below.length
      ? 'aligned'
      : !slab.length
        ? 'gap'
        : near(z, base)
          ? 'unknown'
          : 'transfer'
    return { state, slabs: slab.map((s) => s.id), below }
  }
  const points = members.flatMap((b) => {
    if (b.kind === 'footing') return []
    const dx = b.width >= b.depth ? (b.width - b.depth) / 2 : 0,
      dy = Math.max(0, (b.depth - b.width) / 2)
    return (b.kind === 'beam' ? [-1, 1] : [0]).map((end) => {
      const x = b.x + b.width / 2 + end * dx,
        y = b.y + b.depth / 2 + end * dy
      return { id: b.id, end, x, y, z: b.z, ...probe(x, y, b.z) }
    })
  })
  const spans: {
    id: string
    face: 'base' | 'top'
    x: number
    y: number
    z: number
    dx: number
    dy: number
    state: State
    below: string[]
    slabs: string[]
    above?: string[]
  }[] = []
  const joints: {
    id: string
    other: string
    x: number
    y: number
    z: number
    systems: string[]
    height: number
  }[] = []
  const seen = new Set<string>()
  let work = 0
  for (const { id, w, z } of axes) {
    const point = (t: number): Point => (w.alongX ? [t, w.axis] : [w.axis, t])
    for (const j of w.joints) {
      const other = axes.find((a) => a.id === id.slice(0, id.indexOf('/') + 1) + j.wall)
      if (!other) continue
      const [x, y] = point(w.start + j.offset),
        key = JSON.stringify([[id, other.id].sort(), x, y])
      if (seen.has(key)) continue
      seen.add(key)
      const bottom = Math.max(z, other.z)
      joints.push({
        id,
        other: other.id,
        x,
        y,
        z: bottom,
        height: round(Math.max(0, Math.min(z + w.height, other.z + other.w.height) - bottom)),
        systems: [w.assembly ?? '', other.w.assembly ?? ''],
      })
    }
    for (const face of ['base', 'top'] as const) {
      const h = face === 'base' ? z : z + w.height
      const surfaces =
        face === 'base'
          ? plates.filter((p) => near(p.top, h))
          : [...plates, ...roofs].filter((p) => near(p.z, h))
      const cuts = new Set<number>([w.start, w.end])
      function cut(t: number) {
        if (t > w.start && t < w.end) cuts.add(round(t))
      }
      for (const s of w.solids) {
        cut(s.start)
        cut(s.end)
      }
      for (const s of surfaces)
        for (const ring of [s.ring, ...s.holes])
          for (let i = 0; i < ring.length; i++) {
            const a = ring[i]!,
              b = ring[(i + 1) % ring.length]!,
              k = w.alongX ? 0 : 1,
              l = w.alongX ? 1 : 0
            if (near(a[l], b[l])) {
              if (near(a[l], w.axis)) {
                cut(a[k])
                cut(b[k])
              }
            } else if (between(w.axis, Math.min(a[l], b[l]), Math.max(a[l], b[l])))
              cut(a[k] + ((w.axis - a[l]) * (b[k] - a[k])) / (b[l] - a[l]))
          }
      for (const b of boxes) {
        if (
          face === 'top'
            ? !near(b.z, h)
            : !near(b.z + b.height, h) && !surfaces.some((s) => near(s.z, b.z + b.height))
        )
          continue
        if (w.alongX ? between(w.axis, b.y, b.y + b.depth) : between(w.axis, b.x, b.x + b.width)) {
          cut(w.alongX ? b.x : b.y)
          cut(w.alongX ? b.x + b.width : b.y + b.depth)
        }
      }
      const ts = [...cuts].sort((a, b) => a - b)
      work += ts.length * (boxes.length + plates.length)
      if (work > 15000000) throw Error('Support study too large')
      for (let i = 1; i < ts.length; i++) {
        const a = ts[i - 1]!,
          b = ts[i]!,
          t = (a + b) / 2
        if (
          b - a < eps ||
          !w.solids.some(
            (s) => t >= s.start && t <= s.end && near(face === 'base' ? s.bottom : s.top, h - z),
          )
        )
          continue
        const [x, y] = point(t),
          [u, v] = point(a)
        const above =
          face === 'top'
            ? [
                ...surfaces.filter((s) => covers(s, x, y)),
                ...boxes.filter((s) => near(s.z, h) && contains(s, x, y)),
              ].map((s) => s.id)
            : []
        const data =
          face === 'base'
            ? probe(x, y, h)
            : { state: (above.length ? 'aligned' : 'gap') as State, below: [], slabs: [], above }
        spans.push({
          id,
          face,
          x: u,
          y: v,
          z: h,
          dx: w.alongX ? round(b - a) : 0,
          dy: w.alongX ? 0 : round(b - a),
          ...data,
        })
      }
    }
  }
  return {
    units: 'm',
    scope: 'geometric contacts only',
    members,
    points,
    spans,
    joints,
    skipped,
    bearings: bearings(m, axes, boxes, plates, roofs),
  }
}
