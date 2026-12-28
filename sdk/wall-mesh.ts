import type { Wall } from './model.js'
type XYZ = [number, number, number]
type Mesh = { vertices: XYZ[]; faces: XYZ[] }

export function conventional(w: Wall): Mesh[] {
  const angle = Math.atan2(w.to[1] - w.from[1], w.to[0] - w.from[0]),
    c = Math.cos(angle),
    s = Math.sin(angle)
  return w.solids.map((part) => {
    const vertices: XYZ[] = [],
      faces: XYZ[] = []
    for (const z of [part.bottom, part.top]) {
      for (const [u, v] of [
        [part.start, -1],
        [part.end, -1],
        [part.end, 1],
        [part.start, 1],
      ] as const) {
        const offset = (v * w.thickness) / 2
        const slope = u === w.solidStart ? w.mitre?.[0] : u === w.solidEnd ? w.mitre?.[1] : 0
        const x = u - w.start + (slope ?? 0) * offset
        vertices.push([
          w.from[0] + c * x - s * offset,
          w.from[1] + s * x + c * offset,
          z + (w.baseOffset ?? 0),
        ])
      }
    }
    faces.push([0, 1, 2], [0, 2, 3], [4, 5, 6], [4, 6, 7])
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      faces.push([i, j, j + 4], [i, j + 4, i + 4])
    }
    return { vertices, faces }
  })
}
