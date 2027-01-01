import type { Model } from './model.js'
import { grading, levelShift, surveyedProposal, type Point } from './terrain-grid.js'
import type { Mesh } from './grading.js'
import { padRing } from './pad-geometry.js'
import { linerFace } from './perimeter.js'
import { wallDrain } from './wall-drain.js'
import {
  bounds,
  clip,
  dot,
  eps,
  overlaps,
  plane,
  prism,
  solidMask,
  sub,
  subtract,
  volume,
  type Mask,
  type Cell,
} from './excavation-solid.js'

type Cut = Mask & {
  kind: 'footing' | 'trench'
  id: string
  planM2: number
  surveyedM2: number
  grossM3: number
  bottom: (p: Point) => number
}
const empty = (): Mesh => ({ vertices: [], faces: [] })
function area(face: Point[]) {
  let sum = 0
  for (let i = 2; i < face.length; i++) {
    const a = sub(face[i - 1]!, face[0]!),
      b = sub(face[i]!, face[0]!)
    sum += (a[0] * b[1] - a[1] * b[0]) / 2
  }
  return sum
}

// Temporary vertical excavations relative to the *finished* proposal.
// Requests are not terrain interventions: no mutation of survey or grading.
function compute(m: Model) {
  const grid = m.routingMm!.terrain!
  const [foot, trench, extra] = (grid.excavation ?? [0, 0, 0]).map((v) => v / 1000) as Point
  const cuts: Cut[] = [],
    built: Mask[] = []
  function run(
    id: string,
    kind: Cut['kind'],
    a: Point,
    u: Point,
    start: number,
    end: number,
    left: number,
    right: number,
    slope = 0,
  ) {
    const space = kind === 'footing' ? foot : trench
    const v: Point = [-u[1], u[0], 0]
    const point = (s: number, t: number): Point => [
      a[0] + u[0] * s + v[0] * t,
      a[1] + u[1] * s + v[1] * t,
      a[2] - extra + s * slope,
    ]
    const p = point(start - space, left - space),
      q = point(end + space, right + space)
    const bottom = (b: Point) => p[2] + slope * dot(sub(b, p), u)
    cuts.push({
      id,
      kind,
      bottom,
      grossM3: 0,
      surveyedM2: 0,
      planM2: (end - start + 2 * space) * (right - left + 2 * space),
      ...bounds([p, q, point(start - space, right + space), point(end + space, left - space)]),
      planes: [
        plane(p, [-u[0], -u[1], 0]),
        plane(q, u),
        plane(p, [-v[0], -v[1], 0]),
        plane(q, v),
        plane(p, [u[0] * slope, u[1] * slope, -1]),
      ],
    })
  }
  function drain(id: string, a: Point, b: Point, d: { diameter: number; gravel: number }) {
    const [x, y, z] = sub(b, a),
      length = Math.hypot(x, y)
    const half = (d.diameter / 2 + d.gravel) / 1000
    if (length < eps) {
      // A vertical riser has a square working pit and no horizontal fall.
      const low = Math.min(a[2], b[2]),
        high = Math.max(a[2], b[2])
      const p: Point = [a[0] - half, a[1] - half, low]
      run(id, 'trench', p, [1, 0, 0], 0, 2 * half, 0, 2 * half)
      box(p, [half * 2, half * 2, high - low])
      return
    }
    const slope = z / length,
      scale = Math.hypot(1, slope)
    const end = (half * Math.abs(slope)) / scale
    // Include both oblique end caps. The base is tangent to the underside
    // of the tilted sweep, with the same longitudinal gradient as the axis.
    run(
      id,
      'trench',
      [a[0], a[1], a[2] - half * scale],
      [x / length, y / length, 0],
      -end,
      length + end,
      -half,
      half,
      slope,
    )
    built.push(
      solidMask(wallDrain({ ...d, face: 'outside', fall: 0, fabric: false }, a, b).envelope),
    )
  }
  function box(a: Point, size: Point) {
    const b = a.map((v, k) => v + size[k]!) as Point
    built.push({
      ...bounds([a, b]),
      planes: [
        plane(a, [-1, 0, 0]),
        plane(a, [0, -1, 0]),
        plane(a, [0, 0, -1]),
        plane(b, [1, 0, 0]),
        plane(b, [0, 1, 0]),
        plane(b, [0, 0, 1]),
      ],
    })
  }
  for (const { pad, walls, bounds: sides } of grading(grid)?.pads ?? []) {
    const ring = padRing(pad)
    for (const w of walls) {
      const id = 'Pad/' + pad.id + '/' + w.side
      for (const piece of [...w.pieces, ...w.layers.footing, ...w.layers.membrane])
        built.push(solidMask(piece))
      const q = w.construction
      if (w.footing && q?.footingTopM != null) {
        const i = sides.findIndex((s) => s.side === w.side),
          s = sides[i]!
        const [x, y] = ring[i]!,
          [r, t] = ring[(i + 1) % ring.length]!
        const len = Math.hypot(r - x, t - y)
        const a: Point = [x / 1000, y / 1000, q.footingTopM - w.footing.depth / 1000]
        const u: Point = [(r - x) / len, (t - y) / len, 0]
        const sign = Math.sign(-u[1] * s.dx + u[0] * s.dy)
        const offsets = [
          (-w.footing.inset * sign) / 1000,
          ((w.footing.width - w.footing.inset) * sign) / 1000,
        ]
        // Reunite the sections of a continuous pour before adding end
        // clearance. Leave genuine gaps between disconnected returns.
        const spans = w.layers.footing
          .map((piece) => {
            const stations = piece.vertices.map((p) => dot(sub(p, a), u))
            return { start: Math.min(...stations), end: Math.max(...stations) }
          })
          .sort((p, q) => p.start - q.start)
        const merged: typeof spans = []
        for (const span of spans) {
          const prev = merged.at(-1)
          if (prev && span.start <= prev.end + eps) prev.end = Math.max(prev.end, span.end)
          else merged.push(span)
        }
        for (const { start, end } of merged)
          run(id, 'footing', a, u, start, end, Math.min(...offsets), Math.max(...offsets))
      }
      if (w.drain && q?.drainStartM && q.drainEndM) drain(id, q.drainStartM, q.drainEndM, w.drain)
    }
  }
  for (const f of m.routingMm?.foundations ?? []) {
    const dz = levelShift(m, f.floor, grid.floor)
    const local = ([x, y, z]: Point): Point => [x / 1000, y / 1000, (z + dz) / 1000]
    for (const h of f.members) {
      const a = local(h.at),
        size = h.size.map((v) => v / 1000) as Point
      box(a, size)
      if (h.kind === 'strip' || h.kind === 'pad')
        run('Foundation/' + f.id + '/' + h.id, 'footing', a, [1, 0, 0], 0, size[0], 0, size[1])
    }
    for (const liner of f.liners ?? []) {
      const host = f.members.find((h) => h.id === liner.host)!
      const { skin } = linerFace(host, liner)
      box(local(skin.at), skin.size.map((v) => v / 1000) as Point)
    }
    for (const d of f.perimeter ?? [])
      for (let i = 1; i < d.path.length; i++)
        drain(
          'Perimeter/' + f.id + '/' + d.id + '/' + i,
          local(d.path[i - 1]!),
          local(d.path[i]!),
          d,
        )
  }
  if (!cuts.length) return null
  const mesh = surveyedProposal(grid)
  const triangles = mesh.faces.map(([i, j, k]) => {
    const triangle = [mesh.vertices[i]!, mesh.vertices[j]!, mesh.vertices[k]!]
    return { triangle, extent: bounds(triangle) }
  })
  const excavation = empty(),
    backfill = empty(),
    shared = empty()
  let footingM3 = 0,
    trenchM3 = 0,
    excavationM3 = 0,
    backfillM3 = 0,
    overlapM3 = 0
  // Each terrain face is affine. Clip to the actual surveyed ground,
  // then remove earlier requests in 3D, even when two bottoms cross.
  const prior: Cut[] = []
  function difference(input: Cell[], masks: Mask[], common?: Mesh) {
    let cells = input
    for (const mask of masks) {
      cells = cells.flatMap((c) => subtract(c, mask, common))
      if (!cells.length) break
      if (cells.length > 4096) throw Error('Reduce excavation complexity')
    }
    return cells
  }
  for (const cut of cuts) {
    const earlier = prior.filter((p) => overlaps(cut, p))
    const materials = built.filter((p) => overlaps(cut, p))
    for (const { triangle, extent } of triangles) {
      if (!overlaps(cut, extent)) continue
      let surface = triangle
      for (const wall of cut.planes.slice(0, 4)) surface = clip(surface, wall.distance)
      if (surface.length < 3) continue
      cut.surveyedM2 += area(surface)
      const top = clip(surface, (p) => cut.bottom(p) - p[2])
      if (area(top) <= 1e-13 || !top.some((p) => p[2] - cut.bottom(p) > eps)) continue
      const cell = prism(top, cut.bottom)
      const gross = volume(cell)
      cut.grossM3 += gross
      const region = bounds(top)
      const fresh = difference(
        [cell],
        earlier.filter((p) => overlaps(region, p)),
        shared,
      )
      let net = 0
      for (const part of fresh) net += volume(part, excavation)
      const duplicate = Math.max(0, gross - net)
      overlapM3 += duplicate
      excavationM3 += net
      for (const part of difference(
        fresh,
        materials.filter((p) => overlaps(region, p)),
      ))
        backfillM3 += volume(part, backfill)
      if (excavation.faces.length + backfill.faces.length + shared.faces.length > 500000)
        throw Error('Reduce excavation complexity')
    }
    if (cut.kind === 'footing') footingM3 += cut.grossM3
    else trenchM3 += cut.grossM3
    prior.push(cut)
  }
  const sources = cuts.map(({ id, kind, planM2, surveyedM2, grossM3 }) => ({
    id,
    kind,
    planM2,
    surveyedM2,
    grossM3,
    outside: planM2 - surveyedM2 > 1e-7,
  }))
  const report = {
    footingM3,
    trenchM3,
    overlapM3,
    excavationM3,
    occupiedM3: Math.max(0, excavationM3 - backfillM3),
    backfillM3,
    outside: sources.some((s) => s.outside),
    sources,
  }
  return { report, excavation, backfill, shared }
}
const cache = new WeakMap<Model, { key: string; value: ReturnType<typeof compute> }>()
export function foundationEarthworks(model: Model) {
  const terrain = model.routingMm?.terrain
  if (!terrain) return null
  const key = JSON.stringify([
    terrain,
    model.routingMm?.foundations,
    model.floors.map((f) => [f.name, f.elevation]),
  ])
  const prior = cache.get(model)
  if (prior?.key === key) return prior.value
  const value = compute(model)
  cache.set(model, { key, value })
  return value
}
