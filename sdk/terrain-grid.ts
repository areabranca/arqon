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
// The SW–NE diagonal is identical for sampling, takeoff, IFC and Studio.
export function grade(t: TerrainGrid, x: number, y: number, stage: Surface = 'proposed') {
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
function positive(a: number, b: number, c: number): number {
  if (a <= 0) return 0
  if (c >= 0) return (a + b + c) / 3
  if (b > 0) return (a + b + c) / 3 + positive(-c, -b, -a)
  return (a / 3) * (a / (a - b)) * (a / (a - c))
}
export function earthworks(t: TerrainGrid) {
  let cutM3 = 0,
    fillM3 = 0,
    areaM2 = 0
  const { vertices, faces } = terrainMesh(t, 'existing')
  for (const face of faces) {
    const [a, b, c] = face.map((i) => vertices[i]!) as [Point, Point, Point]
    const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2
    const [hi, mid, lo] = face
      .map((i) => (t.proposed[i]! - t.existing[i]!) / 1000)
      .sort((a, b) => b - a) as Point
    areaM2 += area
    fillM3 += area * positive(hi, mid, lo)
    cutM3 += area * positive(-lo, -mid, -hi)
  }
  return { areaM2, cutM3, fillM3, netFillM3: fillM3 - cutM3 }
}
export const along = (a: Point, b: Point, k: number): Point => [
  a[0] + k * (b[0] - a[0]),
  a[1] + k * (b[1] - a[1]),
  a[2] + k * (b[2] - a[2]),
]
// Split at all grid lines, then at the one possible diagonal in each interval.
export function stations(t: TerrainGrid, a: Point, b: Point) {
  const cuts = new Set([0, 1])
  for (const k of [0, 1] as const)
    if (b[k] !== a[k])
      for (const x of k ? t.ys : t.xs) {
        const f = (x - a[k]) / (b[k] - a[k])
        if (f > 0 && f < 1) cuts.add(f)
      }
  const pts = [...cuts].sort((a, b) => a - b)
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
  return [...cuts].sort((a, b) => a - b).map((f) => along(a, b, f))
}
