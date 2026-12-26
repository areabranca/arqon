import * as T from 'three'

// Intersect world-space triangles, then project the trace onto a millimetre grid.
export function sectionSVG(
  meshes: T.Mesh[],
  plane: T.Plane,
  axis: 'X' | 'Y' | 'Z',
  reverse: boolean,
) {
  const paths = new Set<string>()
  let l = Infinity,
    r = -Infinity,
    t = Infinity,
    b = -Infinity
  for (const mesh of meshes) {
    if (!mesh.visible || mesh.renderOrder === 10) continue
    mesh.updateWorldMatrix(true, false)
    const {
      index,
      attributes: { position },
    } = mesh.geometry
    if (!position) continue
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      const ps = [0, 1, 2].map((k) =>
        new T.Vector3()
          .fromBufferAttribute(position, index?.getX(i + k) ?? i + k)
          .applyMatrix4(mesh.matrixWorld),
      )
      const hits: number[][] = []
      ps.forEach((p, k) => {
        const q = ps[(k + 1) % 3]!,
          a = plane.distanceToPoint(p),
          d = plane.distanceToPoint(q)
        if (a < 0 === d < 0) return
        const v = p.clone().lerp(q, a / (a - d))
        hits.push([
          Math.round((axis === 'X' ? -v.z : v.x) * 1000) * (reverse ? -1 : 1),
          Math.round((axis === 'Z' ? v.z : -v.y) * 1000),
        ])
      })
      const pair = hits.map((p) => p.join(',')).sort()
      if (pair.length !== 2 || pair[0] === pair[1]) continue
      paths.add('M' + pair.join('L'))
      for (const p of hits) {
        l = Math.min(l, p[0]!)
        r = Math.max(r, p[0]!)
        t = Math.min(t, p[1]!)
        b = Math.max(b, p[1]!)
      }
    }
  }
  if (!paths.size) throw Error('Empty section')
  const w = r - l,
    h = b - t,
    s = Math.max(w, h) / 50,
    pad = s * 6
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="${Math.round((1400 * (h + 2 * pad)) / (w + 2 * pad))}" viewBox="${l - pad} ${t - pad} ${w + 2 * pad} ${h + 2 * pad}" font-family="sans-serif" font-size="${s}" fill="#12635e">
 <rect x="${l - pad}" y="${t - pad}" width="${w + 2 * pad}" height="${h + 2 * pad}" fill="white"/>
 <text x="${l}" y="${t - 2 * s}">ARQON / ${axis} = ${Math.round(1000 * plane.constant * (reverse ? -1 : 1))} mm</text>
 <path fill="none" stroke="#1b303a" stroke-width="${s / 9}" d="${[...paths].join('')}"/>
 <path fill="none" stroke="#12635e" stroke-width="${s / 16}" d="M${l} ${b + 2 * s}h${w}M${l} ${b + s}v${2 * s}M${r} ${b + s}v${2 * s}M${r + 2 * s} ${t}v${h}M${r + s} ${t}h${2 * s}M${r + s} ${b}h${2 * s}"/>
 <g text-anchor="middle"><text x="${l + w / 2}" y="${b + 3.5 * s}">${w} mm</text><text transform="translate(${r + 3.5 * s} ${t + h / 2}) rotate(-90)">${h} mm</text></g></svg>`
}
