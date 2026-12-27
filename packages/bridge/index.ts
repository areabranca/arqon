export const capabilities = [
  'slab',
  'room',
  'wall',
  'door',
  'window',
  'column',
  'beam',
  'deck',
] as const
export type Kind = (typeof capabilities)[number]
export type Point = [number, number, number]
export interface Element {
  externalId: string
  id: string
  kind: Kind
  floor: string
  elevation: number
  floorHeight: number
  min: Point
  max: Point
  host?: string
}
export interface Snapshot {
  version: 1
  application: string
  building: string
  unit: 'mm' | 'm' | 'in' | 'ft'
  elements: Element[]
}
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(message)
}
const identifier = (s: string) => typeof s === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(s)
const key = (e: Element) => e.floor + '.' + e.id
const token = (s: string) => typeof s === 'string' && /^[A-Za-z0-9_{}:.+-]{1,128}$/.test(s)
export function millimetres(n: number, unit: Snapshot['unit']) {
  check(Number.isFinite(n) && ['mm', 'm', 'in', 'ft'].includes(unit), 'Invalid length or unit')
  const value = Math.round(
    n * (unit === 'mm' ? 1 : unit === 'm' ? 1000 : unit === 'ft' ? 304.8 : 25.4),
  )
  check(Number.isSafeInteger(value) && Math.abs(value) <= 1e9, 'Length out of bounds')
  return value || 0
}
function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0
}
export function normalize(input: Snapshot): Snapshot {
  check(
    input?.version === 1 && identifier(input.application) && identifier(input.building),
    'Invalid bridge version, application or building',
  )
  check(
    Array.isArray(input.elements) && input.elements.length <= 4096,
    'Expected up to 4096 elements',
  )
  const ids = new Set<string>(),
    external = new Set<string>(),
    floors = new Map<string, string>()
  const mm = (n: number) => millimetres(n, input.unit)
  mm(0)
  const point = (p: Point): Point => {
    check(Array.isArray(p) && p.length === 3, 'Expected XYZ coordinates')
    return [mm(p[0]), mm(p[1]), mm(p[2])]
  }
  const elements = input.elements.map((e): Element => {
    check(
      identifier(e?.id) &&
        identifier(e.floor) &&
        token(e.externalId) &&
        capabilities.includes(e.kind),
      'Invalid element identity or classification',
    )
    const id = key(e)
    check(
      !ids.has(id) && !external.has(e.externalId),
      'Duplicate identity: ' + id + ' / ' + e.externalId,
    )
    ids.add(id)
    external.add(e.externalId)
    const min = point(e.min),
      max = point(e.max),
      elevation = mm(e.elevation),
      floorHeight = mm(e.floorHeight)
    const level = elevation + '/' + floorHeight
    check(
      floorHeight > 0 && (!floors.has(e.floor) || floors.get(e.floor) === level),
      'Inconsistent floor settings: ' + e.floor,
    )
    floors.set(e.floor, level)
    check(
      max[0] > min[0] &&
        max[1] > min[1] &&
        (e.kind === 'room' ? max[2] === min[2] : max[2] > min[2]),
      'Collapsed or inverted geometry: ' + id,
    )
    const opening = e.kind === 'door' || e.kind === 'window'
    check(opening ? identifier(e.host!) : !e.host, 'Invalid host: ' + id)
    return {
      externalId: e.externalId,
      id: e.id,
      kind: e.kind,
      floor: e.floor,
      elevation,
      floorHeight,
      min,
      max,
      ...(opening ? { host: e.host } : {}),
    }
  })
  elements.sort(
    (a, b) =>
      a.elevation - b.elevation ||
      compare(a.floor, b.floor) ||
      capabilities.indexOf(a.kind) - capabilities.indexOf(b.kind) ||
      compare(a.id, b.id),
  )
  return {
    version: 1,
    application: input.application,
    building: input.building,
    unit: 'mm',
    elements,
  }
}
const length = (n: number) => n + ' mm'
const pair = (x: number, y: number) => '(' + length(x) + ', ' + length(y) + ')'
function statement(e: Element, objects: Map<string, Element>) {
  const [x, y, z] = e.min,
    [X, Y, Z] = e.max,
    w = X - x,
    d = Y - y,
    h = Z - z,
    b = z - e.elevation
  const rect = 'at ' + pair(x, y) + ' size ' + pair(w, d)
  const start = e.kind + ' ' + e.id + ' { '
  switch (e.kind) {
    case 'room':
      check(b === 0, key(e) + ' must start at floor elevation')
      return start + rect + ' }'
    case 'slab':
      check(Z === e.elevation, key(e) + ' slab top must match floor elevation')
      return (
        'slab ' +
        length(h) +
        ' boundary [' +
        [pair(x, y), pair(X, y), pair(X, Y), pair(x, Y)].join(', ') +
        ']'
      )
    case 'wall': {
      const horizontal = w > d
      check(
        w !== d && Math.min(w, d) % 2 === 0,
        key(e) + ' needs a long axis and even thickness in mm for a whole-mm centre line',
      )
      check(b >= 0 && b + h <= e.floorHeight, key(e) + ' extends beyond its floor')
      const a = horizontal ? pair(x, y + d / 2) : pair(x + w / 2, y),
        c = horizontal ? pair(X, y + d / 2) : pair(x + w / 2, Y)
      return (
        start +
        'from ' +
        a +
        ' to ' +
        c +
        (b ? ' base ' + length(b) : '') +
        ' height ' +
        length(h) +
        ' thickness ' +
        length(Math.min(w, d)) +
        ' }'
      )
    }
    case 'door':
    case 'window': {
      const wall = objects.get(e.floor + '.' + e.host)
      check(wall?.kind === 'wall', key(e) + ' needs a wall on the same floor: ' + e.host)
      const axis = wall.max[0] - wall.min[0] > wall.max[1] - wall.min[1] ? 0 : 1
      const cross = axis === 0 ? 1 : 0
      const offset = e.min[axis] - wall.min[axis],
        sill = z - wall.min[2]
      check(
        offset >= 0 &&
          e.max[axis] <= wall.max[axis] &&
          sill >= 0 &&
          Z <= wall.max[2] &&
          e.min[cross] < wall.max[cross] &&
          e.max[cross] > wall.min[cross],
        key(e) + ' is outside its host',
      )
      check(e.kind !== 'door' || sill === 0, key(e) + ' door must start at the wall base')
      return (
        start +
        'host ' +
        e.host +
        ' offset ' +
        length(offset) +
        ' width ' +
        length(axis === 0 ? w : d) +
        ' height ' +
        length(h) +
        (e.kind === 'window' ? ' sill ' + length(sill) : '') +
        ' }'
      )
    }
    default:
      return start + rect + ' height ' + length(h) + ' elevation ' + length(b) + ' }'
  }
}
/** Produces a candidate. Always run the Arqon compiler before accepting it. */
export function toArq(input: Snapshot) {
  const s = normalize(input)
  check(s.elements.length, 'No classified elements')
  const objects = new Map(s.elements.map((e) => [key(e), e]))
  const lines = ['// @arqon 1', '// @bridge 1 ' + s.application, 'building ' + s.building + ' {']
  const mapping: { externalId: string; key: string; line: number }[] = []
  let floor = ''
  for (const e of s.elements) {
    if (floor !== e.floor) {
      if (floor) lines.push('  }')
      floor = e.floor
      lines.push(
        '  floor ' + floor + ' {',
        '    elevation ' +
          length(e.elevation) +
          ' height ' +
          length(e.floorHeight) +
          ' construction explicit',
      )
    }
    lines.push('    // @bridge-id ' + key(e) + ' ' + e.externalId)
    mapping.push({ externalId: e.externalId, key: key(e), line: lines.length + 1 })
    lines.push('    ' + statement(e, objects))
  }
  const source = lines.concat('  }', '}', '').join('\n')
  check(source.length <= 262144, 'Source exceeds 256 KiB')
  return { source, mapping }
}
/** Three-way comparison by stable host identity. Deletions use missing rows. */
export function compareRevisions(base: Snapshot, local: Snapshot, incoming: Snapshot) {
  const maps = [base, local, incoming].map((input) => {
    const s = normalize(input)
    check(
      s.building === base.building && s.application === base.application,
      'Different project or adapter',
    )
    return new Map(s.elements.map((e) => [e.externalId, JSON.stringify(e)]))
  })
  return Array.from(new Set(maps.flatMap((m) => [...m.keys()])))
    .sort()
    .map((externalId) => {
      const [before, left, right] = maps.map((m) => m.get(externalId))
      const status =
        left === right
          ? left === before
            ? 'unchanged'
            : 'agreed'
          : left === before
            ? 'incoming'
            : right === before
              ? 'local'
              : 'conflict'
      return { externalId, status } as const
    })
}

// Read only inert provenance comments. They never authorize a model update.
export function readMapping(source: string) {
  const rows = new Map<string, { key: string; externalId: string; application: string }>()
  const lines = source.split(/\r?\n/)
  const application = lines[1]?.match(/^\/\/ @bridge 1 ([a-zA-Z][a-zA-Z0-9_]{0,79})$/)?.[1]
  if (!application) return rows
  const slabs = new Map<string, number>()
  for (const [i, line] of lines.entries()) {
    const m = line.match(/^    \/\/ @bridge-id (\w+)\.(\w+) (\S+)$/)
    if (!m || !identifier(m[1]!) || !identifier(m[2]!) || !token(m[3]!)) continue
    const floor = m[1]!,
      id = m[2]!,
      externalId = m[3]!
    const key = floor + '.' + id
    let compiled = key
    const next = lines[i + 1]?.trim().split(/\s+/)
    if (next?.[0] === 'slab') {
      const index = (slabs.get(floor) ?? 0) + 1
      slabs.set(floor, index)
      compiled = floor + '.@slab' + (index === 1 ? '' : index)
    } else if (next?.[1] !== id) continue
    rows.set(compiled, { key, externalId, application })
  }
  return rows
}

// Structural subset of a compiled model. No dependency on a particular host or SDK.
export interface WallModel {
  building: string
  floors: {
    name: string
    elevation: number
    height: number
    walls: {
      id: string
      from: [number, number]
      to: [number, number]
      thickness: number
      height: number
      baseOffset?: number | null
      openings: unknown[]
      assembly: string | null
    }[]
  }[]
}

/** Explicit, geometry-only projection. A wall with an opening is never filled in. */
export function wallSnapshot(model: WallModel, floorName: string, source = ''): Snapshot {
  const floor = model.floors.find((f) => f.name === floorName)
  check(floor?.walls.length, 'Choose an existing floor with walls')
  const labels = readMapping(source)
  const mm = (x: number) => {
    const n = millimetres(x, 'm')
    check(Math.abs(n - x * 1000) < 1e-6, 'Wall projection requires whole millimetres')
    return n
  }
  const elevation = mm(floor.elevation),
    floorHeight = mm(floor.height)
  const elements = floor.walls.map((wall): Element => {
    const ref = floor.name + '.' + wall.id
    check(!wall.openings.length && !wall.assembly, ref + ' has openings or a layered assembly')
    const [x, y] = wall.from.map(mm) as [number, number],
      [X, Y] = wall.to.map(mm) as [number, number]
    const thick = mm(wall.thickness)
    check(
      (x === X) !== (y === Y) &&
        Math.max(Math.abs(x - X), Math.abs(y - Y)) > thick &&
        thick > 0 &&
        thick % 2 === 0,
      ref + ' needs an orthogonal wall with even thickness',
    )
    const dx = x === X ? thick / 2 : 0,
      dy = y === Y ? thick / 2 : 0
    const z = elevation + mm(wall.baseOffset ?? 0)
    return {
      kind: 'wall',
      floor: floor.name,
      id: wall.id,
      externalId: labels.get(ref)?.externalId ?? ref,
      elevation,
      floorHeight,
      min: [Math.min(x, X) - dx, Math.min(y, Y) - dy, z],
      max: [Math.max(x, X) + dx, Math.max(y, Y) + dy, z + mm(wall.height)],
    }
  })
  return wallProfile({
    version: 1,
    application: 'Arqon',
    building: model.building,
    unit: 'mm',
    elements,
  })
}

/** Common minimum profile for a single-storey wall exchange. */
export function wallProfile(input: Snapshot) {
  const s = normalize(input)
  check(
    s.elements.every((e) => e.kind === 'wall' && e.floor === s.elements[0]?.floor),
    'Expected only walls on one storey',
  )
  toArq(s)
  return s
}
