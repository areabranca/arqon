import type { Run } from './site-walls.js'
import { rectangleDXF } from './exchange.js'
type Shape = {
  x: number
  y: number
  w: number
  h: number
  layer: string
  fill: string
  polygon?: [number, number][]
}
export function siteDrawing(r: Run, section = false) {
  const sample =
    r.pieces.find((p) => p.role === 'wall' || p.role === 'panel') ??
    r.pieces.find((p) => p.role === 'post')!
  const at = (sample.a + sample.b) / 2
  const shapes: Shape[] = r.pieces.flatMap((p) => {
    if (section && (at < p.a || at >= p.b)) return []
    return [
      {
        x: section ? -p.w / 2 : p.a,
        y: p.z,
        w: section ? p.w : p.b - p.a,
        h: p.h,
        layer: 'SITE_' + p.role.toUpperCase(),
        fill: p.color,
      },
    ]
  })
  const i = r.profile.findIndex(([x]) => x >= at)
  const [x0, z0] = r.profile[i - 1]!
  const [x1, z1] = r.profile[i]!
  const grade = z0 + ((z1 - z0) * (at - x0)) / (x1 - x0)
  const levels: [number, number][] = section
    ? [
        [-600, grade],
        [0, grade],
        [0, grade + (r.spec.retained ?? 0)],
        [600, grade + (r.spec.retained ?? 0)],
      ]
    : r.profile
  const left = section ? -600 : 0,
    width = section ? 1200 : r.lengthMm
  const h = Math.max(...shapes.map((p) => p.y + p.h)),
    low = Math.min(...shapes.map((p) => p.y), ...levels.map((q) => q[1]))
  const scale = Math.max(width / 950, (h - low) / 460, 1)
  const dxf = rectangleDXF([
    ...shapes,
    ...levels.slice(1).flatMap(([x, y], i) => {
      const [u, v] = levels[i]!
      if (u === x && v === y) return []
      const polygon: [number, number][] = [
        [u, v],
        [x, y],
        ...(x === u
          ? ([
              [x + 1, y],
              [u + 1, v],
            ] as [number, number][])
          : ([
              [x, y - 1],
              [u, v - 1],
            ] as [number, number][])),
      ]
      return [{ x: u, y: v, w: 1, h: 1, layer: 'SITE_GRADE', fill: '#000', polygon }]
    }),
  ])
  const X = (x: number) => 40 + (x - left) / scale,
    Y = (z: number) => 65 + (h - z) / scale
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1030" height="${Y(low) + 68}" viewBox="0 0 1030 ${Y(low) + 68}"><rect width="100%" height="100%" fill="#f7faf9"/><g font-family="sans-serif" fill="#183c38"><text x="40" y="33" font-size="21">ARQON  /  ${r.spec.id} · ${section ? 'Corte · ' + Math.round(at) + ' mm' : 'Alçado · ' + r.lengthMm + ' mm'}</text>${shapes.map((p) => `<rect x="${X(p.x)}" y="${Y(p.y + p.h)}" width="${p.w / scale}" height="${p.h / scale}" fill="${p.fill}" stroke="#30434a" stroke-width=".8"/>`).join('')}<polyline fill="none" stroke="#ba5424" stroke-width="2.5" points="${levels.map(([x, z]) => X(x) + ',' + Y(z)).join(' ')}"/><text x="40" y="${Y(low) + 42}" font-size="17">Terreno · cotas em mm   /   ${section ? 'Retenção ' + (r.spec.retained ?? 0) : r.spec.levels.slice(0, 10).join(' → ') + (r.spec.levels.length > 10 ? ' …' : '')}</text></g></svg>`
  return { svg, dxf, shapes }
}
