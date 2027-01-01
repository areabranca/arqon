import {physicalRows} from './native-physical.js'
import type { Model } from './model.js'
import { readParcel } from './planning.js'
import { stormwater } from './stormwater.js'
import { formMesh } from './forms.js'
import clip from 'polygon-clipping'
type Point = [number, number]
type Gate = { type: 'pedestrian' | 'swing' | 'sliding'; at: number; width: number }
const colors = {
  masonry: '#dfceb4',
  concrete: '#adada7',
  stone: '#a08a75',
  metal: '#435761',
  wood: '#b17c4d',
  mesh: '#729487',
}
export type SiteSpec = {
  id: string
  floor: string
  edge?: number
  inset?: number
  trim?: number
  line?: [Point, Point]
  levels: number[]
  kind: keyof typeof colors
  height: number
  width: number
  spacing: number
  post: number
  footing: Point
  cap: number
  retained?: number
  gates?: Gate[]
}
type Role = 'footing' | 'post' | 'wall' | 'cap' | 'panel' | 'gate'
type Piece = {
  role: Role
  a: number
  b: number
  z: number
  h: number
  w: number
  color: string
  volume: number
  mesh: ReturnType<typeof formMesh>
  gate?: Gate
}
const cache = new WeakMap<Model, ReturnType<typeof build>[]>()
export const siteWalls = (m: Model) => cache.get(m) ?? []
export type Run = ReturnType<typeof build>
const integer = (v: number) => Number.isSafeInteger(v) && Math.abs(v) <= 1000000
const pair = (v: Point) => Array.isArray(v) && v.length === 2 && v.every(integer)
const round = (v: number) => +v.toFixed(8)
function build(m: Model, s: SiteSpec, line: number, parcel: {boundary:Point[]}|null) {
  if (
    !m.floors.some((f) => f.name === s?.floor) ||
    typeof s.id !== 'string' ||
    !/^\w{1,40}$/.test(s.id) ||
    typeof s.kind !== 'string' ||
    !Object.hasOwn(colors, s.kind) ||
    Object.keys(s).some(
      (k) =>
        ![
          'id',
          'floor',
          'edge',
          'line',
          'inset',
          'trim',
          'levels',
          'kind',
          'height',
          'width',
          'spacing',
          'post',
          'footing',
          'cap',
          'retained',
          'gates',
        ].includes(k),
    )
  )
    throw Error('Check wall ID, floor, kind and fields')
  const {
    height,
    width,
    post,
    spacing,
    footing,
    cap,
    levels,
    retained = 0,
    trim = 0,
    inset = 0,
    gates = [],
  } = s
  const fence = ['metal', 'wood', 'mesh'].includes(s.kind)
  if (
    !pair(footing) ||
    ![height, width, post, spacing, cap, retained, trim, inset].every(integer) ||
    height <= 80 ||
    Math.min(width, post, footing[1]) <= 0 ||
    Math.min(cap, retained, trim, inset) < 0 ||
    spacing <= post ||
    footing[0] < Math.max(post, width) ||
    retained > height ||
    !Array.isArray(gates) ||
    gates.length > 32 ||
    (retained && (fence || gates.length)) ||
    !Array.isArray(levels) ||
    levels.length < 2 ||
    levels.length > 128 ||
    !levels.every(integer)
  )
    throw Error('Check profile levels, retaining height, spacing and footing dimensions')
  let start: Point,
    end: Point,
    side = 1
  if (s.line !== undefined) {
    if (
      s.edge !== undefined ||
      s.inset !== undefined ||
      !Array.isArray(s.line) ||
      s.line.length !== 2 ||
      !s.line.every(pair)
    )
      throw Error('Use two XY points in mm or a parcel edge')
    ;[start, end] = s.line
  } else {
    const poly = parcel?.boundary
    if (
      !poly ||
      s.edge === undefined ||
      !Number.isInteger(s.edge) ||
      s.edge < 0 ||
      s.edge >= poly.length
    )
      throw Error('Unknown zero-based parcel edge')
    side = Math.sign(
      poly.reduce((v, [x, y], i) => {
        const [u, w] = poly[(i + 1) % poly.length]!
        return v + x * w - y * u
      }, 0),
    )
    start = poly[s.edge]!.map((v) => v * 1000) as Point
    end = poly[(s.edge + 1) % poly.length]!.map((v) => v * 1000) as Point
  }
  const dx = end[0] - start[0],
    dy = end[1] - start[1],
    L = Math.hypot(dx, dy),
    length = L - 2 * trim
  if (length <= 2 * post || length > 1000000 || length / spacing > 256)
    throw Error('Check clear span and limit to 256 bays')
  const ux = dx / L,
    uy = dy / L
  const origin: Point = [
    start[0] + trim * ux - side * inset * uy,
    start[1] + trim * uy + side * inset * ux,
  ]
  function xy(a: number, b: number): Point {
    return [origin[0] + ux * a - uy * b, origin[1] + uy * a + ux * b]
  }
  function ground(a: number) {
    const n = Math.max(0, Math.min(1, a / length)) * (levels.length - 1),
      i = Math.min(Math.floor(n), levels.length - 2)
    return levels[i]! + (levels[i + 1]! - levels[i]!) * (n - i)
  }
  const profile: Point[] = levels.map((z, i) => [(length * i) / (levels.length - 1), z])
  function range(a: number, b: number) {
    const v = [ground(a), ground(b), ...profile.filter(([x]) => a < x && x < b).map((q) => q[1])]
    return [Math.floor(Math.min(...v)), Math.ceil(Math.max(...v))] as const
  }
  const pieces: Piece[] = [],
    issues = new Set<string>()
  function part(
    role: Role,
    a: number,
    b: number,
    z: number,
    h: number,
    w: number,
    color: string,
    gate?: Gate,
  ) {
    if (b <= a || h <= 0 || pieces.length >= 1500)
      throw Error('Check positive piece sizes and wall complexity')
    const boundary: Point[] = [xy(a, -w / 2), xy(b, -w / 2), xy(b, w / 2), xy(a, w / 2)].map(
      ([x, y]) => [x / 1000, y / 1000],
    )
    const volume = ((b - a) * w * h) / 1e9
    const mesh = formMesh({
      id: s.id,
      role: 'solid',
      plane: 'xy',
      shift: [0, 0],
      at: z / 1000,
      depth: h / 1000,
      boundary,
      volume,
      cuts: [],
    })
    pieces.push({ role, a, b, z, h, w, color, volume, mesh, ...(gate ? { gate } : {}) })
  }
  const posts = new Set<number>([0, length - post])
  let last = 0
  for (const g of gates) {
    if (
      !g ||
      Object.keys(g).some((k) => !['type', 'at', 'width'].includes(k)) ||
      !['pedestrian', 'swing', 'sliding'].includes(g.type) ||
      !integer(g.at) ||
      !integer(g.width) ||
      g.width < 100 ||
      g.at < last + post ||
      g.at + g.width > length - post
    )
      throw Error('Order gates along wall and reserve both jamb posts')
    const a = g.at,
      b = a + g.width
    posts.add(a - post)
    posts.add(b)
    last = b
    const [low, high] = range(a, b)
    if (high - low > 30) issues.add('gateGrade')
    if (
      g.type === 'sliding' &&
      (b + g.width > length || gates.some((q) => q !== g && q?.at >= b && q.at < b + g.width))
    )
      issues.add('runback')
    part('gate', a, b, high + 30, height - 30, Math.min(width, 50), '#344851', g)
  }
  const fixed = [...posts].sort((a, b) => a - b)
  for (let i = 1; i < fixed.length; i++) {
    const a = fixed[i - 1]!,
      b = fixed[i]!
    if (b - a < post - 1e-6) throw Error('Overlapping posts')
    if (gates.some((g) => g.at === a + post && g.at + g.width === b)) continue
    const n = Math.ceil((b - a) / spacing)
    for (let j = 1; j < n; j++) posts.add(a + ((b - a) * j) / n)
  }
  const stations = [...posts].sort((a, b) => a - b)
  const top = stations.map((a) => range(a, a + post)[1] + height)
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1]! + post,
      b = stations[i]!
    if (b < a - 1e-6) throw Error('Post spacing leaves no bay')
    if (b - a < 1e-6) continue
    const [low, high] = range(a, b)
    top[i] = Math.max(top[i]!, high + height)
    top[i - 1] = Math.max(top[i - 1]!, high + height)
    if (gates.some((g) => g.at === a && g.at + g.width === b)) continue
    part('footing', a, b, low - footing[1], footing[1], footing[0], '#898c8b')
    if (fence) {
      if (high - low > 100) issues.add('panelGap')
      if (s.kind === 'mesh') part('panel', a, b, high, height, width, colors.mesh)
      else {
        const count = Math.ceil((b - a) / 120),
          pitch = (b - a) / count
        for (let j = 0; j < count; j++)
          part(
            'panel',
            a + pitch * (j + 0.1),
            a + pitch * (j + 0.9),
            high + 40,
            height - 80,
            width,
            colors[s.kind],
          )
        for (const z of [0, height - 40])
          part('panel', a, b, high + z, 40, Math.min(width, 25), colors[s.kind])
      }
    } else {
      part('wall', a, b, low, high - low + height, width, colors[s.kind])
      if (cap) part('cap', a, b, high + height, cap, width + 20, '#c7c6bb')
    }
  }
  for (const [i, a] of stations.entries()) {
    const low = range(a, a + post)[0]
    part('footing', a, a + post, low - footing[1], footing[1], footing[0], '#898c8b')
    part('post', a, a + post, low, top[i]! - low, post, fence ? '#485a60' : '#bcb7aa')
    if (cap) part('cap', a, a + post, top[i]!, cap, post + 20, '#c7c6bb')
  }
  const foot = pieces.filter((p) => p.role === 'footing')
  if (parcel) {
    const outer = ([x, y]: Point) => [x / 1000, y / 1000] as Point
    const w = Math.max(footing[0], Math.max(post, width) + (cap ? 20 : 0)) / 2
    if (
      clip.difference(
        [[xy(0, -w), xy(length, -w), xy(length, w), xy(0, w)].map(outer)],
        [parcel.boundary],
      ).length
    )
      issues.add('outsideParcel')
  }
  for (const n of stormwater(m))
    if (n.floor === s.floor) {
      const local = ([x, y, z]: [number, number, number]) => [
        (x - origin[0]) * ux + (y - origin[1]) * uy,
        (y - origin[1]) * ux - (x - origin[0]) * uy,
        z,
      ]
      for (const p of n.pipes) {
        const a = local(p.start),
          b = local(p.end),
          r = p.mm / 2
        for (const q of foot) {
          let lo = 0,
            hi = 1
          for (const [i, min, max] of [
            [0, q.a, q.b],
            [1, -q.w / 2, q.w / 2],
            [2, q.z, q.z + q.h],
          ] as const) {
            const u = a[i]!,
              v = b[i]! - u
            if (!v) {
              if (u < min - r || u > max + r) lo = 2
              continue
            }
            const t = (min - r - u) / v,
              k = (max + r - u) / v
            lo = Math.max(lo, Math.min(t, k))
            hi = Math.min(hi, Math.max(t, k))
          }
          if (lo <= hi) issues.add('pipe:' + p.from + '/' + p.to)
        }
      }
      for (const q of n.boxes) {
        const [x, y] = local([q.x, q.y, 0]),
          r = (q.spec.size * (Math.abs(ux) + Math.abs(uy))) / 2
        if (
          foot.some(
            (p) =>
              x! + r > p.a &&
              x! - r < p.b &&
              Math.abs(y!) < r + p.w / 2 &&
              q.spec.rim > p.z &&
              q.spec.bottom < p.z + p.h,
          )
        )
          issues.add('box:' + q.id)
      }
    }
  const gateMm = gates.reduce((a, g) => a + g.width, 0)
  const volume = (role: Role) =>
    round(pieces.filter((p) => p.role === role).reduce((a, p) => a + p.volume, 0))
  return {
    spec: s,
    line,
    origin,
    ux,
    uy,
    profile,
    lengthMm: round(length),
    netMm: round(length - gateMm),
    gateMm,
    posts: stations.length,
    wallM3: volume('wall'),
    footingM3: volume('footing'),
    postM3: volume('post'),
    capM3: volume('cap'),
    panelM3: volume('panel'),
    issues: [...issues],
    pieces,
  }
}
export function attachSiteWalls(m: Model, source: string) {
  const rows: Run[] = []
  let count = 0
  for (const {i,read} of physicalRows(m,source,'siteWall')) {
    try {
      const parcel=readParcel(source)
      const boundary=m.physicalMm?.siteBoundary.map(([x,y]):Point=>[x/1000,y/1000])
      if(boundary?.length&&parcel&&JSON.stringify(boundary)!==JSON.stringify(parcel.boundary))
        throw Error('siteBoundary and @parcel disagree. Reconcile before editing.')
      const r = build(m, read(), i + 1, boundary?.length?{boundary}:parcel)
      count += r.pieces.length
      if (count > 4000 || rows.length >= 64 || rows.some((q) => q.spec.id === r.spec.id))
        throw Error('Duplicate ID or site geometry limit')
      rows.push(r)
    } catch (e) {
      throw Error('@siteWall at line ' + (i + 1) + ' · ' + String(e))
    }
  }
  cache.set(m, rows)
}
