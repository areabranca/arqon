import { padRing, padZ, type padSides, type XY } from './pad-geometry.js'
import { wallDrain } from './wall-drain.js'
import type { BuildingPad, PadWall } from './model.js'
import type { Point } from './terrain-grid.js'
import type { Mesh } from './grading.js'

type Strip = { s: number; t: number; start: XY; end: XY; plan: Foot[]; extension: boolean }
type Parts = Record<'footing' | 'membrane' | 'drain' | 'gravel' | 'fabric', Mesh[]>
type Construction = {
  footingTopM: number | null
  footingM3: number
  embeddedM3: number
  membraneM2: number
  membraneM3: number
  minCoverM: number | null
  drainM: number
  drainStartM: Point | null
  drainEndM: Point | null
  gravelM3: number
  fabricM2: number
  issues: string[]
}
type Side = ReturnType<typeof padSides>[number]
type Vertex = [number, number, number, number]
type Section = {
  distanceM: number
  insideM: number
  outsideM: number
  bottomM: number
  topM: number
}
type Foot = [number, number] // chainage and perpendicular offset, mm
const eps = 1e-7
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Trim a strip in plan, keeping the positive half of a joint plane.
function trim(plan: Foot[], test: (p: Foot) => number) {
  const out: Foot[] = []
  let a = plan.at(-1)!
  for (const b of plan) {
    const u = test(a),
      v = test(b)
    if ((u > eps && v < -eps) || (v > eps && u < -eps)) {
      const t = u / (u - v)
      out.push([mix(a[0], b[0], t), mix(a[1], b[1], t)])
    }
    if (v >= -eps) out.push(b)
    a = b
  }
  return out
}

// Two linear surfaces over a convex plan. Share vertices at daylight instead
// of emitting collapsed faces. The volume uses the actual trimmed footprint.
function solid(plan: Foot[], point: (p: Foot) => XY, levels: (s: number) => XY) {
  const vertices: Point[] = [],
    faces: Point[] = []
  const bottom: number[] = [],
    top: number[] = [],
    height: number[] = []
  const xy = plan.map(point)
  let volume = 0
  for (const [i, [x, y]] of xy.entries()) {
    const [low, high] = levels(plan[i]![0])
    height.push(high - low)
    const b = vertices.push([x / 1000, y / 1000, low / 1000]) - 1
    bottom.push(b)
    top.push(high - low > eps ? vertices.push([x / 1000, y / 1000, high / 1000]) - 1 : b)
  }
  function face(i: number, j: number, k: number) {
    if (i !== j && j !== k && k !== i) faces.push([i, j, k])
  }
  const [x, y] = xy[0]!
  for (let i = 1; i < plan.length - 1; i++) {
    const [u, v] = xy[i]!,
      [a, b] = xy[i + 1]!
    const area = ((u - x) * (b - y) - (a - x) * (v - y)) / 2
    volume += (area * (height[0]! + height[i]! + height[i + 1]!)) / 3e9
    face(bottom[0]!, bottom[i + 1]!, bottom[i]!)
    face(top[0]!, top[i]!, top[i + 1]!)
  }
  for (let i = 0; i < plan.length; i++) {
    const j = (i + 1) % plan.length
    face(bottom[i]!, bottom[j]!, top[j]!)
    face(bottom[i]!, top[j]!, top[i]!)
  }
  if (volume < 0) for (const f of faces) f.reverse()
  return { mesh: { vertices, faces }, volume: Math.abs(volume) }
}

export function retainingWall(
  pad: BuildingPad,
  w: PadWall,
  bounds: Side[],
  outside: (xy: number[], base: number) => number,
) {
  const ring = padRing(pad),
    n = ring.length
  const i = bounds.findIndex((s) => s.side === w.side),
    side = bounds[i]!
  const a = ring[i]!,
    b = ring[(i + 1) % n]!,
    length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const ux = (b[0] - a[0]) / length,
    uy = (b[1] - a[1]) / length
  const za = padZ(pad, a),
    zb = padZ(pad, b)
  const position = (p: number[]) => (p[0]! - a[0]) * ux + (p[1]! - a[1]) * uy
  const point = ([s, d]: Foot): XY => [a[0] + s * ux + d * side.dx, a[1] + s * uy + d * side.dy]
  const layers: Parts = { footing: [], membrane: [], drain: [], gravel: [], fabric: [] }
  const strips: Strip[] = []
  const wall = {
    layers,
    construction: null as Construction | null,
    ...w,
    pieces: [] as Mesh[],
    profile: [] as Section[],
    lengthM: 0,
    maxHeightM: 0,
    areaM2: 0,
    volumeM3: 0,
    returnLengthM: 0,
  }
  const knots = new Map<number, number>()
  function station(s: number, base: number) {
    if (s >= -eps && s <= length + eps) knots.set(Math.max(0, Math.min(length, s)), base)
  }
  // Section the underlying proposal at all survey and grid boundaries,
  // even where a wall rises above two identical terrain elevations.
  function source(poly: Vertex[]) {
    const hits: XY[] = []
    let p = poly.at(-1)!,
      u = side.distance(p)
    for (const q of poly) {
      const v = side.distance(q)
      if (Math.abs(v) <= eps) hits.push([position(q), q[3]])
      if ((u > eps && v < -eps) || (v > eps && u < -eps)) {
        const t = u / (u - v)
        hits.push([mix(position(p), position(q), t), mix(p[3], q[3], t)])
      }
      p = q
      u = v
    }
    if (hits.length < 2) return
    hits.sort((p, q) => p[0] - q[0])
    const [s, z] = hits[0]!,
      [t, r] = hits.at(-1)!
    if (t - s <= eps || t < 0 || s > length) return
    for (const j of [Math.max(0, s), Math.min(length, t)]) station(j, mix(z, r, (j - s) / (t - s)))
  }
  function trace(poly: Vertex[]) {
    if (!side.continuous)
      for (const p of poly) if (Math.abs(side.distance(p)) <= eps) station(position(p), p[3])
  }
  const joints = [
    { adj: bounds[(i + n - 1) % n]!, other: b },
    { adj: bounds[(i + 1) % n]!, other: a },
  ].filter(({ adj, other }) => adj.distance(other) > eps)
  function piece(s: number, t: number, start: XY, end: XY, extension = false) {
    const h = start[1] - start[0],
      k = end[1] - end[0]
    if (t - s <= eps || Math.max(h, k) <= eps) return
    let plan: Foot[] = [
      [s, 0],
      [t, 0],
      [t, w.thickness],
      [s, w.thickness],
    ]
    // At a reflex corner two outward extrusions share a wedge. Mitre it
    // in proportion to thickness so neither quantity includes it twice.
    if (!extension)
      for (const { adj } of joints)
        plan = trim(
          plan,
          (p) => adj.distance(point(p)) - (p[1] * (adj.wall?.thickness ?? 0)) / w.thickness,
        )
    if (plan.length < 3) return
    const { mesh, volume } = solid(plan, point, (j) => {
      const f = (j - s) / (t - s)
      return [mix(start[0], end[0], f), mix(start[1], end[1], f)]
    })
    if (volume <= 1e-15) return
    if (w.footing || w.membrane || w.drain) strips.push({ s, t, start, end, plan, extension })
    wall.pieces.push(mesh)
    wall.lengthM += (t - s) / 1000
    if (extension) wall.returnLengthM += (t - s) / 1000
    wall.maxHeightM = Math.max(wall.maxHeightM, h / 1000, k / 1000)
    wall.areaM2 += ((t - s) * (h + k)) / 2e6
    wall.volumeM3 += volume
  }
  // Supporting walls can continue past a corner until the slopes meet
  // grade. Keep these automatic returns separate from the finite profile.
  function returns(p: Vertex, q: Vertex, height: (v: Vertex) => number) {
    let s = position(p),
      t = position(q)
    if (t < s) {
      ;[s, t] = [t, s]
      ;[p, q] = [q, p]
    }
    if (t - s <= eps) return
    const levels = (v: number): XY => {
      const f = (v - s) / (t - s),
        z = mix(p[3], q[3], f),
        r = mix(height(p), height(q), f)
      return [Math.min(z, r), Math.max(z, r)]
    }
    if (s < -eps) {
      const j = Math.min(0, t)
      piece(s, j, levels(s), levels(j), true)
    }
    if (t > length + eps) {
      const j = Math.max(length, s)
      piece(j, t, levels(j), levels(t), true)
    }
  }
  function buildDetails() {
    const { footing: f, membrane: m, drain: d } = w
    if (!f && !m && !d) return
    if (!strips.length)
      throw Error('Wall details require a visible grading wall at line ' + pad.line)
    strips.sort((a, b) => a.s - b.s)
    const minToe = strips.reduce((z, p) => Math.min(z, p.start[0], p.end[0]), Infinity)
    const seat = minToe - (f?.embed ?? 0)
    const q: Construction = {
      footingTopM: f ? seat / 1000 : null,
      footingM3: 0,
      embeddedM3: 0,
      membraneM2: 0,
      membraneM3: 0,
      minCoverM: null,
      drainM: 0,
      drainStartM: null,
      drainEndM: null,
      gravelM3: 0,
      fabricM2: 0,
      issues: [],
    }
    wall.construction = q
    const neighbors = [
      { adj: bounds[(i + n - 1) % n]!, other: b },
      { adj: bounds[(i + 1) % n]!, other: a },
    ]
    const strip = (p: Strip, l: number, r: number): Foot[] => [
      [p.s, l],
      [p.t, l],
      [p.t, r],
      [p.s, r],
    ]
    // On each side of the alignment, divide the common corner by the
    // projections of both footings. The same cut drives IFC and quantities.
    for (const p of strips) {
      const { s, t, start, end } = p
      const value = (j: number, k: 0 | 1) => mix(start[k], end[k], (j - s) / (t - s))
      if (f) {
        for (const sign of [-1, 1]) {
          const reach = sign < 0 ? f.inset : f.width - f.inset
          if (!reach) continue
          let plan = strip(p, sign < 0 ? -reach : 0, sign < 0 ? 0 : reach)
          if (!p.extension)
            for (const { adj, other } of neighbors) {
              const otherFoot = adj.wall?.footing
              if (!otherFoot || sign * adj.distance(other) <= eps) continue
              const otherReach = sign < 0 ? otherFoot.inset : otherFoot.width - otherFoot.inset
              if (otherReach)
                plan = trim(
                  plan,
                  (v) => sign * (adj.distance(point(v)) - (v[1] * otherReach) / reach),
                )
            }
          if (plan.length < 3) continue
          const base = solid(plan, point, () => [seat - f.depth, seat])
          if (base.volume > 1e-15) {
            layers.footing.push(base.mesh)
            q.footingM3 += base.volume
          }
        }
        // Keep the exposed height and the buried stem measurable separately.
        if (Math.max(start[0], end[0]) > seat + eps) {
          const stem = solid(p.plan, point, (j) => [seat, value(j, 0)])
          if (stem.volume > 1e-15) {
            wall.pieces.push(stem.mesh)
            q.embeddedM3 += stem.volume
            wall.volumeM3 += stem.volume
            wall.areaM2 += ((t - s) * (start[0] + end[0] - 2 * seat)) / 2e6
          }
        }
      }
      if (m) {
        const sign = m.face === 'outside' ? 1 : -1
        let plan = strip(
          p,
          sign > 0 ? w.thickness : -m.thickness,
          sign > 0 ? w.thickness + m.thickness : 0,
        )
        if (!p.extension)
          for (const { adj, other } of neighbors) {
            if (sign * adj.distance(other) <= eps) continue
            const am = adj.wall?.membrane
            const corner = sign > 0 ? (adj.wall?.thickness ?? 0) : 0
            const ratio = am?.face === m.face ? am.thickness / m.thickness : 0
            plan = trim(
              plan,
              (v) =>
                sign * adj.distance(point(v)) -
                corner -
                (sign * v[1] - (sign > 0 ? w.thickness : 0)) * ratio,
            )
          }
        if (plan.length < 3) continue
        const skin = solid(plan, point, (j) => [f ? seat : value(j, 0), value(j, 1)])
        if (skin.volume > 1e-15) {
          layers.membrane.push(skin.mesh)
          q.membraneM3 += skin.volume
          q.membraneM2 += (skin.volume * 1000) / m.thickness
        }
      }
    }
    const wrongFace = (face: string) =>
      wall.profile.some((v) =>
        face === 'inside' ? v.outsideM > v.insideM + 1e-8 : v.insideM > v.outsideM + 1e-8,
      )
    if (m) {
      if (!layers.membrane.length) throw Error('No room for grading membrane at line ' + pad.line)
      if (wrongFace(m.face)) q.issues.push('membrane-face')
    }
    if (!d) return
    const sign = d.face === 'outside' ? 1 : -1,
      half = d.diameter / 2 + d.gravel
    const offset =
      (sign > 0 ? w.thickness : 0) + sign * ((m?.face === d.face ? m.thickness : 0) + half)
    const k = d.fall / 100,
      scale = Math.hypot(1, k)
    let from = strips[0]!.s,
      to = strips.at(-1)!.t
    // End the straight envelope before an adjoining wall or drain. No
    // coupled bend or hydraulic destination is inferred at a corner.
    for (const { adj, other } of neighbors) {
      if (sign * adj.distance(other) <= eps) continue
      const aw = adj.wall
      const clearance =
        (sign > 0 ? (aw?.thickness ?? 0) : 0) +
        (aw?.membrane?.face === d.face ? aw.membrane.thickness : 0) +
        (aw?.drain?.face === d.face ? aw.drain.diameter + 2 * aw.drain.gravel : 0)
      const rate = sign * (ux * adj.dx + uy * adj.dy)
      const gap =
        sign * adj.distance(point([0, offset])) -
        clearance -
        half * (Math.abs(side.dx * adj.dx + side.dy * adj.dy) + Math.abs((k / scale) * rate))
      if (rate > 0) from = Math.max(from, -gap / rate)
      if (rate < 0) to = Math.min(to, -gap / rate)
    }
    if (to - from < 1) throw Error('No room for grading drain at line ' + pad.line)
    const height = (s: number) => seat + half / scale + (k >= 0 ? to - s : from - s) * k
    const axis = (s: number): Point => {
      const [x, y] = point([s, offset])
      return [x / 1000, y / 1000, height(s) / 1000]
    }
    q.drainStartM = axis(from)
    q.drainEndM = axis(to)
    const run = wallDrain(d, q.drainStartM, q.drainEndM)
    layers.drain.push(run.drain)
    if (run.gravel) layers.gravel.push(run.gravel)
    if (run.fabric) layers.fabric.push(run.fabric)
    q.drainM = run.lengthM
    q.gravelM3 = run.gravelM3
    q.fabricM2 = run.fabricM2
    q.issues.push('outlet')
    if (!d.fall) q.issues.push('fall')
    if (wrongFace(d.face)) q.issues.push('drain-face')
    if (strips.some((p, j) => j > 0 && p.s > strips[j - 1]!.t + eps)) q.issues.push('gap')
  }
  function finish() {
    const samples = [...knots]
      .sort(([s], [t]) => s - t)
      .map(([s, z]) => {
        const inside = mix(za, zb, s / length)
        const outer = side.continuous ? z : outside(point([s, 0]), z)
        const min = w.heights ? mix(w.heights[0], w.heights[1], s / length) : 0
        return { s, inside, outer, min }
      })
    for (let i = 1; i < samples.length; i++) {
      const l = samples[i - 1]!,
        r = samples[i]!
      if (r.s - l.s <= eps) continue
      // The toe switches sides at zero. The crown follows whichever is
      // higher, the retained ground or the minimum height above the toe.
      const cuts = [0, 1]
      for (const sign of [-1, 0, 1]) {
        const u = l.inside - l.outer - sign * l.min,
          v = r.inside - r.outer - sign * r.min
        if (u * v < 0) cuts.push(u / (u - v))
      }
      cuts.sort((a, b) => a - b)
      let last: number | undefined, levels: XY | undefined
      for (const f of cuts) {
        const s = mix(l.s, r.s, f),
          inside = mix(l.inside, r.inside, f),
          outer = mix(l.outer, r.outer, f)
        const low = Math.min(inside, outer),
          high = Math.max(inside, outer, low + mix(l.min, r.min, f))
        if (last !== undefined && levels) piece(last, s, levels, [low, high])
        if (!wall.profile.length || s - wall.profile.at(-1)!.distanceM * 1000 > eps)
          wall.profile.push({
            distanceM: s / 1000,
            insideM: inside / 1000,
            outsideM: outer / 1000,
            bottomM: low / 1000,
            topM: high / 1000,
          })
        last = s
        levels = [low, high]
      }
    }
    buildDetails()
  }
  return { wall, source, trace, returns, finish }
}
