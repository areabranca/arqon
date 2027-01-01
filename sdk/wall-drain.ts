import { formMesh } from './forms.js'
import type { WallDrain } from './model.js'
import type { Point } from './terrain-grid.js'
import type { XY } from './pad-geometry.js'
import type { Mesh } from './grading.js'

// Endpoints are local metres. The circular pipe and its void use exactly
// the same ring. The outer geotextile is an open, zero-thickness wrap.
export function wallDrain(d: WallDrain, a: Point, b: Point) {
  const lengthM = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const [x, y, z] = b.map((v, i) => (v - a[i]!) / lengthM) as Point
  const h = Math.hypot(x, y),
    u = -y / h,
    v = x / h
  const r = d.diameter / 2000,
    s = r + d.gravel / 1000
  const circle = Array.from(
    { length: 32 },
    (_, i): XY => [r * Math.cos((i * Math.PI) / 16), r * Math.sin((i * Math.PI) / 16)],
  )
  const square: XY[] = [
    [-s, -s],
    [s, -s],
    [s, s],
    [-s, s],
  ]
  function sweep(boundary: XY[], voids: XY[][] = []): Mesh {
    const mesh = formMesh({
      id: 'Drain',
      role: 'solid',
      plane: 'xy',
      shift: [0, 0],
      at: 0,
      depth: lengthM,
      volume: 0,
      boundary,
      cuts: voids.map((boundary) => ({ boundary, depth: lengthM })),
    })
    mesh.vertices = mesh.vertices.map(([p, q, t]) => [
      a[0] + u * p - z * v * q + x * t,
      a[1] + v * p + z * u * q + y * t,
      a[2] + h * q + z * t,
    ])
    return mesh
  }
  const drain = sweep(circle)
  const gravel = d.gravel ? sweep(square, [circle]) : null
  const fabric = d.fabric ? sweep(square) : null
  if (fabric)
    fabric.faces = fabric.faces.filter(
      (face) => face.some((i) => i < 4) && face.some((i) => i >= 4),
    )
  return {
    drain,
    get envelope() {
      return d.gravel ? sweep(square) : drain
    },
    gravel,
    fabric,
    lengthM,
    gravelM3: d.gravel ? (4 * s * s - Math.PI * r * r) * lengthM : 0,
    fabricM2: d.fabric ? 8 * s * lengthM : 0,
  }
}
