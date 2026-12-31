import {siteWalls} from './site-walls.js'
import {skylights} from './skylights.js'
import {sillSolids} from './sill-drain.js'
import {infill} from './masonry.js'
import {stormwater} from './stormwater.js'
import {catchments} from './catchments.js'
import {drainage} from './drainage.js'
import {runs} from './membranes.js'
import {authored} from './return-data.js'
import type { physical } from './physical.js'
import { crc32, deflateSync } from 'node:zlib'
import { formMesh } from './forms.js'
import { conventional } from './wall-mesh.js'
import { slabs } from './details.js'
import { slatPieces } from './slats.js'
import type { Model } from './model.js'

type Point = [number, number, number]
type Ring = [number, number][]
type Triangle = [Point, Point, Point, number]
const width = 1024,
  height = 768
function chunk(name: string, bytes: Buffer) {
  const data = Buffer.concat([Buffer.from(name), bytes])
  const out = Buffer.alloc(data.length + 8)
  out.writeUInt32BE(bytes.length)
  data.copy(out, 4)
  out.writeUInt32BE(crc32(data), out.length - 4)
  return out
}
function png(rgb: Buffer) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rgb)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
export function preview(model: Model, args: Record<string, unknown>) {
  const { floor, view = 'axon', roof = false } = args
  if (
    Object.keys(args).some((k) => !['view', 'floor', 'roof'].includes(k)) ||
    (view !== 'axon' && view !== 'top') ||
    typeof roof !== 'boolean' ||
    (floor !== undefined && typeof floor !== 'string')
  )
    throw Error('Use view axon or top, an optional floor name and a boolean roof.')
  const { triangles, f } = sceneGeometry(model, floor, roof)
  return {
    floor: f.name,
    view,
    roof,
    triangles: triangles.length,
    image: raster(triangles, view === 'top'),
  }
}
export function sceneGeometry(
  model: Model,
  floor: unknown,
  roof: boolean,
  visual = false,
  assembly?: {
    pads: ReturnType<typeof import('./supports.js').footings>
    phase: number
    walls: ReturnType<typeof physical>['walls']
  },
) {
  const f = floor === undefined ? model.floors[0] : model.floors.find((x) => x.name === floor)
  if (!f) throw Error('Unknown floor')
  const palette = new Map(model.materials.map((m) => [m.id, parseInt(m.color.slice(1), 16)]))
  const triangles: Triangle[] = []
  const ids: (string | undefined)[] = []
  function add(mesh: ReturnType<typeof formMesh>, color: number, id?: string) {
    if (mesh.faces.length + triangles.length > 40000) throw Error('Preview exceeds 40000 triangles')
    for (const [a, b, c] of mesh.faces) {
      ids.push(id)
      triangles.push([mesh.vertices[a]!, mesh.vertices[b]!, mesh.vertices[c]!, color])
    }
  }
  function plate(
    boundary: Ring,
    at: number,
    depth: number,
    color: number,
    holes: Ring[] = [],
    id?: string,
  ) {
    if (boundary.length < 3 || depth <= 0) return
    add(
      formMesh({
        boundary,
        at,
        depth,
        plane: 'xy',
        shift: [0, 0],
        role: 'slab',
        id: '',
        volume: 0,
        cuts: holes.map((boundary) => ({ boundary, depth })),
      }),
      color,
      id,
    )
  }
  function rect({
    x,
    y,
    width: w,
    depth: d,
  }: {
    x: number
    y: number
    width: number
    depth: number
  }): Ring {
    return [
      [x, y],
      [x + w, y],
      [x + w, y + d],
      [x, y + d],
    ]
  }
  if(!assembly||assembly.phase>=2)for(const r of runs(model))if(r.floor===f.name)for(const p of r.pieces)
    if(p.mesh)add(p.mesh,palette.get(r.material)??0x2155aa,r.material)
    else plate(rect(p),p.z-f.elevation,p.height,palette.get(r.material)??0x2155aa,[],r.material)
  if(!assembly||assembly.phase>=2)for(const n of stormwater(model))if(n.floor===f.name)
    for(const p of [...n.pipes,...n.components])add(p.mesh,0x446680)
  for(const w of siteWalls(model))if(w.spec.floor===f.name)for(const p of w.pieces)
    add(p.mesh,parseInt(p.color.slice(1),16))
  if(roof&&(!assembly||assembly.phase>=2))for(const light of skylights(model))if(light.floor===f.name)
    for(const p of light.parts)add(p.mesh,parseInt(p.color.slice(1),16))
  if(roof&&(!assembly||assembly.phase>=2))for(const c of catchments(model))if(c.spec.floor===f.name){
    for(const p of c.planes)add(p.mesh,0x68828a)
    for(const p of c.terminals)add(p.mesh,0x233d48)
  }
  if(!assembly||assembly.phase>=2)for(const d of drainage(model))if(d.floor===f.name)for(const p of d.parts)add(p.mesh,0x40525c)
  if(!assembly||assembly.phase>=2)for(const p of authored.get(model)??[]){
    if(p.floor===f.name)plate(rect(p),p.z-f.elevation,p.height,palette.get(p.material)??0x219e85,[],p.material)
  }
  if (visual) {
    if (
      assembly &&
      f === model.floors.reduce((lowest, v) => (v.elevation < lowest.elevation ? v : lowest))
    )
      for (const pad of assembly.pads)
        plate(rect(pad), pad.z - f.elevation, pad.height, 0x93968e, [], pad.id)
    if (roof && f.roofThickness) {
      const cover = f.envelope ?? f.construction?.boundary
      for (const boundary of cover
        ? [cover]
        : f.rooms.filter((r) => r.kind === 'room').map((r) => r.boundary))
        plate(boundary, f.height, f.roofThickness, 0xccc6bc,skylights(model).filter(l=>l.floor===f.name&&l.room&&(cover||f.rooms.some(r=>r.name===l.room&&r.boundary===boundary))).map(l=>l.ring))
    }
    const stair = model.floors[model.floors.indexOf(f) + 1]?.stair
    if (stair) {
      const depth = stair.depth / stair.steps,
        h = stair.rise / stair.steps
      for (let i = 0; i < stair.steps; i++)
        plate(rect({ ...stair, y: stair.y + i * depth, depth }), i * h, h, 0xb67c53)
    }
    for (const m of f.members ?? [])
      if (['beam', 'column', 'deck'].includes(m.kind))
        plate(
          rect(m),
          m.elevation,
          m.height,
          palette.get(m.materialId ?? '') ?? 0xcac5be,
          [],
          m.materialId ?? undefined,
        )
  }
  if (visual && !assembly)
    for (const s of f.sills ?? []) {
      const wall = f.walls.find((w) => w.id === s.wall)
      if (!wall) continue
      const solids=sillSolids(wall,s)
      if(solids.length){for(const p of solids)add(p.mesh,p.kind==='stone'?palette.get(s.materialId??'')??0xc9c4b8:0x537a83);continue}
      const a = Math.atan2(wall.to[1] - wall.from[1], wall.to[0] - wall.from[0]),
        c = Math.cos(a),
        sn = Math.sin(a)
      const ring = rect({
        x: s.offset,
        y: s.across - s.depth / 2,
        width: s.width,
        depth: s.depth,
      }).map(([x, y]): [number, number] => [
        wall.from[0] + x * c - y * sn,
        wall.from[1] + x * sn + y * c,
      ])
      plate(
        ring,
        (wall.baseOffset ?? 0) + s.top - s.thickness,
        s.thickness,
        palette.get(s.materialId ?? '') ?? 0xc9c4b8,
        [],
        s.materialId ?? undefined,
      )
    }
  const plates = slabs(f)
  for (const p of plates)
    plate(p.geometry.boundary, -p.thickness, p.thickness, 0xe6ddce, p.geometry.voids)
  if (!plates.length)
    for (const r of f.rooms)
      plate(
        r.boundary,
        -Math.max(0.01, f.slab),
        Math.max(0.01, f.slab),
        palette.get(r.finish ?? '') ?? 0xe2d4bd,
        visual && f.stair?.room === r.name ? [rect(f.stair)] : [],
        r.finish ?? undefined,
      )
  for (const w of f.walls) {
    const mapped = infill(w)
    const physicalWall = assembly?.walls.find((item) => item.floor === f.name && item.wall === w.id)
      ?? (mapped && {parts:mapped.net,flip:/[.](north|west)$/.test(w.sides[0]!)?-1:1})
    if (physicalWall) {
      const theta = Math.atan2(w.to[1] - w.from[1], w.to[0] - w.from[0]),
        c = Math.cos(theta),
        s = Math.sin(theta)
      for (const p of physicalWall.parts) {
        if (assembly && p.phase > assembly.phase) continue
        const gap =
          p.kind.startsWith('Bloco') || p.kind.startsWith('Cofragem')
            ? Math.min(4, p.width / 2, p.height / 2)
            : 0
        const offset = (p.y + p.depth / 2) / 1000 - w.thickness / 2
        const ring = rect({
          x: (p.x + gap / 2) / 1000,
          y: offset * physicalWall.flip - p.depth / 2000,
          width: (p.width - gap) / 1000,
          depth: p.depth / 1000,
        })
        plate(
          ring.map(([x, y]) => [w.from[0] + x * c - y * s, w.from[1] + x * s + y * c]),
          (w.baseOffset ?? 0) + (p.z + gap / 2) / 1000,
          (p.height - gap) / 1000,
          parseInt(p.color.slice(1), 16),
        )
      }
      continue
    }
    const layers = model.assemblies.find((a) => a.id === w.assembly)?.layers
    const material = layers?.[0]?.material
    const side = w.sides.length === 1 ? w.sides[0]?.split('.').pop() : undefined
    for (const mesh of conventional(w)) {
      if (
        visual &&
        layers &&
        layers.length > 1 &&
        side &&
        ['north', 'south', 'east', 'west'].includes(side)
      ) {
        // The conventional prism runs east or north. Reverse its inner finish for north/west.
        const inner = layers[layers.length - 1]!.material
        const negativeOutside = side === 'south' || side === 'east'
        const first = negativeOutside ? 8 : 4
        const start = triangles.length
        add(mesh, palette.get(material!)!, material)
        for (const i of [start + first, start + first + 1]) {
          ids[i] = inner
          triangles[i]![3] = palette.get(inner)!
        }
      } else add(mesh, palette.get(material ?? '') ?? 0xfffcf3, material)
    }
  }
  for (const g of f.forms ?? []) {
    if (g.role === 'roof' && !roof) continue
    if (g.detailing)
      g.detailing.layers.forEach((band, i) =>
        add(formMesh(g, i), palette.get(band.material) ?? 0xfff8ea, band.material),
      )
    else add(formMesh(g), g.role === 'roof' ? 0x567976 : 0xf7f2e7)
  }
  for (const s of assembly ? [] : (f.slats ?? []))
    for (const { x, y, width: w, depth: d } of slatPieces(s))
      plate(
        [
          [x, y],
          [x + w, y],
          [x + w, y + d],
          [x, y + d],
        ],
        s.base,
        s.height,
        palette.get(s.materialId ?? '') ?? 0xb68654,
        [],
        s.materialId ?? undefined,
      )
  if (!triangles.length) throw Error('No supported geometry on this floor')
  return { triangles, f, ids }
}
// Orthographic projection, depth-tested triangles and a directional shadow map.
function raster(scene: Triangle[], top: boolean) {
  const W = 2 * width,
    H = 2 * height
  const screen = ([x, y, z]: Point): Point =>
    top
      ? [x, -y, z]
      : [0.8 * x + 0.6 * y, 0.39 * x - 0.52 * y - 0.76 * z, 0.456 * x - 0.608 * y + 0.65 * z]
  const light = ([x, y, z]: Point): Point => [x + 0.48 * z, y + 0.32 * z, z]
  function fit(project: (p: Point) => Point) {
    let l = Infinity,
      r = -Infinity,
      b = Infinity,
      t = -Infinity
    for (const [a, c, d] of scene)
      for (const v of [a, c, d]) {
        const [x, y] = project(v)
        l = Math.min(l, x)
        r = Math.max(r, x)
        b = Math.min(b, y)
        t = Math.max(t, y)
      }
    const scale = 0.86 * Math.min(W / (r - l), H / (t - b))
    if (!Number.isFinite(scale)) throw Error('Invalid preview bounds')
    return (p: Point): Point => {
      const [x, y, z] = project(p)
      return [W / 2 + (x - (l + r) / 2) * scale, H / 2 + (y - (b + t) / 2) * scale, z]
    }
  }
  const camera = fit(screen),
    sun = fit(light)
  const depth = new Float32Array(W * H),
    shadow = new Float32Array(W * H).fill(-Infinity)
  const colors = new Uint32Array(W * H).fill(0xf1f3ef)
  depth.fill(-Infinity)
  let budget = 120000000
  for (const pass of [0, 1])
    for (const [a, b, c, color] of scene) {
      const project = pass ? camera : sun
      const [x, y, z] = project(a),
        [u, v, w] = project(b),
        [i, j, k] = project(c)
      const det = (u - x) * (j - y) - (i - x) * (v - y)
      if (Math.abs(det) < 1e-8) continue
      const left = Math.ceil(Math.min(x, u, i)),
        right = Math.floor(Math.max(x, u, i)),
        low = Math.ceil(Math.min(y, v, j)),
        high = Math.floor(Math.max(y, v, j))
      budget -= (right - left + 1) * (high - low + 1)
      if (budget < 0) throw Error('Preview overdraw limit reached')
      const [sx, sy] = sun(a),
        [tx, ty] = sun(b),
        [qx, qy] = sun(c)
      const nx = (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2])
      const ny = (b[2] - a[2]) * (c[0] - a[0]) - (c[2] - a[2]) * (b[0] - a[0])
      const nz = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
      const illumination =
        0.69 +
        0.31 *
          Math.max(0, (Math.sign(-det) * (nz - 0.48 * nx - 0.32 * ny)) / Math.hypot(nx, ny, nz))
      for (let Y = low; Y <= high; Y++)
        for (let X = left; X <= right; X++) {
          const m = ((X - x) * (j - y) - (Y - y) * (i - x)) / det,
            n = ((Y - y) * (u - x) - (X - x) * (v - y)) / det
          if (m < -1e-8 || n < -1e-8 || m + n > 1.00000001) continue
          const p = Y * W + X,
            d = z + m * (w - z) + n * (k - z)
          if (!pass) {
            shadow[p] = Math.max(shadow[p]!, d)
            continue
          }
          if (d < depth[p]!) continue
          depth[p] = d
          const index =
            Math.round(sy + m * (ty - sy) + n * (qy - sy)) * W +
            Math.round(sx + m * (tx - sx) + n * (qx - sx))
          const shade =
            illumination *
            (shadow[index]! > a[2] + m * (b[2] - a[2]) + n * (c[2] - a[2]) + 0.025 ? 0.76 : 1)
          colors[p] =
            (Math.round((color >> 16) * shade) << 16) |
            (Math.round(((color >> 8) & 255) * shade) << 8) |
            Math.round((color & 255) * shade)
        }
    }
  const raw = Buffer.alloc(height * (width * 3 + 1))
  let pos = 0
  for (let y = 0; y < H; y += 2) {
    pos++
    for (let x = 0; x < W; x += 2) {
      const p = y * W + x
      for (let shift = 16; shift >= 0; shift -= 8) {
        let sum = 0
        for (const idx of [p, p + 1, p + W, p + W + 1]) sum += (colors[idx]! >> shift) & 255
        raw[pos++] = Math.round(sum / 4)
      }
    }
  }
  return png(raw)
}
