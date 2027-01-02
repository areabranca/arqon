import { gradingBuilder, designLevel, type Mesh } from './grading.js'
import type { TerrainGrid, Model } from './model.js'
export type Point = [number, number, number]
type Surface = 'existing' | 'proposed'
export function levelShift(m: Model, from: string, to: string) {
  const z = (id: string) => m.floors.find((f) => f.name === id)!.elevation
  return Math.round((z(from) - z(to)) * 1000)
}
function cell(axis: number[], p: number) {
  if (p < axis[0]! - 1e-7 || p > axis.at(-1)! + 1e-7) return -1
  const i = axis.findIndex((v) => v > p)
  return i < 0 ? axis.length - 2 : Math.max(0, i - 1)
}
function xyAt(t: TerrainGrid, i: number): [number, number] {
  return t.tin?.points[i] ?? [t.xs[i % t.xs.length]!, t.ys[Math.floor(i / t.xs.length)]!]
}
function tinGrade(t: TerrainGrid, x: number, y: number, stage: Surface) {
  const { points, faces } = t.tin!
  const heights = t[stage]
  for (const [i, j, k] of faces) {
    const a = points[i]!,
      b = points[j]!,
      c = points[k]!
    if (
      x < Math.min(a[0], b[0], c[0]) - 1e-7 ||
      x > Math.max(a[0], b[0], c[0]) + 1e-7 ||
      y < Math.min(a[1], b[1], c[1]) - 1e-7 ||
      y > Math.max(a[1], b[1], c[1]) + 1e-7
    )
      continue
    const side = (p: number[], q: number[]) =>
      (q[0]! - p[0]!) * (y - p[1]!) - (q[1]! - p[1]!) * (x - p[0]!)
    const u = side(b, c),
      v = side(c, a),
      w = side(a, b)
    const total = u + v + w
    if (Math.min(u, v, w) >= -1e-10 * total)
      return (heights[i]! * u + heights[j]! * v + heights[k]! * w) / total
  }
  return null
}
// The SW–NE diagonal is identical for sampling, takeoff, IFC and Studio.
export function grade(
  t: TerrainGrid,
  x: number,
  y: number,
  stage: Surface = 'proposed',
  lower = false,
) {
  const z = baseGrade(t, x, y, stage)
  return z === null || stage === 'existing' || !t.pads?.length ? z : designLevel(t, x, y, z, lower)
}
function baseGrade(t: TerrainGrid, x: number, y: number, stage: Surface = 'proposed') {
  if (t.tin && (stage === 'existing' || !t.xs.length)) return tinGrade(t, x, y, stage)
  const i = cell(t.xs, x),
    j = cell(t.ys, y)
  if (i < 0 || j < 0) return null
  const u = (x - t.xs[i]!) / (t.xs[i + 1]! - t.xs[i]!),
    v = (y - t.ys[j]!) / (t.ys[j + 1]! - t.ys[j]!)
  const w = t.xs.length,
    k = j * w + i,
    z = t[stage]
  return (
    z[k]! * (1 - Math.max(u, v)) +
    z[k + w + 1]! * Math.min(u, v) +
    Math.abs(u - v) * z[k + (u > v ? 1 : w)]!
  )
}
export function terrainMesh(t: TerrainGrid, stage: Surface) {
  if (stage === 'proposed' && t.pads?.length) return grading(t)!.mesh
  if (t.tin && (stage === 'existing' || !t.xs.length))
    return {
      vertices: t.tin.points.map(([x, y], i): Point => [x / 1000, y / 1000, t[stage][i]! / 1000]),
      faces: t.tin.faces,
    }
  const w = t.xs.length,
    faces: Point[] = []
  const vertices = t[stage].map(
    (z, i): Point => [t.xs[i % w]! / 1000, t.ys[Math.floor(i / w)]! / 1000, z / 1000],
  )
  for (let j = 0; j < t.ys.length - 1; j++)
    for (let i = 0; i < w - 1; i++) {
      const k = j * w + i
      faces.push([k, k + 1, k + w + 1], [k, k + w + 1, k + w])
    }
  return { vertices, faces }
}
// Integrate the positive part of a linear height field. With one positive
// vertex the clipped triangle's side ratios are a/(a-b) and a/(a-c).
export function positive(a: number, b: number, c: number): number {
  if (a <= 0) return 0
  if (c >= 0) return (a + b + c) / 3
  if (b > 0) return (a + b + c) / 3 + positive(-c, -b, -a)
  return (a / 3) * (a / (a - b)) * (a / (a - c))
}
// Intersect each surveyed triangle with the proposed grid cells and their
// diagonals. Both surfaces are affine on each resulting convex polygon.
function clip(poly: Point[], side: (p: Point) => number) {
  const out: Point[] = []
  if (!poly.length) return out
  let a = poly.at(-1)!,
    u = side(a)
  for (const b of poly) {
    const v = side(b)
    if (u * v < 0) out.push(along(a, b, u / (u - v)))
    if (v >= 0) out.push(b)
    a = b
    u = v
  }
  return out
}
function overlay(t: TerrainGrid, triangle: Point[], visit: (poly: Point[]) => void) {
  const { xs, ys } = t
  const minY = Math.min(...triangle.map((p) => p[1])),
    maxY = Math.max(...triangle.map((p) => p[1]))
  for (let j = 1; j < ys.length; j++) {
    const y0 = ys[j - 1]!,
      y1 = ys[j]!
    if (y1 <= minY || y0 >= maxY) continue
    const row = clip(
      clip(triangle, (p) => p[1] - y0),
      (p) => y1 - p[1],
    )
    if (row.length < 3) continue
    const minX = Math.min(...row.map((p) => p[0])),
      maxX = Math.max(...row.map((p) => p[0]))
    for (let i = 1; i < xs.length; i++) {
      const x0 = xs[i - 1]!,
        x1 = xs[i]!
      if (x1 <= minX || x0 >= maxX) continue
      const cell = clip(
        clip(row, (p) => p[0] - x0),
        (p) => x1 - p[0],
      )
      for (const sign of [-1, 1]) {
        const poly = clip(cell, (p) => sign * ((p[0] - x0) * (y1 - y0) - (p[1] - y0) * (x1 - x0)))
        if (poly.length >= 3) visit(poly)
      }
    }
  }
}
// With a partial TIN under a proposed grid the displayed grid can extend
// beyond survey data. Restrict foundation quantities to the same common
// area as general earthworks, including the grid's internal diagonals.
export function surveyedProposal(t: TerrainGrid): Mesh {
  if (!t.tin || !t.xs.length || t.pads?.length) return terrainMesh(t, 'proposed')
  const mesh: Mesh = { vertices: [], faces: [] }
  const vertices = t.tin.points.map(([x, y]): Point => [x, y, 0])
  for (const [a, b, c] of t.tin.faces) {
    overlay(t, [vertices[a]!, vertices[b]!, vertices[c]!], (poly) => {
      if (poly.length < 3) return
      const start = mesh.vertices.length
      for (const [x, y] of poly)
        mesh.vertices.push([x / 1000, y / 1000, baseGrade(t, x, y)! / 1000])
      for (let j = 2; j < poly.length; j++) mesh.faces.push([start, start + j - 1, start + j])
    })
    if (mesh.faces.length > 100000) throw Error('Reduce excavation complexity')
  }
  return mesh
}
function planArea(a: Point, b: Point, c: Point) {
  return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2e6
}
function compute(t: TerrainGrid) {
  const study = t.pads?.length ? gradingBuilder(t) : null
  let cutM3 = 0,
    fillM3 = 0,
    areaM2 = 0,
    existingAreaM2 = 0
  function integrate(a: Point, b: Point, c: Point) {
    const area = planArea(a, b, c)
    const [hi, mid, lo] = [a[2], b[2], c[2]].sort((u, v) => v - u) as Point
    areaM2 += area
    fillM3 += (area * positive(hi, mid, lo)) / 1000
    cutM3 += (area * positive(-lo, -mid, -hi)) / 1000
  }
  const mixed = t.tin && t.xs.length > 0
  const vertices = t.existing.map((z, i): Point => {
    const [x, y] = xyAt(t, i)
    return [x, y, mixed || study ? z : t.proposed[i]! - z]
  })
  for (const [i, j, k] of t.tin?.faces ?? terrainMesh(t, 'existing').faces) {
    const a = vertices[i]!,
      b = vertices[j]!,
      c = vertices[k]!
    existingAreaM2 += planArea(a, b, c)
    if (mixed)
      overlay(t, [a, b, c], (poly) => {
        if (study)
          study.process(
            poly.map(([x, y, z]) => [x, y, z, baseGrade(t, x, y)!]),
            integrate,
          )
        else {
          const diff = poly.map(([x, y, z]): Point => [x, y, baseGrade(t, x, y)! - z])
          for (let k = 2; k < diff.length; k++) integrate(diff[0]!, diff[k - 1]!, diff[k]!)
        }
      })
    else if (study)
      study.process(
        [i, j, k].map((n) => [...vertices[n]!, t.proposed[n]!]),
        integrate,
      )
    else integrate(a, b, c)
  }
  if (study) {
    study.finish()
    // Sample the actual offset drain, not the wall alignment. Profiles
    // are piecewise linear between intersections with the final mesh.
    for (const pad of study.pads)
      for (const { construction: q, drain: d } of pad.walls) {
        if (!d || !q?.drainStartM || !q.drainEndM) continue
        const mm = (p: Point): Point => [p[0] * 1000, p[1] * 1000, p[2] * 1000]
        let low = Infinity,
          outside = false
        const radius = (d.diameter / 2 + d.gravel) * Math.hypot(1, d.fall / 100)
        for (const [x, y, z] of surfaceStations(
          t,
          mm(q.drainStartM),
          mm(q.drainEndM),
          study.mesh,
        )) {
          const level = grade(t, x, y, 'proposed', true)
          if (level === null) outside = true
          else low = Math.min(low, level - z - radius)
        }
        if (outside) q.issues.push('outside')
        if (Number.isFinite(low)) {
          q.minCoverM = low / 1000
          if (low < -1e-6) q.issues.push('exposed')
          else if (low < t.cover - 1e-6) q.issues.push('cover')
        }
      }
  }
  const proposedAreaM2 = mixed
    ? ((t.xs.at(-1)! - t.xs[0]!) * (t.ys.at(-1)! - t.ys[0]!)) / 1e6
    : existingAreaM2
  if (study && mixed && Math.abs(areaM2 - proposedAreaM2) > 1e-6)
    throw Error(
      'A fully surveyed proposed grid is required for grading at line ' + t.pads![0]!.line,
    )
  return {
    quantities: {
      areaM2,
      cutM3,
      fillM3,
      netFillM3: fillM3 - cutM3,
      existingAreaM2,
      proposedAreaM2,
    },
    study,
  }
}
const studies = new WeakMap<TerrainGrid, { input: string; value: ReturnType<typeof compute> }>()
function result(t: TerrainGrid) {
  if (!t.pads?.length) return compute(t)
  // SDK clients can reuse and edit a deserialized model between studies.
  const input = JSON.stringify([t.tin, t.xs, t.ys, t.existing, t.proposed, t.pads])
  const prior = studies.get(t)
  if (prior?.input === input) return prior.value
  const value = compute(t)
  studies.set(t, { input, value })
  return value
}
export function earthworks(t: TerrainGrid) {
  return { ...result(t).quantities }
}
export function grading(t: TerrainGrid) {
  return t.pads?.length ? result(t).study : null
}
export const along = (a: Point, b: Point, k: number): Point => [
  a[0] + k * (b[0] - a[0]),
  a[1] + k * (b[1] - a[1]),
  a[2] + k * (b[2] - a[2]),
]
// Split at all grid lines, then at the one possible diagonal in each interval.
export function stations(t: TerrainGrid, a: Point, b: Point) {
  return surfaceStations(t, a, b, grading(t)?.mesh)
}
function surfaceStations(t: TerrainGrid, a: Point, b: Point, mesh: Mesh | undefined) {
  const cuts = new Set([0, 1])
  for (const k of [0, 1] as const)
    if (b[k] !== a[k])
      for (const x of k ? t.ys : t.xs) {
        const f = (x - a[k]) / (b[k] - a[k])
        if (f > 0 && f < 1) cuts.add(f)
      }
  const pts = t.xs.length ? [...cuts].sort((a, b) => a - b) : []
  for (let n = 1; n < pts.length; n++) {
    const l = pts[n - 1]!,
      r = pts[n]!,
      [x, y] = along(a, b, (l + r) / 2)
    const i = cell(t.xs, x),
      j = cell(t.ys, y)
    if (i < 0 || j < 0) continue
    const side = ([x, y]: Point) =>
      (x - t.xs[i]!) / (t.xs[i + 1]! - t.xs[i]!) - (y - t.ys[j]!) / (t.ys[j + 1]! - t.ys[j]!)
    const u = side(along(a, b, l)),
      v = side(along(a, b, r))
    if (u * v < 0) cuts.add(l + ((r - l) * u) / (u - v))
  }
  const graded = mesh
    ? {
        points: mesh.vertices.map(([x, y]) => [x * 1000, y * 1000] as [number, number]),
        faces: mesh.faces,
      }
    : null
  for (const triangles of [t.tin, graded])
    if (triangles) {
      const dx = b[0] - a[0],
        dy = b[1] - a[1]
      const axis = Math.abs(dx) >= Math.abs(dy) ? 0 : 1
      for (const face of triangles.faces)
        for (let k = 0; k < 3; k++) {
          const p = triangles.points[face[k]!]!,
            q = triangles.points[face[(k + 1) % 3]!]!
          const ex = q[0] - p[0],
            ey = q[1] - p[1],
            u = p[0] - a[0],
            v = p[1] - a[1]
          const det = dx * ey - dy * ex
          if (det === 0) {
            if (dx * v === dy * u && (dx || dy))
              for (const r of [p, q]) {
                const f = (r[axis] - a[axis]) / (b[axis] - a[axis])
                if (f > 0 && f < 1) cuts.add(f)
              }
            continue
          }
          const f = (u * ey - v * ex) / det,
            g = (u * dy - v * dx) / det
          if (f > 0 && f < 1 && g >= 0 && g <= 1) cuts.add(f)
        }
    }
  if (t.tin) {
    // A concave outline can leave an uncovered interval between two edge hits.
    const all = [...cuts].sort((a, b) => a - b)
    for (let i = 1; i < all.length; i++) {
      const f = (all[i - 1]! + all[i]!) / 2
      const [x, y] = along(a, b, f)
      if (grade(t, x, y, 'existing') === null) cuts.add(f)
    }
  }
  return [...cuts].sort((a, b) => a - b).map((f) => along(a, b, f))
}

// Horizontal sections of the existing surface, in local mm. Levels are
// multiples of the interval in absolute Z. Bound the number of planes per view.
export function gridContours(grid: TerrainGrid, minimumMm: number) {
  if (!Number.isSafeInteger(minimumMm) || minimumMm < 1) throw Error('Invalid contour interval')
  const lo = Math.min(...grid.existing),
    hi = Math.max(...grid.existing)
  const step = minimumMm * Math.max(1, Math.ceil((hi - lo) / (40 * minimumMm)))
  const segments: [Point, Point][] = []
  const vertex = (i: number): Point => [...xyAt(grid, i), grid.existing[i]!]
  for (const face of terrainMesh(grid, 'existing').faces) {
    const tri = face.map(vertex).sort((p, q) => p[2] - q[2])
    const a = tri[0]!,
      b = tri[1]!,
      c = tri[2]!
    // Half-open intervals avoid dividing by zero on horizontal edges.
    for (let n = Math.floor((a[2] + grid.datum) / step) + 1; n * step <= c[2] + grid.datum; n++) {
      const z = n * step - grid.datum
      const cut = (p: Point, q: Point): Point => {
        const [x, y] = along(p, q, (z - p[2]) / (q[2] - p[2]))
        return [x, y, z]
      }
      const u = cut(a, c),
        v = z <= b[2] ? cut(a, b) : cut(b, c)
      if (u[0] !== v[0] || u[1] !== v[1]) segments.push([u, v])
    }
  }
  return { lo, hi, step, segments }
}
