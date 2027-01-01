import { foundationEarthworks } from './excavation.js'
import { padRing, padZ, signedArea, padTriangles } from './pad-geometry.js'
import type { Model, TerrainGrid } from './model.js'
import {
  along,
  earthworks,
  grade,
  grading,
  levelShift,
  stations,
  type Point,
} from './terrain-grid.js'
import { crawlspaces } from './crawlspace.js'
import { stormwater } from './stormwater.js'

const diff = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const clamp = (x: number) => Math.max(0, Math.min(1, x))
function closest(a: Point, b: Point, c: Point, d: Point) {
  const u = diff(b, a),
    v = diff(d, c),
    w = diff(a, c)
  const uu = dot(u, u),
    uv = dot(u, v),
    vv = dot(v, v),
    uw = dot(u, w),
    vw = dot(v, w)
  const det = uu * vv - uv * uv
  let p = det > 0 ? clamp((uv * vw - vv * uw) / det) : 0
  const q = clamp((uv * p + vw) / vv)
  p = clamp((uv * q - uw) / uu)
  const first = along(a, b, p),
    second = along(c, d, q)
  return { first, second, distanceMm: Math.hypot(...diff(first, second)) }
}
function profile(t: TerrainGrid, id: string, kind: string, path: Point[], diameter: number) {
  let offset = 0
  const segments = path.slice(1).map((b, i) => {
    const a = path[i]!
    const samples = stations(t, a, b).map((point) => {
      const [x, y, z] = point,
        existing = grade(t, x, y, 'existing'),
        proposed = grade(t, x, y, 'proposed', true)
      const cover = (g: number | null) => (g === null ? null : g - z - diameter / 2)
      return {
        point,
        stationMm: offset + Math.hypot(...diff(point, a)),
        existing,
        proposed,
        existingCover: cover(existing),
        cover: cover(proposed),
      }
    })
    offset += Math.hypot(...diff(a, b))
    return { a, b, samples }
  })
  const samples = segments.flatMap((s) => s.samples)
  const outside = samples.some((s) => s.cover === null)
  const worst =
    samples.filter((s) => s.cover !== null).sort((a, b) => a.cover! - b.cover!)[0] ?? null
  const low = !!worst && worst.cover! < t.cover - 1e-6
  return { id, kind, diameter, segments, lengthM: offset / 1000, outside, low, worst }
}
type Run = ReturnType<typeof profile>
function clashes(runs: Run[], target: number) {
  const rows = runs
    .flatMap((r) =>
      r.segments.map((s, i) => ({
        r,
        s,
        i,
        left: Math.min(s.a[0], s.b[0]) - r.diameter / 2,
        right: Math.max(s.a[0], s.b[0]) + r.diameter / 2,
      })),
    )
    .sort((a, b) => a.left - b.left)
  const results = []
  for (const [k, a] of rows.entries())
    for (let j = k + 1; j < rows.length; j++) {
      const b = rows[j]!
      if (b.left > a.right + target) break
      if (a.r === b.r && Math.abs(a.i - b.i) <= 1) continue
      if (
        a.r.kind === 'stormwater' &&
        b.r.kind === 'stormwater' &&
        a.r.id.split('/')[1] === b.r.id.split('/')[1] &&
        [a.s.a, a.s.b].some((p) => [b.s.a, b.s.b].some((q) => Math.hypot(...diff(p, q)) < 1e-6))
      )
        continue
      const hit = closest(a.s.a, a.s.b, b.s.a, b.s.b),
        clearMm = hit.distanceMm - (a.r.diameter + b.r.diameter) / 2
      if (clearMm < target - 1e-6)
        results.push({
          a: a.r.id,
          b: b.r.id,
          segmentA: a.i + 1,
          segmentB: b.i + 1,
          ...hit,
          clearMm,
          status: clearMm < 0 ? 'collision' : 'separation',
        })
      if (results.length >= 500) return { results, truncated: true }
    }
  return { results, truncated: false }
}
export function terrainReview(m: Model) {
  const t = m.routingMm?.terrain
  if (!t) return null
  const move = (floor: string, [x, y, z]: Point): Point => [x, y, z + levelShift(m, floor, t.floor)]
  const runs = t.buried.map((d) => profile(t, 'Buried/' + d.id, d.kind, d.path, d.diameter))
  for (const s of m.routingMm?.foundations ?? [])
    for (const d of s.perimeter ?? [])
      runs.push(
        profile(
          t,
          'Perimeter/' + s.id + '/' + d.id,
          'perimeter',
          d.path.map((p) => move(s.floor, p)),
          d.diameter,
        ),
      )
  for (const n of stormwater(m))
    for (const p of n.pipes) {
      if (p.kind === 'downpipe') continue
      const path = [move(n.floor, p.start), move(n.floor, p.end)]
      // Retain low collectors even outside the survey. A raised collector can
      // also become buried under a proposed embankment.
      if (
        path.every((v) => v[2] > 0) &&
        !stations(t, path[0]!, path[1]!).some(([x, y, z]) => {
          const ground = grade(t, x, y)
          return ground !== null && ground >= z - p.mm / 2
        })
      )
        continue
      runs.push(
        profile(
          t,
          'Stormwater/' + n.spec.roof + '/' + (p.installation?.id ?? p.from),
          'stormwater',
          path,
          p.mm,
        ),
      )
    }
  const study = grading(t)
  const pads =
    study?.pads.map(({ pad, changedM2, cutM3, fillM3, edge, walls }) => ({
      id: pad.id,
      at: pad.at,
      size: pad.size,
      level: pad.level,
      boundary: padRing(pad).map(([x, y]): Point => [x, y, padZ(pad, [x, y])]),
      slope: pad.vertexLevels ? null : (pad.slope ?? [0, 0]),
      ...(pad.vertexLevels
        ? { vertexLevels: pad.vertexLevels, faces: padTriangles(padRing(pad)) }
        : {}),
      edgeSlopes: pad.edgeSlopes ?? [],
      footprintM2: Math.abs(signedArea(padRing(pad))) / 1e6,
      cut: pad.cut,
      fill: pad.fill,
      changedM2,
      cutM3,
      fillM3,
      edge,
      walls: walls.map(({ pieces: _pieces, layers: _layers, construction, ...wall }) => ({
        ...wall,
        ...(construction ? { construction } : {}),
      })),
    })) ?? []
  const members = (m.routingMm?.foundations ?? []).flatMap((s) =>
    s.members.map((h) => {
      const [x, y, z] = move(s.floor, h.at),
        [w, d] = h.size
      const corners: Point[] = [
        [x, y, z],
        [x + w, y, z],
        [x + w, y + d, z],
        [x, y + d, z],
      ]
      const pts = corners.flatMap((p, i) => stations(t, p, corners[(i + 1) % 4]!))
      if (t.tin && !t.xs.length)
        for (const [u, v] of t.tin.points)
          if (u > x && u < x + w && v > y && v < y + d) pts.push([u, v, z])
      for (const u of t.xs)
        if (u > x && u < x + w) for (const v of t.ys) if (v > y && v < y + d) pts.push([u, v, z])
      const levels = pts.map(([u, v]) => grade(t, u, v))
      if (study) for (const [u, v] of pts) levels.push(grade(t, u, v, 'proposed', true))
      const depths = levels.filter((g): g is number => g !== null).map((g) => g - z)
      if (study)
        for (const [u, v, h] of study.mesh.vertices)
          if (u * 1000 >= x && u * 1000 <= x + w && v * 1000 >= y && v * 1000 <= y + d)
            depths.push(h * 1000 - z)
      return {
        id: s.id + '/' + h.id,
        baseMm: z,
        absoluteBaseMm: t.datum + z,
        outside: levels.includes(null),
        minDepthMm: depths.length ? depths.reduce((a, b) => Math.min(a, b)) : null,
        maxDepthMm: depths.length ? depths.reduce((a, b) => Math.max(a, b)) : null,
      }
    }),
  )
  const vents = crawlspaces(m).flatMap((s) =>
    s.vents
      .filter((v) => !v.to)
      .map((v) => {
        const point = move(s.floor, v.path.at(-1)!),
          bottom = point[2] - v.diameter / 2
        const terrain = grade(t, point[0], point[1])
        return {
          id: s.id + '/' + v.id,
          point,
          bottom,
          terrain,
          clearMm: terrain === null ? null : bottom - terrain,
          buried: terrain === null ? null : bottom <= terrain,
        }
      }),
  )
  return {
    id: t.id,
    floor: t.floor,
    datum: t.datum,
    cover: t.cover,
    separation: t.separation,
    ...earthworks(t),
    excavation: foundationEarthworks(m)?.report ?? null,
    pads,
    tin: t.tin
      ? {
          vertices: t.tin.points.length,
          faces: t.tin.faces.length,
          contours: t.tin.contours.length,
          breaklines: t.tin.breaklines.length,
          proposal: study ? 'graded' : t.xs.length ? 'grid' : 'tin',
        }
      : null,
    members,
    vents,
    runs,
    clashes: clashes(runs, t.separation),
  }
}
