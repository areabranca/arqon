import * as T from 'three'
import type { catchments } from '../sdk/catchments.js'
export type Study = ReturnType<typeof catchments>[number]
export const basinColor = (target: string) =>
  target.startsWith('outlet/')
    ? ['#2278bc', '#089681', '#7251aa', '#a07220', '#92618f', '#457735'][
        Number(target.split('/')[1]) % 6
      ]!
    : '#de5027'
export const seamColor = {
  valley: '#183953',
  ridge: '#ffcf73',
  hip: '#f79254',
  boundary: '#193e43',
  transfer: '#709baf',
}
type Point = [number, number, number]
export function roofMeshes(c: Study, map: boolean) {
  const layers = new Map<string, number[]>()
  function triangle(color: string, a: Point, b: Point, d: Point) {
    const data = layers.get(color) ?? []
    for (const p of [a, b, d]) data.push(p[0], p[2], -p[1])
    layers.set(color, data)
  }
  for (const p of [...c.planes, ...c.terminals]) {
    const { vertices, faces } = p.mesh
    for (const [a, b, d] of faces) {
      if (map && 'face' in p && vertices.length===6 && [a, b, d].every((i) => i >= 3)) continue
      triangle('face' in p ? '#68828a' : '#102938', vertices[a]!, vertices[b]!, vertices[d]!)
    }
  }
  if (map) {
    const pos = (n: number) => c.spec.points[n]!.map((v) => v / 1000) as Point
    const extent = Math.sqrt(c.planM2)
    function stroke(a: Point, b: Point, width: number, color: string, arrow = false) {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        l = Math.hypot(dx, dy)
      if (!l) return
      const pt = (f: number, w: number): Point => [
        a[0] + f * dx - (w * dy) / l,
        a[1] + f * dy + (w * dx) / l,
        a[2] + f * (b[2] - a[2]) + 0.006,
      ]
      const end = arrow ? 0.74 : 1
      triangle(color, pt(0, width), pt(0, -width), pt(end, width))
      triangle(color, pt(0, -width), pt(end, -width), pt(end, width))
      if (arrow) triangle(color, pt(0.72, 4 * width), pt(0.72, -4 * width), pt(1, 0))
    }
    for (const r of c.regions) {
      if(c.planes[r.face]!.mesh.vertices.length>6)continue
      const points = r.polygon
      for (let i = 2; i < points.length; i++)
        triangle(basinColor(r.target), points[0]!, points[i - 1]!, points[i]!)
    }
    for (const e of c.edges)
      if (e.kind !== 'transfer') stroke(pos(e.a), pos(e.b), extent * 0.0025, seamColor[e.kind])
    for (const p of c.planes) {
      if (!p.slope||p.mesh.vertices.length>6) continue
      const pts = c.spec.faces[p.face]!.map(pos)
      const mid = [0, 1, 2].map((i) => pts.reduce((s, v) => s + v[i]! / 3, 0)) as Point
      const dist = Math.min(
        ...p.sides.map((s) => {
          const [x, y] = pos(s.a),
            [u, v] = pos(s.b)
          return (
            Math.abs((u - x) * (mid[1] - y) - (v - y) * (mid[0] - x)) / Math.hypot(u - x, v - y)
          )
        }),
      )
      const dt = (dist * 0.82) / Math.hypot(p.dx, p.dy)
      const shift = (t: number): Point => [
        mid[0] + p.dx * t,
        mid[1] + p.dy * t,
        mid[2] + (p.dx * p.dx + p.dy * p.dy) * t,
      ]
      stroke(shift(dt), shift(-dt), dist * 0.029, '#ffffff', true)
    }
  }
  return [...layers].map(([color, points]) => {
    const shape = new T.BufferGeometry()
    shape.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    shape.computeVertexNormals()
    return new T.Mesh(
      shape,
      new T.MeshStandardMaterial({ color, side: T.DoubleSide, roughness: 0.9 }),
    )
  })
}
