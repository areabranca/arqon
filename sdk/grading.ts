import {
  padCells,
  padSides,
  padZ,
  facets,
  edgeEnvelopes,
  supportingEdges,
  padRing,
} from './pad-geometry.js'
import { retainingWall } from './retaining.js'
import type { BuildingPad, PadWall, TerrainGrid } from './model.js'
import type { Point } from './terrain-grid.js'

// Convex patches carry XY, survey Z and ungraded design Z, all in mm.
// Each patch belongs to one source triangle on each surface.
type V = [number, number, number, number]
type Plane = (p: V) => number
type Patch = { poly: V[]; height: Plane; owner?: BuildingPad; inside?: boolean; direction?: number }
export type Mesh = { vertices: Point[]; faces: Point[] }
const eps = 1e-7
const area = (a: V, b: V, c: V) =>
  ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2e6
const base: Plane = (p) => p[3]
const cached = new WeakMap<BuildingPad, { key: string; value: ReturnType<typeof shape> }>()
function prepared(p: BuildingPad) {
  const key = JSON.stringify(p)
  const prev = cached.get(p)
  if (prev?.key === key) return prev.value
  const value = shape(p)
  cached.set(p, { key, value })
  return value
}
export function designLevel(t: TerrainGrid, x: number, y: number, z: number, lower = false) {
  let level = z
  const xy = [x, y]
  for (const pad of t.pads ?? []) {
    const { bounds, sample, outside } = prepared(pad)
    if (bounds.some((s) => s.continuous && s.distance(xy) > eps)) continue
    let target = sample(xy, z)
    if (lower)
      for (const s of bounds) {
        if (!s.wall || Math.abs(s.distance(xy)) > eps) continue
        if (s.continuous) target = Math.min(z, target)
        else if (s.beyond(x, y) <= eps) target = Math.min(target, outside(xy, z))
      }
    if (Math.abs(target - z) > eps) level = target
  }
  return level
}
function split(poly: V[], plane: Plane) {
  const inside: V[] = [],
    outside: V[] = []
  let a = poly.at(-1)!,
    u = plane(a)
  for (const b of poly) {
    const v = plane(b)
    if ((u > eps && v < -eps) || (v > eps && u < -eps)) {
      const p = a.map((n, k) => n + ((b[k]! - n) * u) / (u - v)) as V
      inside.push(p)
      outside.push(p)
    }
    if (v >= -eps) inside.push(b)
    if (v <= eps) outside.push(b)
    a = b
    u = v
  }
  return [inside, outside] as const
}
function valid(poly: V[]) {
  return (
    poly.length >= 3 &&
    poly.slice(2).some((c, i) => Math.abs(area(poly[0]!, poly[i + 1]!, c)) > 1e-13)
  )
}

// Keep each fragment convex so survey, original proposal and design are
// affine on every final triangle. Do not retain cuts for a missed region.
function intersect(patch: Patch, tests: Plane[]) {
  const rest: Patch[] = []
  let poly = patch.poly
  for (const test of tests) {
    if (!poly.some((p) => test(p) > eps)) return null
    if (poly.every((p) => test(p) >= -eps)) continue
    const [a, b] = split(poly, test)
    if (!valid(a)) return null
    if (valid(b)) rest.push({ ...patch, poly: b })
    poly = a
  }
  return { poly, rest }
}
function checkOwner(patch: Patch, pad: BuildingPad) {
  if (patch.owner && patch.owner !== pad)
    throw Error(
      'Overlapping grading zones ' + patch.owner.id + ' / ' + pad.id + ' at line ' + pad.line,
    )
}
function envelope(pad: BuildingPad, walls: Plane[], sign: number, planes: Plane[]) {
  return (patch: Patch): Patch[] => {
    if (patch.owner === pad && patch.inside) return [patch]
    const previous = patch.owner === pad ? patch.height : base
    const hit = intersect(patch, [
      ...walls,
      ...planes.map((f) => (p: V) => sign * previous(p) - f(p)),
    ])
    if (!hit) return [patch]
    checkOwner(patch, pad)
    if (patch.direction === -sign) throw Error('Conflicting grading slopes at line ' + pad.line)
    const { poly, rest } = hit
    for (const ramp of planes) {
      let region = poly
      for (const other of planes)
        if (other !== ramp) {
          region = split(region, (p) => ramp(p) - other(p))[0]
          if (!valid(region)) break
        }
      if (valid(region))
        rest.push({ poly: region, owner: pad, height: (p) => sign * ramp(p), direction: sign })
    }
    return rest
  }
}
// Independent vertex levels need explicit interior triangles. Side slopes
// may only affect the exterior, including the recesses of concave outlines.
function multiSlope(pad: BuildingPad, bounds: ReturnType<typeof padSides>, walls: Plane[]) {
  const pieces = facets(pad)
  const runs = edgeEnvelopes(pad, bounds)
  const passes = pieces.map(({ cell, height }) => {
    const tests = cell.map((s) => (v: V) => -s.distance(v))
    return (patch: Patch): Patch[] => {
      if (patch.inside && patch.owner === pad) return [patch]
      const hit = intersect(patch, tests)
      if (!hit) return [patch]
      checkOwner(patch, pad)
      const { poly, rest } = hit
      const delta = (p: V) => height(p) - base(p)
      const cut = poly.some((p) => delta(p) < -eps),
        fill = poly.some((p) => delta(p) > eps)
      // Split along Z = base for separate cut/fill totals and wall profiles.
      const regions = cut && fill ? split(poly, delta) : [poly]
      for (const fragment of regions)
        if (valid(fragment))
          rest.push({
            poly: fragment,
            owner: pad,
            height,
            inside: true,
            direction: cut || fill ? 1 : 0,
          })
      return rest
    }
  })
  for (const { sign, planes } of runs) passes.push(envelope(pad, walls, sign, planes))
  function sample(xy: number[], z: number) {
    const face = pieces.find((f) => f.cell.every((s) => s.distance(xy) <= eps))
    return face ? face.height(xy) : outside(xy, z)
  }
  function outside(xy: number[], z: number) {
    for (const { sign, planes } of runs) {
      const bound = Math.max(...planes.map((f) => f(xy)))
      if (sign * z > bound) z = sign * bound
    }
    return z
  }
  return { pad, bounds, cells: pieces.map((f) => f.cell), passes, sample, outside }
}

function shape(pad: BuildingPad) {
  const bounds = padSides(pad)
  const walls: Plane[] = bounds.filter((s) => s.continuous).map((s) => (p) => -s.distance(p))
  if (
    pad.vertexLevels ||
    bounds.some((s) => s.wall && !s.continuous) ||
    (pad.edgeSlopes?.length && !supportingEdges(padRing(pad)).every(Boolean))
  )
    return multiSlope(pad, bounds, walls)
  const cells = padCells(pad, bounds)
  const passes = cells.flatMap((cell) =>
    [1, -1].map((sign) => {
      const level: Plane = (p) => sign * padZ(pad, p)
      const planes: Plane[] = [
        level,
        ...cell
          .filter((s) => !s.vertical)
          .map((s) => (p: V) => level(p) + s.distance(p) / (sign === 1 ? s.cut : s.fill)),
      ]
      return envelope(pad, walls, sign, planes)
    }),
  )
  function sample(xy: number[], z: number) {
    const plane = padZ(pad, xy)
    const cut = z > plane
    let d = Infinity
    for (const cell of cells) {
      let outward = 0
      for (const s of cell)
        if (!s.vertical) outward = Math.max(outward, s.distance(xy) / (cut ? s.cut : s.fill))
      d = Math.min(d, outward)
    }
    return cut ? Math.min(plane + d, z) : Math.max(plane - d, z)
  }
  return { pad, bounds, cells, passes, sample, outside: (_xy: number[], z: number) => z }
}

export function gradingBuilder(t: TerrainGrid) {
  const mesh: Mesh = { vertices: [], faces: [] }
  const changes: ('cut' | 'fill' | 'base')[] = []
  const byPoint = new Map<string, number>()
  const sections = new Map<PadWall, ReturnType<typeof retainingWall>>()
  const pads = t.pads!.map((pad) => {
    const shape = prepared(pad)
    const walls = pad.walls.map((w) => {
      const section = retainingWall(pad, w, shape.bounds, shape.outside)
      sections.set(w, section)
      return section.wall
    })
    return { ...shape, changedM2: 0, cutM3: 0, fillM3: 0, edge: false, walls }
  })
  const first = t.pads![0]!
  const boundary: [number[], number[]][] = []
  if (t.xs.length) {
    const x = t.xs[0]!,
      y = t.ys[0]!,
      r = t.xs.at(-1)!,
      u = t.ys.at(-1)!
    boundary.push(
      [
        [x, y],
        [r, y],
      ],
      [
        [r, y],
        [r, u],
      ],
      [
        [r, u],
        [x, u],
      ],
      [
        [x, u],
        [x, y],
      ],
    )
  } else {
    const edges = new Map<string, [number, number]>()
    for (const f of t.tin!.faces)
      for (let k = 0; k < 3; k++) {
        const a = f[k]!,
          b = f[(k + 1) % 3]!
        if (!edges.delete(b + '/' + a)) edges.set(a + '/' + b, [a, b])
      }
    for (const [a, b] of edges.values()) boundary.push([t.tin!.points[a]!, t.tin!.points[b]!])
  }
  function atBoundary([x, y]: V) {
    return boundary.some(
      ([a, b]) =>
        x >= Math.min(a[0]!, b[0]!) - eps &&
        x <= Math.max(a[0]!, b[0]!) + eps &&
        y >= Math.min(a[1]!, b[1]!) - eps &&
        y <= Math.max(a[1]!, b[1]!) + eps &&
        Math.abs((x - a[0]!) * (b[1]! - a[1]!) - (y - a[1]!) * (b[0]! - a[0]!)) <
          eps * Math.hypot(b[1]! - a[1]!, b[0]! - a[0]!),
    )
  }
  function vertex([x, y]: V, z: number) {
    const key = [x, y, z].map((v) => Math.round(v * 1e6)).join('/')
    const prior = byPoint.get(key)
    if (prior !== undefined) return prior
    byPoint.set(key, mesh.vertices.length)
    return mesh.vertices.push([x / 1000, y / 1000, z / 1000]) - 1
  }
  function process(poly: V[], integrate: (a: Point, b: Point, c: Point) => void) {
    if (!valid(poly)) return
    for (const section of sections.values()) section.source(poly)
    let patches: Patch[] = [{ poly, height: base }]
    for (const p of pads) {
      for (const pass of p.passes) {
        patches = patches.flatMap(pass)
        if (patches.length > 4096) throw Error('Reduce grading complexity at line ' + p.pad.line)
      }
    }
    for (const { poly, owner, height, direction } of patches) {
      for (const section of sections.values()) section.trace(poly)
      const study = direction !== 0 && owner && pads.find((p) => p.pad === owner)
      if (study) {
        // A pad already at design level has no changed patches of its own.
        // Keep its footprint clear of every neighbouring slope nonetheless.
        for (const other of pads) {
          if (other === study) continue
          if (
            other.cells.some((cell) => {
              let overlap = poly
              for (const side of cell) {
                overlap = split(overlap, (p) => -side.distance(p))[0]
                if (!valid(overlap)) return false
              }
              return true
            })
          )
            throw Error(
              'Overlapping grading zones ' +
                study.pad.id +
                ' / ' +
                other.pad.id +
                ' at line ' +
                other.pad.line,
            )
        }
        for (const [i, a] of poly.entries()) {
          const b = poly[(i + 1) % poly.length]!
          const ha = Math.abs(height(a) - base(a)),
            hb = Math.abs(height(b) - base(b))
          if (!study.edge && ha > eps && atBoundary(a)) study.edge = true
          if (ha + hb <= eps) continue
          const x = (a[0] + b[0]) / 2,
            y = (a[1] + b[1]) / 2
          const s = study.bounds
            .filter(
              (s) =>
                s.continuous && Math.abs(s.distance(a)) <= eps && Math.abs(s.distance(b)) <= eps,
            )
            .sort((u, v) => u.beyond(x, y) - v.beyond(x, y))[0]
          if (s?.wall) sections.get(s.wall)!.returns(a, b, height)
        }
      }
      for (let k = 2; k < poly.length; k++) {
        const a = poly[0]!,
          b = poly[k - 1]!,
          c = poly[k]!,
          m2 = area(a, b, c)
        if (m2 <= 1e-13) continue
        if (mesh.faces.length >= 100000)
          throw Error('Reduce grading complexity at line ' + first.line)
        changes.push(
          study
            ? height(a) + height(b) + height(c) > base(a) + base(b) + base(c)
              ? 'fill'
              : 'cut'
            : 'base',
        )
        mesh.faces.push([vertex(a, height(a)), vertex(b, height(b)), vertex(c, height(c))])
        const delta = (v: V): Point => [v[0], v[1], height(v) - v[2]]
        integrate(delta(a), delta(b), delta(c))
        if (study) {
          const volume = (m2 * [a, b, c].reduce((sum, v) => sum + height(v) - base(v), 0)) / 3000
          study.changedM2 += m2
          study.cutM3 += Math.max(0, -volume)
          study.fillM3 += Math.max(0, volume)
        }
      }
    }
  }
  return {
    process,
    mesh,
    pads,
    changes,
    finish() {
      for (const section of sections.values()) section.finish()
      sections.clear()
    },
  }
}
