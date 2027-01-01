import type { BuildingPad, PadWall, TerrainGrid } from './model.js'
import type { Point } from './terrain-grid.js'

// Convex patches carry XY, survey Z and ungraded design Z, all in mm.
// Each patch belongs to one source triangle on each surface.
type V = [number, number, number, number]
type Plane = (p: V) => number
type Patch = { poly: V[]; height: Plane; owner?: BuildingPad }
export type Mesh = { vertices: Point[]; faces: Point[] }
const eps = 1e-7
const area = (a: V, b: V, c: V) =>
  ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2e6
const base: Plane = (p) => p[3]
function sides(p: BuildingPad) {
  const [x, y] = p.at,
    [w, h] = p.size
  return [
    { side: 'west', dx: -1, dy: 0, c: x },
    { side: 'east', dx: 1, dy: 0, c: -x - w },
    { side: 'south', dx: 0, dy: -1, c: y },
    { side: 'north', dx: 0, dy: 1, c: -y - h },
  ].map((s) => ({
    ...s,
    wall: p.walls.find((w) => w.side === s.side),
    distance: ([u, v]: number[]) => s.dx * u! + s.dy * v! + s.c,
  }))
}
export function designLevel(t: TerrainGrid, x: number, y: number, z: number, lower = false) {
  let level = z
  for (const pad of t.pads ?? []) {
    let d = 0,
      skip = false,
      boundary = false
    for (const s of sides(pad)) {
      const a = s.distance([x, y])
      if (s.wall) {
        if (a > eps) skip = true
        if (Math.abs(a) <= eps) boundary = true
      } else d = Math.max(d, a)
    }
    if (skip) continue
    const target = Math.min(pad.level + d / pad.cut, Math.max(pad.level - d / pad.fill, z))
    if (Math.abs(target - z) > eps) level = lower && boundary ? Math.min(z, target) : target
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

// The active cut/fill region is the intersection of five half-planes:
// beyond any one slope plane the unmodified design takes over.
function shape(pad: BuildingPad) {
  const bounds = sides(pad)
  const ramps: Plane[] = [() => 0, ...bounds.filter((s) => !s.wall).map((s) => s.distance)]
  function apply(patch: Patch, cut: boolean): Patch[] {
    const sign = cut ? 1 : -1,
      ratio = cut ? pad.cut : pad.fill
    const limit: Plane = (p) => sign * (base(p) - pad.level) * ratio
    const tests: Plane[] = [
      limit,
      ...bounds.map((s) =>
        s.wall ? (p: V) => -s.distance(p) : (p: V) => limit(p) - s.distance(p),
      ),
    ]
    const rest: Patch[] = []
    let poly = patch.poly
    for (const test of tests) {
      if (!poly.some((p) => test(p) > eps)) return [patch]
      const [a, b] = split(poly, test)
      if (!valid(a)) return [patch]
      if (valid(b)) rest.push({ ...patch, poly: b })
      poly = a
    }
    if (patch.owner)
      throw Error(
        'Overlapping grading zones ' + patch.owner.id + ' / ' + pad.id + ' at line ' + pad.line,
      )
    // Square corners: the greatest outward distance determines the face.
    for (const ramp of ramps) {
      let region = poly
      for (const other of ramps)
        if (other !== ramp) {
          region = split(region, (p) => ramp(p) - other(p))[0]
          if (!valid(region)) break
        }
      if (valid(region))
        rest.push({ poly: region, owner: pad, height: (p) => pad.level + (sign * ramp(p)) / ratio })
    }
    return rest
  }
  return { pad, bounds, apply }
}

function wallPiece(a: V, b: V, h: Plane, dx: number, dy: number, w: PadWall) {
  // Extrude the exposed profile away from the pad. At daylight the
  // upper and lower vertices coincide and the end face is triangular.
  const profile: Point[] = []
  for (const p of [a, b]) profile.push([p[0], p[1], Math.min(h(p), base(p))])
  for (const p of [b, a])
    if (Math.abs(h(p) - base(p)) > eps) profile.push([p[0], p[1], Math.max(h(p), base(p))])
  if ((b[1] - a[1]) * dx - (b[0] - a[0]) * dy < 0) profile.reverse()
  const n = profile.length
  const vertices: Point[] = [],
    faces: Point[] = []
  for (const offset of [0, w.thickness])
    for (const [x, y, z] of profile)
      vertices.push([(x + offset * dx) / 1000, (y + offset * dy) / 1000, z / 1000])
  for (let i = 2; i < n; i++) faces.push([0, i, i - 1], [n, n + i - 1, n + i])
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    faces.push([i, j, j + n], [i, j + n, i + n])
  }
  return { vertices, faces }
}
export function gradingBuilder(t: TerrainGrid) {
  const mesh: Mesh = { vertices: [], faces: [] }
  const changes: ('cut' | 'fill' | 'base')[] = []
  const byPoint = new Map<string, number>()
  const pads = t.pads!.map((pad) => ({
    ...shape(pad),
    changedM2: 0,
    cutM3: 0,
    fillM3: 0,
    edge: false,
    walls: pad.walls.map((w) => ({
      ...w,
      pieces: [] as Mesh[],
      lengthM: 0,
      maxHeightM: 0,
      areaM2: 0,
    })),
  }))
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
    let patches: Patch[] = [{ poly, height: base }]
    for (const p of pads) {
      for (const cut of [true, false]) {
        patches = patches.flatMap((piece) => p.apply(piece, cut))
        if (patches.length > 4096) throw Error('Reduce grading complexity at line ' + p.pad.line)
      }
    }
    for (const { poly, owner, height } of patches) {
      const study = owner && pads.find((p) => p.pad === owner)
      if (study) {
        // A pad already at design level has no changed patches of its own.
        // Keep its footprint clear of every neighbouring slope nonetheless.
        for (const other of pads) {
          if (other === study) continue
          let overlap = poly
          for (const side of other.bounds) {
            overlap = split(overlap, (p) => -side.distance(p))[0]
            if (!valid(overlap)) break
          }
          if (valid(overlap))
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
          for (const s of study.bounds) {
            if (!s.wall || Math.abs(s.distance(a)) > eps || Math.abs(s.distance(b)) > eps) continue
            const length = Math.hypot(a[0] - b[0], a[1] - b[1])
            if (length < eps) continue
            const wall = study.walls.find((w) => w.side === s.side)!
            wall.pieces.push(wallPiece(a, b, height, s.dx, s.dy, s.wall))
            wall.lengthM += length / 1000
            wall.maxHeightM = Math.max(wall.maxHeightM, ha / 1000, hb / 1000)
            wall.areaM2 += (length * (ha + hb)) / 2e6
          }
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
  return { process, mesh, pads, changes }
}
