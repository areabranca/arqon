import { serviceDiscipline } from './services.js'
import type { Floor } from './model.js'

export type XY = [number, number]
export type Unit = 'mm' | 'cm' | 'm' | 'in' | 'ft'
export type Entity = { layer: string } & (
  | { kind: 'LINE'; from: XY; to: XY }
  | { kind: 'LWPOLYLINE'; points: XY[]; closed: boolean }
  | { kind: 'CIRCLE'; center: XY; radius: number }
  | { kind: 'ARC'; center: XY; radius: number; start: number; end: number }
)
/** Local XY metres. origin is added back on export. Angles are CCW degrees. */
export interface Drawing {
  unit: Unit
  origin: XY
  entities: Entity[]
  labels?: { at: XY; text: string; height: number; rotation: number }[]
  blocks?: { name: string; layer: string; at: XY }[]
  omitted: Record<string, number>
}
const units = {
  mm: [4, 0.001],
  cm: [5, 0.01],
  m: [6, 1],
  in: [1, 0.0254],
  ft: [2, 0.3048],
} as const
const maxBytes = 8 * 1024 * 1024
function check(value: unknown, reason: string): asserts value {
  if (!value) throw Error(reason)
}
function point(p: XY) {
  check(
    Array.isArray(p) && p.length === 2 && p.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e10),
    'Invalid CAD coordinate',
  )
}
function layer(name: string) {
  check(
    typeof name === 'string' &&
      name.length > 0 &&
      name.length <= 255 &&
      name.trim() === name &&
      !/[<>/\\":;?*|=\u0000-\u001f\u007f]/.test(name),
    'Invalid CAD layer',
  )
  return name
}
const angle = (n: number) => (n % 360 < 0 ? (n % 360) + 360 : n % 360)
function validate(e: Entity) {
  layer(e.layer)
  if (e.kind === 'LINE') {
    point(e.from)
    point(e.to)
    check(e.from[0] !== e.to[0] || e.from[1] !== e.to[1], 'Empty line')
  } else if (e.kind === 'LWPOLYLINE') {
    check(
      typeof e.closed === 'boolean' &&
        e.points.length >= (e.closed ? 3 : 2) &&
        e.points.length <= 50000,
      'Invalid polyline',
    )
    e.points.forEach(point)
  } else {
    check(e.kind === 'CIRCLE' || e.kind === 'ARC', 'Invalid entity')
    point(e.center)
    check(Number.isFinite(e.radius) && e.radius > 0 && e.radius <= 1e10, 'Invalid radius')
    if (e.kind === 'ARC')
      check(
        Number.isFinite(e.start) && Number.isFinite(e.end) && angle(e.end - e.start) > 0,
        'Invalid arc',
      )
  }
}
function omit(d: Drawing, key: string) {
  d.omitted[key] = (Object.hasOwn(d.omitted, key) ? d.omitted[key]! : 0) + 1
}
type Pair = [number, string]
function number(s: string) {
  check(
    /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s) && Number.isFinite(+s),
    'Invalid DXF number',
  )
  return +s
}
export function importDXF(text: string, origin: XY = [0, 0]): Drawing {
  point(origin)
  check(
    text.length <= maxBytes &&
      new TextEncoder().encode(text).length <= maxBytes &&
      !text.includes('\0'),
    'Expected text DXF up to 8 MiB',
  )
  const lines = text
    .replace(/^\uFEFF/, '')
    .trimEnd()
    .split(/\r\n?|\n/)
  check(lines.length % 2 === 0 && lines.length <= 800000, 'Incomplete or oversized DXF')
  const pairs: Pair[] = []
  for (let i = 0; i < lines.length; i += 2) {
    const code = lines[i]!.trim()
    check(/^\d{1,4}$/.test(code), 'Invalid DXF group')
    if (+code !== 999) pairs.push([+code, lines[i + 1]!.trim()])
  }
  const d: Drawing = { unit: 'm', origin: [...origin], entities: [], omitted: {} }
  let section = '',
    seen = false,
    ended = false,
    scale = 0,
    vertices = 0
  const records: Pair[][] = []
  for (let i = 0; i < pairs.length; ) {
    const [code, type] = pairs[i++]!
    check(code === 0 && !ended, 'Invalid DXF structure')
    if (type === 'SECTION') {
      const name = pairs[i++]
      check(!section && name?.[0] === 2 && name[1], 'Invalid section')
      section = name[1]
      if (section === 'ENTITIES') {
        check(!seen, 'Duplicate ENTITIES')
        seen = true
      }
    } else if (type === 'ENDSEC') {
      check(section, 'Unexpected ENDSEC')
      section = ''
      continue
    } else if (type === 'EOF') {
      check(!section, 'Unclosed section')
      ended = true
      continue
    } else check(section && type, 'Missing section or entity type')
    const start = i
    while (i < pairs.length && pairs[i]![0] !== 0) {
      const field = pairs[i++]!
      if (section === 'HEADER' && field[0] === 9 && field[1] === '$INSUNITS') {
        const value = pairs[i]
        check(!scale && value?.[0] === 70, 'Invalid INSUNITS')
        const unit = (Object.keys(units) as Unit[]).find((k) => units[k][0] === number(value[1]))
        check(unit, 'Unsupported drawing units')
        d.unit = unit
        scale = units[unit][1]
      }
    }
    if (section === 'ENTITIES' && type !== 'SECTION') {
      check(records.length < 25000, 'Too many entities')
      records.push(pairs.slice(start - 1, i))
    }
  }
  check(ended && seen && scale, 'Require ENTITIES, EOF and explicit $INSUNITS')
  for (const record of records) {
    const kind = record[0]![1]
    if (!['LINE', 'LWPOLYLINE', 'CIRCLE', 'ARC', 'INSERT'].includes(kind)) {
      omit(d, /^[A-Z0-9_]{1,48}$/.test(kind) ? kind : 'UNKNOWN')
      continue
    }
    const fields = new Map<number, string[]>()
    for (const [key, value] of record) {
      if (!fields.has(key)) fields.set(key, [])
      fields.get(key)!.push(value)
    }
    function get(key: number, fallback?: string) {
      const a = fields.get(key)
      check(!a || a.length === 1, 'Ambiguous DXF field ' + key)
      const v = a?.[0] ?? fallback
      check(v !== undefined, 'Missing DXF field ' + key)
      return v
    }
    const n = (key: number, def?: number) => number(get(key, def?.toString()))
    if (n(67, 0) !== 0 || (fields.has(410) && get(410).toLowerCase() !== 'model')) {
      omit(d, 'PAPER_SPACE')
      continue
    }
    if ([30, 31, 38, 39, 210, 220].some((k) => n(k, 0) !== 0) || n(230, 1) !== 1) {
      omit(d, 'NON_PLANAR')
      continue
    }
    const name = get(8, '0')
    try {
      layer(name)
    } catch {
      omit(d, 'INVALID_LAYER')
      continue
    }
    const xy = (x: number, y: number): XY => [x * scale - origin[0], y * scale - origin[1]]
    const at = (k: number) => xy(n(k), n(k + 10))
    if (kind === 'INSERT') {
      omit(d, kind)
      if (fields.has(2) && fields.has(10) && fields.has(20) && n(70, 1) === 1 && n(71, 1) === 1)
        (d.blocks ??= []).push({ name: get(2).slice(0, 128), layer: name, at: at(10) })
      continue
    }
    let e: Entity
    if (kind === 'LINE') e = { kind, layer: name, from: at(10), to: at(11) }
    else if (kind === 'LWPOLYLINE') {
      if ([40, 41, 42, 43].some((k) => fields.get(k)?.some((v) => number(v) !== 0))) {
        omit(d, 'WIDTH_OR_BULGE')
        continue
      }
      const points: XY[] = []
      let x: number | undefined
      for (const [k, v] of record) {
        if (k === 10) {
          check(x === undefined, 'Incomplete vertex')
          x = number(v)
        }
        if (k === 20) {
          check(x !== undefined, 'Missing vertex X')
          points.push(xy(x, number(v)))
          x = undefined
        }
      }
      const flags = n(70, 0)
      check(
        x === undefined && n(90) === points.length && [0, 1, 128, 129].includes(flags),
        'Invalid polyline fields',
      )
      vertices += points.length
      check(vertices <= 100000, 'Too many vertices')
      e = { kind, layer: name, points, closed: !!(flags & 1) }
    } else {
      const base = { layer: name, center: at(10), radius: n(40) * scale }
      e = kind === 'ARC' ? { ...base, kind, start: n(50), end: n(51) } : { ...base, kind: 'CIRCLE' }
    }
    validate(e)
    d.entities.push(e)
  }
  return d
}

export function exportDXF(d: Drawing, unit: Unit = d.unit): string {
  point(d.origin)
  check(
    Object.hasOwn(units, unit) && d.entities.length > 0 && d.entities.length <= 25000,
    'Invalid unit or entity count',
  )
  const scale = units[unit][1],
    out: string[] = []
  let handle = 256,
    vertices = 0
  const id = () => (handle++).toString(16).toUpperCase()
  function put(...args: (string | number)[]) {
    for (const v of args) out.push(String(v))
  }
  const layers = new Map([['0', '0']])
  for (const e of d.entities) {
    validate(e)
    const key = e.layer.toUpperCase()
    layers.set(key, layers.get(key) ?? e.layer)
    if (e.kind === 'LWPOLYLINE') vertices += e.points.length
  }
  if (d.labels?.length) {
    check(d.labels.length <= 5000, 'Too many labels')
    layers.set('A-TEXT', 'A-TEXT')
  }
  check(vertices <= 100000, 'Too many vertices')
  put(
    0,
    'SECTION',
    2,
    'HEADER',
    9,
    '$ACADVER',
    1,
    'AC1021',
    9,
    '$INSUNITS',
    70,
    units[unit][0],
    9,
    '$HANDSEED',
    5,
    '100000',
    0,
    'ENDSEC',
    0,
    'SECTION',
    2,
    'TABLES',
  )
  function table(name: string, count: number) {
    const owner = id()
    put(0, 'TABLE', 2, name, 5, owner, 330, 0, 100, 'AcDbSymbolTable', 70, count)
    return owner
  }
  let owner = table('LTYPE', 1)
  put(
    0,
    'LTYPE',
    5,
    id(),
    330,
    owner,
    100,
    'AcDbSymbolTableRecord',
    100,
    'AcDbLinetypeTableRecord',
    2,
    'CONTINUOUS',
    70,
    0,
    3,
    'Solid line',
    72,
    65,
    73,
    0,
    40,
    0,
    0,
    'ENDTAB',
  )
  owner = table('LAYER', layers.size)
  for (const name of layers.values())
    put(
      0,
      'LAYER',
      5,
      id(),
      330,
      owner,
      100,
      'AcDbSymbolTableRecord',
      100,
      'AcDbLayerTableRecord',
      2,
      name,
      70,
      0,
      62,
      7,
      6,
      'CONTINUOUS',
    )
  put(0, 'ENDTAB')
  owner = table('BLOCK_RECORD', 2)
  const spaces = ['*Model_Space', '*Paper_Space'].map((name) => ({ name, key: id() }))
  for (const { name, key } of spaces)
    put(
      0,
      'BLOCK_RECORD',
      5,
      key,
      330,
      owner,
      100,
      'AcDbSymbolTableRecord',
      100,
      'AcDbBlockTableRecord',
      2,
      name,
    )
  put(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'BLOCKS')
  for (const { name, key } of spaces)
    put(
      0,
      'BLOCK',
      5,
      id(),
      330,
      key,
      100,
      'AcDbEntity',
      8,
      0,
      100,
      'AcDbBlockBegin',
      2,
      name,
      70,
      0,
      10,
      0,
      20,
      0,
      30,
      0,
      3,
      name,
      1,
      '',
      0,
      'ENDBLK',
      5,
      id(),
      330,
      key,
      100,
      'AcDbEntity',
      8,
      0,
      100,
      'AcDbBlockEnd',
    )
  put(0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES')
  function coords(p: XY, k = 10) {
    put(k, (p[0] + d.origin[0]) / scale, k + 10, (p[1] + d.origin[1]) / scale)
  }
  for (const e of d.entities) {
    put(
      0,
      e.kind,
      5,
      id(),
      330,
      spaces[0]!.key,
      100,
      'AcDbEntity',
      8,
      layers.get(e.layer.toUpperCase())!,
    )
    if (e.kind === 'LINE') {
      put(100, 'AcDbLine')
      coords(e.from)
      put(30, 0)
      coords(e.to, 11)
      put(31, 0)
    } else if (e.kind === 'LWPOLYLINE') {
      put(100, 'AcDbPolyline', 90, e.points.length, 70, +e.closed)
      for (const p of e.points) coords(p)
    } else {
      put(100, 'AcDbCircle')
      coords(e.center)
      put(30, 0, 40, e.radius / scale)
      if (e.kind === 'ARC') put(100, 'AcDbArc', 50, angle(e.start), 51, angle(e.end))
    }
  }
  for (const label of d.labels ?? []) {
    point(label.at)
    check(
      Number.isFinite(label.height) &&
        label.height > 0 &&
        Number.isFinite(label.rotation) &&
        /^[^\x00-\x1f\x7f]{1,255}$/u.test(label.text),
      'Invalid DXF label',
    )
    put(0, 'TEXT', 5, id(), 330, spaces[0]!.key, 100, 'AcDbEntity', 8, 'A-TEXT', 100, 'AcDbText')
    coords(label.at, 10)
    put(30, 0, 40, label.height / scale, 1, label.text, 50, label.rotation, 72, 1)
    coords(label.at, 11)
    put(31, 0, 100, 'AcDbText', 73, 2)
  }
  put(0, 'ENDSEC', 0, 'EOF', '')
  const text = out.join('\r\n')
  check(
    out.length <= 800000 && new TextEncoder().encode(text).length <= maxBytes,
    'DXF exceeds exchange limits',
  )
  return text
}

/** Schematic plan. Opening extents use the host's local direction. */
export function floorPlan(f: Floor): Drawing {
  const d: Drawing = { unit: 'mm', origin: [0, 0], entities: [], omitted: {} }
  function polygon(layer: string, points: XY[]) {
    if (points.length >= 3) d.entities.push({ kind: 'LWPOLYLINE', layer, points, closed: true })
  }
  for (const r of f.rooms) polygon('A-SPACE', r.boundary)
  for (const slab of [f.construction, ...(f.extraSlabs ?? []).map((s) => s.geometry)]) {
    if (!slab) continue
    polygon('A-SLAB', slab.boundary)
    for (const v of slab.voids) polygon('A-VOID', v)
  }
  for (const w of f.walls) {
    const dx = w.to[0] - w.from[0],
      dy = w.to[1] - w.from[1],
      length = Math.hypot(dx, dy)
    const p = (s: number, t: number): XY => [
      w.from[0] + (dx * s - dy * t) / length,
      w.from[1] + (dy * s + dx * t) / length,
    ]
    const h = w.thickness / 2
    function band(a: number, b: number, name: string) {
      if (b > a) polygon(name, [p(a, -h), p(b, -h), p(b, h), p(a, h)])
    }
    let at = 0
    for (const o of [...w.openings].sort((a, b) => a.offset - b.offset)) {
      band(at, o.offset, 'A-WALL')
      band(o.offset, o.offset + o.width, o.kind === 'door' ? 'A-DOOR' : 'A-WINDOW')
      at = Math.max(at, o.offset + o.width)
    }
    band(at, length, 'A-WALL')
  }
  for (const form of f.forms ?? []) {
    const detail = form.detailing
    if (form.role !== 'wall' || !detail?.layers.length) {
      omit(d, 'FORM_' + form.role.toUpperCase())
      continue
    }
    const a = detail.layers[0]!.stations,
      b = detail.layers.at(-1)!.stations
    // Follow both faces of each uninterrupted strip. Station seams are not wall joints.
    function strip(start: number, end: number, name: string) {
      if (end <= start) return
      const outer = a.slice(start, end + 1).map<XY>((v) => [v[0], v[1]])
      const inner = b
        .slice(start, end + 1)
        .reverse()
        .map<XY>((v) => [v[2], v[3]])
      polygon(name, [...outer, ...inner])
    }
    let at = 0
    for (const o of [...detail.openings].sort((a, b) => a.start - b.start)) {
      strip(at, o.start, 'A-WALL')
      strip(
        o.start,
        o.end,
        o.hosted?.kind === 'window'
          ? 'A-WINDOW'
          : o.hosted?.kind === 'door'
            ? 'A-DOOR'
            : 'A-OPENING',
      )
      at = Math.max(at, o.end)
    }
    strip(at, a.length - 1, 'A-WALL')
  }
  for (const m of f.members ?? []) {
    const { x, y, width: w, depth: h } = m
    const prefix = ['beam', 'column', 'deck'].includes(m.kind)
      ? 'S'
      : !m.systems?.length && (m.kind === 'point' || m.kind === 'box')
        ? 'MEP'
        : {
            Electrical: 'E',
            HVAC: 'M',
            Gas: 'G',
            Plumbing: 'P',
            Communications: 'T',
            Security: 'F',
          }[serviceDiscipline(m)]
    polygon(prefix + '-' + m.kind.toUpperCase(), [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ])
  }
  if (f.stair) omit(d, 'STAIR')
  if (f.roofThickness) omit(d, 'ROOF')
  return d
}
export {
  inferPlan,
  planSource,
  planDefaults,
  type PlanCandidate,
  type PlanReview,
} from './inference.js'
