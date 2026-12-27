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

type Triple = [number, number, number]
type Surface = { vertices: Triple[]; faces: Triple[] }

// GPU clipping leaves open shells. Fill the horizontal cut in floor-local
// coordinates so a top-down camera sees the section instead of the slab.
export function planSection(mesh: Surface, height: number): Surface {
  type Edge = (x: number) => number
  const events = new Map<number, { start: Edge[]; end: Edge[] }>()
  function event(x: number) {
    if (!events.has(x)) events.set(x, { start: [], end: [] })
    return events.get(x)!
  }
  for (const face of mesh.faces) {
    const hits: [number, number][] = []
    for (let i = 0; i < 3; i++) {
      let a = mesh.vertices[face[i]!]!,
        b = mesh.vertices[face[(i + 1) % 3]!]!
      // Always interpolate shared edges from the lower vertex. The half-open
      // interval samples the solid just above a sill or opening head.
      if (a[2] > b[2]) [a, b] = [b, a]
      if (height < a[2] || height >= b[2]) continue
      const t = (height - a[2]) / (b[2] - a[2])
      hits.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
    }
    if (hits.length !== 2) continue
    hits.sort((a, b) => a[0] - b[0])
    const [x, y] = hits[0]!,
      [u, v] = hits[1]!
    if (x === u) continue
    const edge = (s: number) => y + ((s - x) / (u - x)) * (v - y)
    event(x).start.push(edge)
    event(u).end.push(edge)
  }

  // Between successive endpoints the order is fixed. Even-odd pairs
  // describe trapezoids, including around holes and disconnected piers.
  const active = new Set<Edge>()
  const vertices: Triple[] = [],
    faces: Triple[] = []
  const xs = [...events.keys()].sort((a, b) => a - b)
  for (let i = 1; i < xs.length; i++) {
    const x = xs[i - 1]!,
      u = xs[i]!,
      mid = (x + u) / 2
    const { start, end } = events.get(x)!
    for (const edge of end) active.delete(edge)
    for (const edge of start) active.add(edge)
    const edges = [...active].sort((a, b) => a(mid) - b(mid))
    for (let j = 1; j < edges.length; j += 2) {
      const lo = edges[j - 1]!,
        hi = edges[j]!,
        k = vertices.length
      vertices.push([x, lo(x), height], [u, lo(u), height], [u, hi(u), height], [x, hi(x), height])
      if (hi(u) > lo(u)) faces.push([k, k + 1, k + 2])
      if (hi(x) > lo(x)) faces.push([k, k + 2, k + 3])
    }
  }
  return { vertices, faces }
}
