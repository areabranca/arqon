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

export interface ExchangeFloor extends Omit<WallModel['floors'][number], 'walls'> {
  slab: number
  extraSlabs?: unknown[] | null
  construction?: { boundary: [number, number][]; voids: unknown[] } | null
  walls: (Omit<WallModel['floors'][number]['walls'][number], 'openings'> & {
    openings: {
      kind: string
      id: string
      width: number
      height: number
      sill: number
      offset: number
    }[]
  })[]
}

/** One storey, one optional slab, orthogonal walls and full-depth openings. */
export function levelProfile(input: Snapshot) {
  const s = normalize(input)
  check(
    s.elements.length > 0 &&
      s.elements.every(
        (e) =>
          e.floor === s.elements[0]!.floor && ['wall', 'door', 'window', 'slab'].includes(e.kind),
      ),
    'Expected walls, doors, windows or slab on one floor',
  )
  check(s.elements.filter((e) => e.kind === 'slab').length <= 1, 'Only one slab supported')
  toArq(s)
  const hosts = new Map(s.elements.map((e) => [e.id, e]))
  const previous: Element[] = []
  for (const e of s.elements) {
    if (!e.host) continue
    const w = hosts.get(e.host)!
    const axis = w.max[0] - w.min[0] > w.max[1] - w.min[1] ? 0 : 1,
      cross = axis === 0 ? 1 : 0
    check(
      w.min[cross] === e.min[cross] && w.max[cross] === e.max[cross],
      'Opening must span the wall thickness',
    )
    check(
      !previous.some(
        (o) =>
          o.host === e.host &&
          o.min[axis] < e.max[axis] &&
          o.max[axis] > e.min[axis] &&
          o.min[2] < e.max[2] &&
          o.max[2] > e.min[2],
      ),
      'Overlapping openings',
    )
    previous.push(e)
  }
  return s
}

export function levelSnapshot(
  model: { building: string; floors: ExchangeFloor[] },
  name: string,
  source = '',
): Snapshot {
  const f = model.floors.find((x) => x.name === name)
  check(f, 'Unknown floor')
  const mm = (x: number) => {
    const n = millimetres(x, 'm')
    check(Math.abs(n - 1000 * x) < 1e-6, 'Expected whole mm')
    return n
  }
  const elevation = mm(f.elevation),
    floorHeight = mm(f.height)
  const labels = readMapping(source)
  const elements: Element[] = []
  const common = { floor: name, elevation, floorHeight }
  const simple = f.walls.map((w) => ({ ...w, openings: [] }))
  const walls = simple.length
    ? wallSnapshot({ building: model.building, floors: [{ ...f, walls: simple }] }, name, source)
        .elements
    : []
  const byId = new Map(f.walls.map((w) => [w.id, w]))
  for (const row of walls) {
    elements.push(row)
    const wall = byId.get(row.id)!
    const axis = row.max[0] - row.min[0] > row.max[1] - row.min[1] ? 0 : 1
    for (const o of wall.openings) {
      check(o.kind === 'door' || o.kind === 'window', 'Unsupported opening kind')
      const min: Point = [...row.min],
        max: Point = [...row.max]
      min[axis] += mm(o.offset)
      max[axis] = min[axis] + mm(o.width)
      min[2] += mm(o.sill)
      max[2] = min[2] + mm(o.height)
      const k = name + '.' + o.id
      elements.push({
        ...common,
        id: o.id,
        kind: o.kind,
        externalId: labels.get(k)?.externalId ?? k,
        min,
        max,
        host: row.id,
      })
    }
  }
  check(!f.extraSlabs?.length, 'Multiple slabs cannot be projected')
  if (f.slab) {
    const c = f.construction
    check(
      c && c.boundary.length === 4 && !c.voids.length,
      'Expected one rectangular slab without voids',
    )
    const pts = c.boundary.map(([x, y]) => [mm(x), mm(y)] as const)
    const xs = pts.map((p) => p[0]),
      ys = pts.map((p) => p[1])
    check(
      new Set(xs).size === 2 &&
        new Set(ys).size === 2 &&
        new Set(pts.map((p) => p.join(','))).size === 4 &&
        pts.every(([x, y], i) => {
          const q = pts[(i + 1) % 4]!
          return q[0] === x || q[1] === y
        }),
      'Slab must be axis aligned',
    )
    const label = labels.get(name + '.@slab'),
      id = label?.key.split('.')[1] ?? 'BaseSlab'
    elements.push({
      ...common,
      kind: 'slab',
      id,
      externalId: label?.externalId ?? name + '.' + id,
      min: [Math.min(...xs), Math.min(...ys), elevation - mm(f.slab)],
      max: [Math.max(...xs), Math.max(...ys), elevation],
    })
  }
  return levelProfile({
    version: 1,
    application: 'Arqon',
    building: model.building,
    unit: 'mm',
    elements,
  })
}

/** One declared coverage area in an identified project. Coordinates start in host units. */
export interface Revision {
  documentId: string
  scopeId: string
  coverage: 'complete' | 'selection'
  snapshot: Snapshot
  /** Native externalId to shared, persistent ID. Required for every adapter in mixed reviews. */
  identities?: Record<string, string>
  /** Explicit shared IDs from the base. Missing rows alone never authorize removal. */
  removed?: string[]
  frame?: { rotation: 0 | 90 | 180 | 270; translationMm: Point }
}

function keysOf(value: unknown, allowed: string[], label: string) {
  check(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).every((k) => allowed.includes(k)),
    'Unexpected fields or invalid ' + label,
  )
}

/** Reject unsupported geometry fields rather than silently dropping them during review. */
export function alignSnapshot(input: Snapshot, frame?: Revision['frame']): Snapshot {
  keysOf(input, ['version', 'application', 'unit', 'building', 'elements'], 'snapshot')
  const s = normalize(input)
  for (const e of input.elements)
    keysOf(
      e,
      ['externalId', 'id', 'kind', 'floor', 'elevation', 'floorHeight', 'min', 'max', 'host'],
      'element',
    )
  if (frame === undefined) return s
  keysOf(frame, ['rotation', 'translationMm'], 'frame')
  const { rotation, translationMm: t } = frame
  check(
    [0, 90, 180, 270].includes(rotation) &&
      Array.isArray(t) &&
      t.length === 3 &&
      [t[0], t[1], t[2]].every(Number.isSafeInteger),
    'Expected a quarter turn and integer XYZ millimetres',
  )
  function move([x, y, z]: Point): Point {
    const a = rotation === 0 ? x : rotation === 90 ? -y : rotation === 180 ? -x : y
    const b = rotation === 0 ? y : rotation === 90 ? x : rotation === 180 ? -y : -x
    return [a + t[0], b + t[1], z + t[2]]
  }
  for (const e of s.elements) {
    const a = move(e.min),
      b = move(e.max)
    e.min = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), a[2]]
    e.max = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), b[2]]
    e.elevation += t[2]
  }
  return normalize(s)
}

function prepareRevision(r: Revision, mixed: boolean) {
  keysOf(
    r,
    ['documentId', 'scopeId', 'coverage', 'snapshot', 'identities', 'removed', 'frame'],
    'revision',
  )
  check(
    token(r.documentId) && token(r.scopeId) && ['complete', 'selection'].includes(r.coverage),
    'Invalid document, scope or coverage',
  )
  const snapshot = alignSnapshot(r.snapshot, r.frame)
  const ids = r.identities
  check(!mixed || ids !== undefined, 'Cross-adapter review requires complete identity maps')
  if (ids !== undefined) {
    check(
      ids &&
        typeof ids === 'object' &&
        !Array.isArray(ids) &&
        Object.keys(ids).length === snapshot.elements.length,
      'Invalid identity map',
    )
  }
  const native = new Map<string, string>()
  for (const e of snapshot.elements) {
    const id =
      ids === undefined
        ? e.externalId
        : Object.hasOwn(ids, e.externalId)
          ? ids[e.externalId]
          : undefined
    check(
      typeof id === 'string' && token(id) && !native.has(id),
      'Missing or duplicate shared identity for ' + e.externalId,
    )
    native.set(id, e.externalId)
    e.externalId = id
  }
  const removed = new Set<string>()
  if (r.removed !== undefined) {
    check(Array.isArray(r.removed) && r.removed.length <= 4096, 'Invalid removal list')
    for (const id of r.removed) {
      check(token(id) && !native.has(id) && !removed.has(id), 'Duplicate or present removal ' + id)
      removed.add(id)
    }
  }
  return { snapshot, native, removed, coverage: r.coverage }
}

/** Compare against one complete baseline. Selection omissions inherit the baseline for preview only. */
export function reviewRevisions(base: Revision, local: Revision, incoming: Revision) {
  return reconcile(base, local, incoming, new Map())
}
function reconcile(
  base: Revision,
  local: Revision,
  incoming: Revision,
  choices: Map<string, Resolution['side']>,
) {
  const inputs = [base, local, incoming]
  const mapped = inputs.some(
    (r) => r?.snapshot?.application !== base?.snapshot?.application || r?.identities !== undefined,
  )
  const prepare = (r: Revision) => prepareRevision(r, mapped)
  const start = prepare(base)
  check(
    start.coverage === 'complete' && !start.removed.size,
    'Base must be complete without removals',
  )
  for (const r of [local, incoming])
    check(
      r?.documentId === base.documentId &&
        r.scopeId === base.scopeId &&
        r.snapshot?.building === base.snapshot.building,
      'Different document, scope or building',
    )
  const left = prepare(local),
    right = prepare(incoming)
  type Prepared = ReturnType<typeof prepare>
  // A native object must keep the same shared key throughout this review.
  const bindings = new Map<string, string>()
  for (const side of [start, left, right]) {
    for (const [shared, native] of side.native) {
      const label = side.snapshot.application + '/' + native
      check(
        !bindings.has(label) || bindings.get(label) === shared,
        'Inconsistent identity map for ' + label,
      )
      bindings.set(label, shared)
    }
  }
  const baseline = start.snapshot.elements
  if (baseline.length) toArq(start.snapshot)
  function effective(side: Prepared) {
    for (const id of side.removed) check(start.native.has(id), 'Removal outside base: ' + id)
    const absent = baseline.filter(
      (e) => !side.native.has(e.externalId) && !side.removed.has(e.externalId),
    )
    check(
      !absent.length || side.coverage === 'selection',
      'Complete revision requires explicit removed IDs',
    )
    return normalize({ ...start.snapshot, elements: [...side.snapshot.elements, ...absent] })
  }
  const a = effective(left),
    b = effective(right)
  function index(s: Snapshot) {
    return new Map(s.elements.map((e) => [e.externalId, e]))
  }
  const before = index(start.snapshot),
    l = index(a),
    r = index(b)
  const selected: Element[] = []
  const rows = compareRevisions(start.snapshot, a, b).map(({ externalId: id, status }) => {
    const original = before.get(id),
      mine = l.get(id),
      theirs = r.get(id)
    const chosen =
      status === 'incoming' || (status === 'conflict' && choices.get(id) === 'incoming')
        ? theirs
        : mine
    if (chosen) selected.push(chosen)
    const state = (side: Prepared) =>
      side.native.has(id)
        ? 'present'
        : side.removed.has(id)
          ? 'removed'
          : side.coverage === 'selection'
            ? 'unobserved'
            : 'absent'
    const unobserved = state(left) === 'unobserved' || state(right) === 'unobserved'
    return {
      externalId: id,
      status: unobserved && status === 'unchanged' ? ('unobserved' as const) : status,
      localState: state(left),
      incomingState: state(right),
      nativeIds: [start, left, right].map((s) => s.native.get(id) ?? null),
      base: original ?? null,
      local: mine ?? null,
      incoming: theirs ?? null,
    }
  })
  const issues: string[] = []
  for (const row of rows)
    if (row.status === 'conflict' && !choices.has(row.externalId))
      issues.push('Conflicting changes: ' + row.externalId)
  let preview: Snapshot | null = null
  if (!issues.length) {
    try {
      const merged = normalize({ ...start.snapshot, application: 'Arqon', elements: selected })
      if (merged.elements.length) toArq(merged)
      const hosts = (s: Snapshot) =>
        new Map(s.elements.filter((e) => e.kind === 'wall').map((e) => [key(e), e.externalId]))
      const oldHosts = hosts(start.snapshot),
        newHosts = hosts(merged)
      for (const e of merged.elements) {
        const original = before.get(e.externalId)
        if (!original) continue
        check(original.kind === e.kind, 'Changed classification for ' + e.externalId)
        if (e.host && original.host)
          check(
            oldHosts.get(original.floor + '.' + original.host) ===
              newHosts.get(e.floor + '.' + e.host),
            'Changed wall identity for ' + key(e),
          )
      }
      preview = merged
    } catch (error) {
      issues.push(error instanceof Error ? error.message : String(error))
    }
  }
  return {
    documentId: base.documentId,
    scopeId: base.scopeId,
    partial: left.coverage === 'selection' || right.coverage === 'selection',
    rows,
    issues,
    preview,
  }
}

export interface SyncRequest {
  base: Revision
  local: Revision
  incoming: Revision
}
export interface Resolution {
  externalId: string
  side: 'local' | 'incoming'
}
export interface SyncChoices {
  revision: string
  decisions: Resolution[]
}

/** Fingerprint the exact JSON review inputs, including frames, native IDs and coverage. */
export async function syncRevision(request: SyncRequest) {
  const data = new TextEncoder().encode(JSON.stringify(request))
  const bytes = await globalThis.crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('')
}

/** Side-specific actions in the shared millimetre frame. Missing selection rows never imply removal. */
export async function syncPlan(request: SyncRequest, choices?: SyncChoices) {
  keysOf(request, ['base', 'local', 'incoming'], 'sync request')
  const { base, local, incoming } = request
  const revision = await syncRevision(request)
  const decisions = new Map<string, Resolution['side']>()
  if (choices !== undefined) {
    keysOf(choices, ['revision', 'decisions'], 'choices')
    check(choices.revision === revision, 'Stale decisions. Review the current revisions.')
    check(
      Array.isArray(choices.decisions) && choices.decisions.length <= 12288,
      'Invalid decisions',
    )
    for (const choice of choices.decisions) {
      keysOf(choice, ['externalId', 'side'], 'decision')
      check(
        (choice.side === 'local' || choice.side === 'incoming') &&
          !decisions.has(choice.externalId),
        'Invalid or duplicate decision',
      )
      decisions.set(choice.externalId, choice.side)
    }
  }
  const report = reconcile(base, local, incoming, decisions)
  const conflicts = new Set(
    report.rows.filter((r) => r.status === 'conflict').map((r) => r.externalId),
  )
  for (const id of decisions.keys()) check(conflicts.has(id), 'Decision outside conflict set')
  const merged = new Map(report.preview?.elements.map((e) => [e.externalId, e]))
  const rows = report.rows.map((row) => {
    const id = row.externalId
    const proposed = merged.get(id) ?? null
    const bindings = new Map<string, string>()
    for (const [index, side] of [base, local, incoming].entries()) {
      const native = row.nativeIds[index],
        app = side.snapshot.application
      if (!native) continue
      check(!bindings.has(app) || bindings.get(app) === native, 'Changed native binding for ' + id)
      bindings.set(app, native)
    }
    function action(side: 'local' | 'incoming') {
      const state = side === 'local' ? row.localState : row.incomingState
      if (!report.preview) return 'blocked' as const
      if (state === 'unobserved') return 'defer' as const
      if (!row[side]) return proposed ? ('create' as const) : ('none' as const)
      if (!proposed) return 'remove' as const
      return JSON.stringify(row[side]) === JSON.stringify(proposed)
        ? ('none' as const)
        : ('update' as const)
    }
    return {
      ...row,
      resolution: decisions.get(id) ?? null,
      proposed,
      localAction: action('local'),
      incomingAction: action('incoming'),
    }
  })
  const converged =
    !!report.preview &&
    !report.partial &&
    rows.every((r) => r.localAction === 'none' && r.incomingAction === 'none')
  // Only two fully observed, agreeing snapshots may advance the checkpoint.
  const checkpoint: Revision | null = converged ? structuredClone(local) : null
  if (checkpoint) delete checkpoint.removed
  return { ...report, rows, revision, converged, checkpoint }
}
