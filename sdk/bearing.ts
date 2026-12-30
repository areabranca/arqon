import clip, { type MultiPolygon as Shape, type Pair } from 'polygon-clipping'
import type { Box, Surface } from './supports.js'
import type { Model, Wall } from './model.js'
import { assemblySystem } from './physical.js'

type Axis = { id: string; w: Wall; z: number }
type Footprint = Pick<Box, 'x' | 'y' | 'width' | 'depth'>
type Face = {
  id: string
  face: 'base' | 'top' | 'start' | 'end'
  z: number
  alongX: boolean
  shape: Shape
  kind: Box['kind']
  height: number
}
const near = (x: number, y: number) => Math.abs(x - y) < 1e-6
const round = (x: number) => Math.round(x * 1e9) / 1e9
const rect = ({ x, y, width: w, depth: d }: Footprint): Shape => [
  [
    [
      [x, y],
      [x + w, y],
      [x + w, y + d],
      [x, y + d],
      [x, y],
    ],
  ],
]
const union = (a: Shape[]) => (a.length ? clip.union(a[0]!, ...a.slice(1)) : [])
function bounds(shape: Shape) {
  let x = Infinity,
    y = Infinity,
    r = -Infinity,
    t = -Infinity
  for (const poly of shape)
    for (const ring of poly)
      for (const [a, b] of ring) {
        x = Math.min(x, a)
        y = Math.min(y, b)
        r = Math.max(r, a)
        t = Math.max(t, b)
      }
  return { x, y, width: r - x, depth: t - y }
}
// Translate before accumulating first moments to preserve precision on offset plans.
export function moments(shape: Shape) {
  let area = 0,
    mx = 0,
    my = 0
  const [ox, oy] = shape[0]?.[0]?.[0] ?? [0, 0]
  for (const poly of shape)
    for (const [index, ring] of poly.entries()) {
      let a = 0,
        cx = 0,
        cy = 0
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i]!,
          q = ring[(i + 1) % ring.length]!,
          x = p[0] - ox,
          y = p[1] - oy,
          u = q[0] - ox,
          v = q[1] - oy,
          c = x * v - u * y
        a += c
        cx += c * (x + u)
        cy += c * (y + v)
      }
      const sign = (index === 0 ? 1 : -1) * Math.sign(a)
      area += (sign * a) / 2
      mx += (sign * cx) / 6
      my += (sign * cy) / 6
    }
  const centroid: Pair | null = area > 1e-10 ? [round(ox + mx / area), round(oy + my / area)] : null
  return { area: round(Math.max(0, area)), centroid }
}
export function bearings(
  m: Model,
  axes: Axis[],
  boxes: Box[],
  plates: Surface[],
  roofs: Surface[],
) {
  const faces: Face[] = []
  for (const b of boxes) {
    if (b.kind === 'wall' || b.kind === 'footing') continue
    const alongX = b.width >= b.depth
    if (b.kind === 'column') faces.push({ ...b, shape: rect(b), alongX, face: 'base' })
    else {
      const size = Math.min(b.width, b.depth, Math.max(b.width, b.depth) / 2)
      for (const end of [false, true])
        faces.push({
          ...b,
          alongX,
          face: end ? 'end' : 'start',
          shape: rect({
            ...b,
            x: b.x + (end && alongX ? b.width - size : 0),
            y: b.y + (end && !alongX ? b.depth - size : 0),
            width: alongX ? size : b.width,
            depth: alongX ? b.depth : size,
          }),
        })
    }
  }
  const lookup = new Map(axes.map((a) => [a.id, a]))
  const solids = new Map<string, Box[]>()
  for (const b of boxes)
    if (b.kind === 'wall') {
      const list = solids.get(b.id) ?? []
      list.push(b)
      solids.set(b.id, list)
    }
  for (const { id, w, z } of axes)
    for (const face of ['base', 'top'] as const) {
      const h = face === 'base' ? z : z + w.height
      const pieces = (solids.get(id) ?? []).filter((b) =>
        near(face === 'base' ? b.z : b.z + b.height, h),
      )
      if (pieces.length)
        faces.push({
          id,
          face,
          z: h,
          alongX: w.alongX,
          kind: 'wall',
          height: Math.min(...pieces.map((p) => p.height)),
          shape: union(pieces.map(rect)),
        })
    }
  const mats = new Map(m.assemblies.map((a) => [a.id, a.layers]))
  function layers(id: string, shape: Shape) {
    const a = lookup.get(id)
    if (!a) return []
    const { w } = a,
      side = w.sides[0]?.split('.').pop()
    if (w.sides.length !== 1 || !side || !['north', 'south', 'east', 'west'].includes(side))
      return []
    const sign = side === 'north' || side === 'east' ? -1 : 1
    let start = w.axis - (sign * w.thickness) / 2
    const b = bounds(shape)
    return (mats.get(w.assembly ?? '') ?? []).map((l) => {
      const end = start + sign * l.thickness,
        lo = Math.min(start, end)
      start = end
      const strip = rect(
        w.alongX ? { ...b, y: lo, depth: l.thickness } : { ...b, x: lo, width: l.thickness },
      )
      return {
        material: l.material,
        mm: round(l.thickness * 1000),
        shape: clip.intersection(shape, strip),
      }
    })
  }
  let work = 0
  return faces.map((f) => {
    const up = f.face === 'top',
      nominal = moments(f.shape),
      extent = bounds(f.shape)
    const supports: {
      id: string
      shape: Shape
      height: number
      kind: Box['kind'] | 'slab' | 'roof'
      outline: Shape
      via: string | null
      offset: number
    }[] = []
    const touch = (b: Box, z: number) =>
      b.id !== f.id &&
      near(up ? b.z : b.z + b.height, z) &&
      b.x < extent.x + extent.width &&
      b.y < extent.y + extent.depth &&
      b.x + b.width > extent.x &&
      b.y + b.depth > extent.y
    function add(b: Box, via: Surface | null, mask: Shape) {
      const shape = clip.intersection(mask, rect(b))
      if (shape.length)
        supports.push({
          id: b.id,
          kind: b.kind,
          outline: rect(b),
          shape,
          height: b.height,
          via: via?.id ?? null,
          offset: via ? via.top - via.z : 0,
        })
    }
    for (const b of boxes) if (touch(b, f.z)) add(b, null, f.shape)
    for (const s of up ? [...plates, ...roofs] : plates) {
      if (!near(up ? s.z : s.top, f.z)) continue
      const shape = clip.intersection(f.shape, [s.ring, ...s.holes])
      if (!shape.length) continue
      supports.push({
        id: s.id,
        kind: roofs.includes(s) ? 'roof' : 'slab',
        outline: [[s.ring, ...s.holes]],
        shape,
        height: s.top - s.z,
        via: null,
        offset: 0,
      })
      if (roofs.includes(s)) continue
      work += boxes.length
      if (work > 15000000) throw Error('Too many bearing pairs')
      for (const b of boxes) if (touch(b, up ? s.top : s.z)) add(b, s, shape)
    }
    const direct = union(supports.filter((s) => !s.via).map((s) => s.shape))
    const projected = union(
      supports.filter((s) => s.kind !== 'slab' && s.kind !== 'roof').map((s) => s.shape),
    )
    function measure(shape: Shape) {
      const { area, centroid } = moments(shape)
      const offsetMm: Pair | null =
        centroid && nominal.centroid
          ? [
              round(1000 * (centroid[0] - nominal.centroid[0])),
              round(1000 * (centroid[1] - nominal.centroid[1])),
            ]
          : null
      return {
        shape,
        area,
        centroid,
        offsetMm,
        coverage: nominal.area ? round(area / nominal.area) : 0,
        status: !area ? 'none' : area < nominal.area - 1e-9 ? 'partial-contact' : 'full',
      }
    }
    const peers = supports.flatMap((s) => layers(s.id, s.shape))
    const bands = layers(f.id, f.shape).map((l) => ({
      ...l,
      area: moments(l.shape).area,
      contactArea: moments(clip.intersection(l.shape, direct)).area,
      sameMaterialArea: moments(
        clip.intersection(
          l.shape,
          union(peers.filter((p) => p.material === l.material).map((p) => p.shape)),
        ),
      ).area,
    }))
    const axis = lookup.get(f.id)
    return {
      ...f,
      slices:
        f.kind === 'wall'
          ? (solids.get(f.id) ?? [])
              .filter((s) => near(up ? s.z + s.height : s.z, f.z))
              .map((s) => ({ shape: rect(s), height: s.height }))
          : [{ shape: f.shape, height: f.height }],
      extent,
      nominal,
      direct: measure(direct),
      projected: measure(projected),
      supports,
      layers: bands,
      system: axis ? (assemblySystem(m, axis.w) ?? null) : null,
    }
  })
}
