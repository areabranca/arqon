import { attachMasonry } from './masonry.js'
import { attachRainfall } from './rainfall.js'
import { attachStormwater } from './stormwater.js'
import { attachCatchments } from './catchments.js'
import { attachDrainage } from './drainage.js'
import type { Model } from './model.js'

type Pair = [number, number]
export const roles = [
  'roof',
  'flashing',
  'drip',
  'foundation',
  'buried',
  'vapour',
  'waterproofing',
] as const
type Spec = {
  id: string
  host: string
  role: (typeof roles)[number]
  material: string
  mm: number
  path: Pair[]
  strips: Pair[]
  range?: Pair
  lap?: number
  connect?: string
}
type Piece = {
  mesh?: ReturnType<typeof import('./forms.js').formMesh>
  volume?: number
  x: number
  y: number
  z: number
  width: number
  depth: number
  height: number
  segment: number
  strip: number
}
type Joint = {
  kind: 'gap' | 'short' | 'excess' | 'lap' | 'butt' | 'termination'
  at: number
  mm: number
}
export type Run = Spec & {
  line: number
  floor: string
  wall: string
  pieces: Piece[]
  joints: Joint[]
  developedMm: number
  folds: number
  grossM2: number
  coveredM2: number
  overlapM2: number
  gapM2: number
}
const store = new WeakMap<Model, Run[]>()
const round = (n: number) => +n.toFixed(9)
const coordinate = (x: number) =>
  Number.isFinite(x) && Math.abs(x * 100 - Math.round(x * 100)) < 1e-7 && Math.abs(x) <= 1000000
const pair = (p: Pair) => Array.isArray(p) && p.length === 2 && p.every(coordinate)
const ident = (v: string) => typeof v === 'string' && /^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(v)
export const runs = (m: Model) => store.get(m) ?? []
export function membraneReport(m: Model) {
  const items = runs(m)
  const totals = new Map<
    string,
    { material: string; grossM2: number; coveredM2: number; overlapM2: number; gapM2: number }
  >()
  for (const r of items) {
    const q = totals.get(r.material) ?? {
      material: r.material,
      grossM2: 0,
      coveredM2: 0,
      overlapM2: 0,
      gapM2: 0,
    }
    for (const key of ['grossM2', 'coveredM2', 'overlapM2', 'gapM2'] as const)
      q[key] = round(q[key] + r[key])
    totals.set(r.material, q)
  }
  return {
    runs: items,
    quantities: [...totals.values()],
    issues: items.flatMap((r) =>
      r.joints
        .filter((j) => j.kind !== 'lap' && j.kind !== 'butt')
        .map((j) => ({ id: r.id, ...j })),
    ),
  }
}
export function attachMembranes(m: Model, source: string) {
  const items: Run[] = []
  let count = 0
  const rows = source.split(/\r?\n/).flatMap((text, i) => {
    const match = text.match(/^\s*\/\/\s*@membrane\b(.*)$/)
    return match ? [{ line: i + 1, read: (): Spec => JSON.parse(match[1]!) }] : []
  })
  for (const { line, endLine, range, ...spec } of m.routingMm?.sheets ?? []) {
    rows.push({ line, read: () => ({ ...spec, role: 'roof', ...(range ? { range } : {}) }) })
  }
  for (const { line, read } of rows) {
    function fail(reason: string): never {
      throw Error('@membrane at line ' + line + ' · ' + reason)
    }
    let s: Spec
    try {
      s = read()
    } catch {
      return fail('Invalid JSON')
    }
    if (
      !s ||
      !ident(s.id) ||
      !roles.includes(s.role) ||
      typeof s.host !== 'string' ||
      Object.keys(s).some(
        (k) =>
          ![
            'id',
            'host',
            'role',
            'material',
            'mm',
            'path',
            'strips',
            'range',
            'lap',
            'connect',
          ].includes(k),
      ) ||
      ('connect' in s && !ident(s.connect!))
    )
      fail('Invalid fields, ID or role')
    if (items.length >= 128 || items.some((r) => r.id === s.id))
      fail('Duplicate ID or more than 128 runs')
    const f = m.floors.find((q) => s.host.startsWith(q.name + '/'))
    const w = f?.walls.find((q) => s.host === f.name + '/' + q.id)
    if (
      !w ||
      !f ||
      w.sides.length !== 1 ||
      !/[.](north|south|east|west)$/.test(w.sides[0]!) ||
      w.mitre
    )
      return fail('Expected a cardinal exterior wall')
    if (!m.materials.some((q) => q.id === s.material)) fail('Unknown material')
    if (!Number.isFinite(s.mm) || s.mm < 0.01 || s.mm > 100) fail('Thickness outside 0.01–100 mm')
    const length = Math.round((w.end - w.start) * 1000)
    const range = s.range === undefined ? ([0, length] as Pair) : s.range
    if (!pair(range) || range[0] < 0 || range[1] > length || range[0] >= range[1])
      fail('Invalid host range')
    const lap = s.lap === undefined ? 0 : s.lap
    if (!coordinate(lap) || lap < 0 || lap >= range[1] - range[0]) fail('Invalid lap')
    if (!Array.isArray(s.path) || s.path.length < 2 || s.path.length > 64 || !s.path.every(pair))
      fail('Invalid path')
    if (
      !Array.isArray(s.strips) ||
      !s.strips.length ||
      !s.strips.every(pair) ||
      (count += (s.path.length - 1) * s.strips.length) > 2048
    )
      fail('Invalid strips or more than 2048 solids')
    const strips = [...s.strips].sort((a, b) => a[0] - b[0])
    const joints: Joint[] = []
    let prev = range[0],
      gross = 0,
      gap = 0
    for (const [i, [start, end]] of strips.entries()) {
      if (
        start < range[0] ||
        end > range[1] ||
        end <= start ||
        end <= prev ||
        (i > 0 && start === strips[i - 1]![0]) ||
        (i > 1 && start < strips[i - 2]![1])
      )
        fail('Invalid, nested or triple-overlapping strips')
      const n = round(prev - start)
      if (n < 0) {
        gap -= n
        joints.push({ kind: 'gap', at: prev, mm: -n })
      } else if (i)
        joints.push({
          kind: n < lap ? 'short' : n > lap ? 'excess' : n ? 'lap' : 'butt',
          at: start,
          mm: n,
        })
      gross += end - start
      prev = end
    }
    if (prev < range[1]) {
      gap += range[1] - prev
      joints.push({ kind: 'gap', at: prev, mm: round(range[1] - prev) })
    }
    const sign = /\.(north|east)$/.test(w.sides[0]!) ? 1 : -1
    const face = w.axis + (sign * w.thickness) / 2
    const elevation = f.elevation + (w.baseOffset ?? 0)
    const pieces: Piece[] = []
    let developedMm = 0
    const boxes: { x: number; y: number; r: number; t: number }[] = []
    for (let i = 1; i < s.path.length; i++) {
      const [a, b] = s.path[i - 1]!,
        [c, d] = s.path[i]!
      const horizontal = b === d
      const n = round(Math.abs(c - a) + Math.abs(d - b))
      if ((a !== c && b !== d) || n <= s.mm || (i > 1 && horizontal === (s.path[i - 2]![1] === b)))
        fail('Use alternating orthogonal segments longer than the thickness')
      developedMm = round(developedMm + n)
      // Square folds: incoming leg owns the corner, outgoing leg starts at its edge.
      const half = s.mm / 2
      const start = i === 1 ? 0 : half,
        end = i === s.path.length - 1 ? 0 : half
      const u = a + Math.sign(c - a) * start,
        v = c + Math.sign(c - a) * end
      const j = b + Math.sign(d - b) * start,
        k = d + Math.sign(d - b) * end
      const x = Math.min(u, v) - (horizontal ? 0 : half),
        r = Math.max(u, v) + (horizontal ? 0 : half)
      const y = Math.min(j, k) - (horizontal ? half : 0),
        t = Math.max(j, k) + (horizontal ? half : 0)
      if (
        boxes.some(
          (q) =>
            Math.min(q.r, r) - Math.max(q.x, x) > 1e-7 &&
            Math.min(q.t, t) - Math.max(q.y, y) > 1e-7,
        )
      )
        fail('Self-intersecting membrane')
      boxes.push({ x, y, r, t })
      const lo = face + (sign * (sign === 1 ? x : r)) / 1000,
        depth = (r - x) / 1000
      for (const [strip, [left, right]] of strips.entries()) {
        const at = w.start + left / 1000,
          span = (right - left) / 1000
        pieces.push({
          x: w.alongX ? at : lo,
          y: w.alongX ? lo : at,
          z: elevation + y / 1000,
          width: w.alongX ? span : depth,
          depth: w.alongX ? depth : span,
          height: (t - y) / 1000,
          segment: i,
          strip: strip + 1,
        })
      }
    }
    const area = (n: number) => round((n * developedMm) / 1e6)
    const covered = range[1] - range[0] - gap
    items.push({
      ...s,
      range,
      strips,
      lap,
      line,
      floor: f.name,
      wall: w.id,
      pieces,
      joints,
      developedMm,
      folds: s.path.length - 2,
      grossM2: area(gross),
      coveredM2: area(covered),
      overlapM2: area(gross - covered),
      gapM2: area(gap),
    })
  }
  for (const r of items)
    if (r.connect) {
      const next = items.find((n) => n.id === r.connect)
      if (
        !next ||
        next === r ||
        next.host !== r.host ||
        next.range![0] !== r.range![0] ||
        next.range![1] !== r.range![1]
      )
        throw Error(
          '@membrane at line ' + r.line + ' · Expected another run on the same host and range',
        )
      const [a, b] = r.path.at(-1)!,
        [x, y] = next.path[0]!
      const distance = Math.hypot(x - a, y - b)
      if (distance) r.joints.push({ kind: 'termination', at: r.range![0], mm: round(distance) })
    }
  attachCatchments(m, source)
  attachStormwater(m, source)
  attachRainfall(m, source)
  attachMasonry(m, source)
  attachDrainage(m, source, items)
  store.set(m, items)
}
