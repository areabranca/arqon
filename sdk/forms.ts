import earcut from 'earcut'
import type { Form, Model } from './model.js'

type Point = [number, number, number]
type Ring = [number, number][]
export function formMesh(form: Form, layer?: number) {
  if (form.pitch) return pitched(form)
  if (form.detailing) return sweptMesh(form.detailing, layer)
  const vertices: Point[] = [],
    faces: Point[] = [],
    index = new Map<string, number>()
  function vertex([x, y]: Ring[number], d: number) {
    const u = x + (form.shift[0] * d) / form.depth,
      v = y + (form.shift[1] * d) / form.depth,
      w = form.at + d
    const p: Point = form.plane === 'xy' ? [u, v, w] : form.plane === 'xz' ? [u, w, v] : [w, u, v]
    const key = p.map((x) => Math.round(x * 1e9)).join(',')
    if (!index.has(key)) index.set(key, vertices.push(p) - 1)
    return index.get(key)!
  }
  function face(a: number, b: number, c: number, reverse = false) {
    faces.push(reverse !== (form.plane === 'xz') ? [a, c, b] : [a, b, c])
  }
  function cap(rings: Ring[], d: number, reverse: boolean) {
    const points = rings.flat()
    let n = 0
    const holes = rings.slice(0, -1).map((r) => (n += r.length))
    const ids = points.map((p) => vertex(p, d))
    const triangles = earcut(points.flat(), holes)
    for (let i = 0; i < triangles.length; i += 3)
      face(ids[triangles[i]!]!, ids[triangles[i + 1]!]!, ids[triangles[i + 2]!]!, reverse)
  }
  function sides(ring: Ring, d: number, reverse: boolean) {
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length]!
      const a = vertex(p, 0),
        b = vertex(q, 0),
        c = vertex(q, d),
        e = vertex(p, d)
      face(a, b, c, reverse)
      face(a, c, e, reverse)
    })
  }
  cap([form.boundary, ...form.cuts.map((c) => c.boundary)], 0, true)
  cap(
    [form.boundary, ...form.cuts.filter((c) => c.depth === form.depth).map((c) => c.boundary)],
    form.depth,
    false,
  )
  sides(form.boundary, form.depth, false)
  for (const c of form.cuts) {
    sides(c.boundary, c.depth, true)
    if (c.depth < form.depth) cap([c.boundary], c.depth, true)
  }
  return { vertices, faces }
}
export function formSchedule(model: Model) {
  return model.floors.flatMap((f) =>
    (f.forms ?? []).map((g) => ({
      key: f.name + '.' + g.id,
      role: g.role,
      volumeM3: g.volume,
      openings: g.detailing?.openings.length ?? g.cuts.filter((c) => c.depth === g.depth).length,
      recesses: g.cuts.filter((c) => c.depth < g.depth).length,
    })),
  )
}

// Generate one boundary shell per layer. Shared interface triangles cancel
// when the caller requests the complete wall, including stepped reveals.
function sweptMesh(detail: NonNullable<Form['detailing']>, layer?: number) {
  const vertices: Point[] = [],
    ids = new Map<string, number>(),
    surface = new Map<string, Point>()
  function vertex(p: Point) {
    const key = p.map((x) => Math.round(x * 1e9)).join(',')
    if (!ids.has(key)) ids.set(key, vertices.push(p) - 1)
    return ids.get(key)!
  }
  function triangle(t: Point) {
    const key = [...t].sort((a, b) => a - b).join(',')
    if (!surface.delete(key)) surface.set(key, t)
  }
  function quad(a: number, b: number, c: number, d: number, reverse = false) {
    triangle(reverse ? [a, c, b] : [a, b, c])
    triangle(reverse ? [a, d, c] : [a, c, d])
  }
  const levels = [
    ...new Set([
      0,
      ...detail.openings.flatMap((o) => [o.sill, o.head, o.head + (o.hosted?.lintel ?? 0)]),
    ]),
  ].sort((a, b) => a - b)
  const layers = layer === undefined ? detail.layers : [detail.layers[layer]]
  for (const band of layers) {
    if (!band) throw Error('Unknown wall layer')
    const stations = band.stations
    const cut = stations.map((_, i) => detail.openings.find((o) => o.start <= i && i < o.end))
    function solid(i: number, j: number) {
      if (i < 0 || i >= stations.length - 1 || j < 0 || j >= levels.length) return false
      const z0 = levels[j]!
      if (
        detail.openings.some(
          (o) =>
            o.hosted &&
            o.hosted.left <= i &&
            i < o.hosted.right &&
            z0 >= o.head &&
            z0 < o.head + o.hosted.lintel,
        )
      )
        return false
      const opening = cut[i],
        z = levels[j]!
      return !opening || z < opening.sill || z >= opening.head
    }
    function corners(i: number, j: number) {
      const [x, y, u, v, top] = stations[i]!,
        z = levels[j] ?? (band!.crown ? 0 : top)
      return [vertex([x, y, z]), vertex([u, v, z])] as const
    }
    for (let i = 0; i < stations.length - 1; i++)
      for (let j = 0; j < levels.length; j++) {
        if (!solid(i, j)) continue
        const [a, d] = corners(i, j),
          [b, c] = corners(i + 1, j),
          [A, D] = corners(i, j + 1),
          [B, C] = corners(i + 1, j + 1)
        const cap = j === levels.length - 1 ? band.crown?.[i] : null
        if (cap) {
          // Split the sides at every ridge and valley on the cap perimeter.
          const points = new Set<number>()
          for (const tri of cap) {
            const ids = tri.map(vertex) as Point
            ids.forEach((id) => points.add(id))
            triangle(ids)
          }
          function side(start: number, end: number, reverse = false) {
            const [x, y] = vertices[start]!,
              [u, v] = vertices[end]!,
              dx = u - x,
              dy = v - y
            const edge = [...points]
              .filter((k) => {
                const [a, b] = vertices[k]!
                return (
                  Math.abs((a - x) * dy - (b - y) * dx) < 1e-10 &&
                  (a - x) * (a - u) + (b - y) * (b - v) <= 1e-10
                )
              })
              .sort(
                (a, b) =>
                  (vertices[a]![0] - vertices[b]![0]) * dx +
                  (vertices[a]![1] - vertices[b]![1]) * dy,
              )
            const face = (a: number, b: number) => triangle(reverse ? [start, b, a] : [start, a, b])
            face(end, edge.at(-1)!)
            for (let k = edge.length - 1; k > 0; k--) face(edge[k]!, edge[k - 1]!)
          }
          side(a, b)
          side(d, c, true)
          if (!i) side(a, d, true)
          if (i === stations.length - 2) side(b, c)
          if (!solid(i, j - 1)) quad(a, b, c, d, true)
          continue
        }
        quad(a, b, B, A)
        quad(d, c, C, D, true)
        if (!solid(i, j - 1)) quad(a, b, c, d, true)
        if (!solid(i, j + 1)) quad(A, B, C, D)
        if (!solid(i - 1, j)) quad(a, d, D, A, true)
        if (!solid(i + 1, j)) quad(b, c, C, B)
      }
  }
  return { vertices, faces: [...surface.values()] }
}

// A roof is a single watertight shell, with a vertical thickness. Each
// underside triangle has a matching top face, even across a valley.
function pitched(form: Form) {
  const [x, y] = form.boundary[0]!,
    [X, Y] = form.boundary[2]!,
    z = form.at
  const a = (x + X) / 2,
    b = (y + Y) / 2,
    h = z + form.pitch!.rise
  const points: Point[] = [
    [x, y, z],
    [X, y, z],
    [X, Y, z],
    [x, Y, z],
  ]
  const skin: Point[] = []
  let rim = [0, 1, 2, 3]
  if (form.pitch!.kind === 'cross') {
    points.push([a, y, h], [X, b, h], [a, Y, h], [x, b, h], [a, b, h])
    rim = [0, 4, 1, 5, 2, 6, 3, 7]
    rim.forEach((v, i) => skin.push([v, rim[(i + 1) % rim.length]!, 8]))
  } else {
    const w = X - x,
      d = Y - y
    if (Math.abs(w - d) < 1e-8) {
      points.push([a, b, h])
      rim.forEach((v, i) => skin.push([v, (i + 1) % 4, 4]))
    } else if (w > d) {
      points.push([x + d / 2, b, h], [X - d / 2, b, h])
      skin.push([0, 1, 5], [0, 5, 4], [1, 2, 5], [2, 3, 4], [2, 4, 5], [3, 0, 4])
    } else {
      points.push([a, y + w / 2, h], [a, Y - w / 2, h])
      skin.push([0, 1, 4], [1, 2, 5], [1, 5, 4], [2, 3, 5], [3, 0, 4], [3, 4, 5])
    }
  }
  const n = points.length,
    vertices = points.concat(points.map(([u, v, t]): Point => [u, v, t + form.depth]))
  const faces: Point[] = []
  for (const [i, j, k] of skin) faces.push([i, k, j], [i + n, j + n, k + n])
  rim.forEach((i, k) => {
    const j = rim[(k + 1) % rim.length]!
    faces.push([i, j, j + n], [i, j + n, i + n])
  })
  return { vertices, faces }
}

// Reuse the host's actual stations for the reveals, curved fills and bearings.
export function hostedParts(form: Form) {
  const detail = form.detailing
  if (!detail) return []
  const first = detail.layers[0]!,
    last = detail.layers.at(-1)!
  const width = detail.layers.reduce((n, l) => n + l.thickness, 0)
  function piece(start: number, end: number, base: number, top: number, depth = width) {
    const layers =
      depth === width
        ? detail!.layers.map((b) => ({
            ...b,
            crown: null,
            stations: b.stations
              .slice(start, end + 1)
              .map(
                ([x, y, u, v]) =>
                  [x, y, u, v, top - base] as [number, number, number, number, number],
              ),
          }))
        : [
            {
              ...first,
              crown: null,
              stations: first.stations.slice(start, end + 1).map(([x, y], j) => {
                const [, , u, v] = last.stations[j + start]!
                const r = (1 - depth / width) / 2
                return [
                  x + r * (u - x),
                  y + r * (v - y),
                  u - r * (u - x),
                  v - r * (v - y),
                  top - base,
                ] as [number, number, number, number, number]
              }),
            },
          ]
    const mesh = sweptMesh({ ...detail!, layers, openings: [] })
    for (const p of mesh.vertices) p[2] += base
    return mesh
  }
  return detail.openings.flatMap((o) => {
    const f = o.hosted
    if (!f) return []
    const { innerStart: i, innerEnd: j, frame: r, depth: d } = f
    const frame = [
      piece(o.start, i, o.sill, o.head, d),
      piece(j, o.end, o.sill, o.head, d),
      piece(i, j, o.head - r, o.head, d),
    ]
    const window = f.kind === 'window'
    if (window) frame.push(piece(i, j, o.sill, o.sill + r, d))
    const panel = piece(
      i,
      j,
      o.sill + (window ? r : 0),
      o.head - r,
      Math.min(window ? 0.012 : 0.045, d),
    )
    const lintel = f.lintel ? piece(f.left, f.right, o.head, o.head + f.lintel) : null
    return [
      {
        opening: o,
        fill: f,
        frame,
        panel,
        lintel,
        voidMesh: piece(o.start, o.end, o.sill, o.head),
      },
    ]
  })
}

// Nominal U sections and circular outlets for coordination, in metres.
export function roofDrainage(form: Form) {
  const edge = form.pitch?.edge
  if (!edge?.gutter) return []
  const [x, y] = form.boundary[0]!,
    [X, Y] = form.boundary[2]!,
    g = edge.gutter,
    r = edge.downpipe / 2,
    z = form.at
  const parts: {
    kind: 'gutter' | 'downpipe'
    length: number
    mesh: ReturnType<typeof formMesh>
  }[] = []
  const t = Math.min(0.003, r / 4)
  function add(plane: string, at: number, depth: number, boundary: Ring, holes: Ring[] = []) {
    const mesh = formMesh({
      ...form,
      pitch: null,
      plane,
      at,
      depth,
      boundary,
      cuts: holes.map((boundary) => ({ boundary, depth })),
    })
    parts.push({ kind: plane === 'xy' ? 'downpipe' : 'gutter', length: depth, mesh })
  }
  function section(u: number): Ring {
    return [
      [u, z - g],
      [u + g, z - g],
      [u + g, z],
      [u + g - t, z],
      [u + g - t, z - g + t],
      [u + t, z - g + t],
      [u + t, z],
      [u, z],
    ]
  }
  for (const v of [y - g, Y]) add('yz', x - g, X - x + 2 * g, section(v))
  for (const u of [x - g, X]) add('xz', y, Y - y, section(u))
  for (const a of [x - g / 2, X + g / 2])
    for (const b of [y - g / 2, Y + g / 2]) {
      const circle = (r: number): Ring =>
        Array.from({ length: 24 }, (_, i) => [
          a + r * Math.cos((i * Math.PI) / 12),
          b + r * Math.sin((i * Math.PI) / 12),
        ])
      add('xy', 0, z - g, circle(r), [circle(r - t)])
    }
  return parts
}
