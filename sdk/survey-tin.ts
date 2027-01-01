import Delaunator from 'delaunator'
import Constrainautor from '@kninnug/constrainautor'
import { orient2d } from 'robust-predicates'
import type { SurveyPath } from './survey-dxf.js'
import { along, grade, stations, type Point } from './terrain-grid.js'
import type { TerrainGrid } from './model.js'

type Edge = [number, number]
const side = (a: Point, b: Point, p: Point) => orient2d(a[0], a[1], b[0], b[1], p[0], p[1])
const key = (a: number, b: number) => Math.min(a, b) * 10000 + Math.max(a, b)

// Split segments at all incident survey vertices, including T junctions. The
// constrainer requires a planar graph with no vertex in the interior of an edge.
function constraints(points: Point[], paths: SurveyPath[]) {
  const edges: Edge[] = []
  const pathsWithNodes: SurveyPath[] = []
  const seen = new Set<number>()
  const byX = points.map((_, i) => i).sort((a, b) => points[a]![0] - points[b]![0])
  let work = 0
  function limit() {
    if (++work > 10000000) throw Error('Reduce DXF constraint density')
  }
  for (const path of paths) {
    const indices = [path.indices[0]!]
    pathsWithNodes.push({ ...path, indices })
    for (let i = 1; i < path.indices.length; i++) {
      const u = path.indices[i - 1]!,
        v = path.indices[i]!,
        a = points[u]!,
        b = points[v]!
      const lo = Math.min(a[0], b[0]),
        hi = Math.max(a[0], b[0])
      const axis = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? 0 : 1
      const cuts = [u, v]
      let l = 0,
        r = byX.length
      while (l < r) {
        const m = (l + r) >> 1
        if (points[byX[m]!]![0] < lo) l = m + 1
        else r = m
      }
      for (; l < byX.length; l++) {
        const j = byX[l]!,
          p = points[j]!
        if (p[0] > hi) break
        limit()
        if (
          j === u ||
          j === v ||
          p[1] < Math.min(a[1], b[1]) ||
          p[1] > Math.max(a[1], b[1]) ||
          side(a, b, p) !== 0
        )
          continue
        const z = along(a, b, (p[axis] - a[axis]) / (b[axis] - a[axis]))[2]
        if (Math.abs(p[2] - z) > 0.500001)
          throw Error(
            'Elevation conflict on segment · ' +
              path.layer +
              ' · XYZ (mm) ' +
              p +
              ' · Z ' +
              Math.round(z),
          )
        cuts.push(j)
      }
      cuts.sort((x, y) => points[x]![axis] - points[y]![axis])
      if (cuts[0] !== u) cuts.reverse()
      indices.push(...cuts.slice(1))
      for (let k = 1; k < cuts.length; k++) {
        const x = cuts[k - 1]!,
          y = cuts[k]!,
          id = key(x, y)
        if (seen.has(id)) continue
        seen.add(id)
        edges.push(points[x]![0] <= points[y]![0] ? [x, y] : [y, x])
      }
    }
  }
  edges.sort(([x], [y]) => points[x]![0] - points[y]![0])
  for (let i = 0; i < edges.length; i++) {
    const [u, v] = edges[i]!,
      a = points[u]!,
      b = points[v]!
    for (let j = i + 1; j < edges.length; j++) {
      const [x, y] = edges[j]!,
        c = points[x]!,
        d = points[y]!
      if (c[0] > b[0]) break
      limit()
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0)
        throw Error(
          'Crossing DXF lines need a shared vertex · XYZ (mm) ' +
            a +
            ' → ' +
            b +
            ' / ' +
            c +
            ' → ' +
            d,
        )
    }
  }
  return { edges, pathsWithNodes }
}
export function surveyTin(points: Point[], paths: SurveyPath[]) {
  const mesh = Delaunator.from(points)
  if (!mesh.triangles.length) throw Error('Need three non-collinear points')
  const { edges, pathsWithNodes } = constraints(points, paths)
  if (edges.length) new Constrainautor(mesh, edges)
  const faces: Point[] = []
  const actual = new Set<number>()
  const indices = mesh.triangles
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]!,
      b = indices[i + 1]!,
      c = indices[i + 2]!
    if (!side(points[a]!, points[b]!, points[c]!)) throw Error('Degenerate TIN face')
    // robust-predicates uses a downward screen Y axis. Store CCW in world XY.
    faces.push(side(points[a]!, points[b]!, points[c]!) < 0 ? [a, b, c] : [a, c, b])
    actual.add(key(a, b)).add(key(b, c)).add(key(c, a))
  }
  if (new Set(indices).size !== points.length || edges.some(([a, b]) => !actual.has(key(a, b))))
    throw Error('TIN omitted vertices or constraints')

  function sample(x: number, y: number, radius = Infinity) {
    const p: Point = [x, y, 0]
    for (const face of faces) {
      const a = points[face[0]]!,
        b = points[face[1]]!,
        c = points[face[2]]!
      if (
        x < Math.min(a[0], b[0], c[0]) ||
        x > Math.max(a[0], b[0], c[0]) ||
        y < Math.min(a[1], b[1], c[1]) ||
        y > Math.max(a[1], b[1], c[1])
      )
        continue
      const u = side(b, c, p),
        v = side(c, a, p),
        w = side(a, b, p)
      if (Math.min(u, v, w) < 0 && Math.max(u, v, w) > 0) continue
      const distance = (q: Point) => Math.hypot(x - q[0], y - q[1])
      const distanceMm = Math.max(u ? distance(a) : 0, v ? distance(b) : 0, w ? distance(c) : 0)
      if (distanceMm > radius) return null
      const z = (a[2] * u + b[2] * v + c[2] * w) / (u + v + w)
      return {
        z: Math.round(z),
        distanceMm,
        method: distanceMm === 0 ? 'measured' : u * v * w === 0 ? 'edge' : 'tin',
      }
    }
    return null
  }
  return { faces, edges, sample, paths: pathsWithNodes }
}

// The residual is linear between grid boundaries and cell diagonals.
export function lineFit(grid: TerrainGrid, points: Point[], edges: Edge[]) {
  let maxMm: number | null = null
  for (const [a, b] of edges) {
    for (const [x, y, z] of stations(grid, points[a]!, points[b]!)) {
      const h = grade(grid, x, y, 'existing')
      if (h !== null) maxMm = Math.max(maxMm ?? 0, Math.abs(h - z))
    }
  }
  return maxMm
}
