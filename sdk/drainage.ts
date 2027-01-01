import { formMesh } from './forms.js'
import type { Model } from './model.js'
import type { Run } from './membranes.js'

type Spec = {
  roof: string
  slope: number
  gutterSlope: number
  low: number
  outlet: number | null
  width: number
  diameter: number
  discharge: number
}
type Ring = [number, number][]
type Part = {
  kind: 'gutter' | 'downpipe' | 'outlet'
  length: number
  mesh: ReturnType<typeof formMesh>
}
type Issue = 'flat' | 'reverse' | 'levelGutter' | 'noOutlet' | 'missedLow' | 'gap' | 'lap' | 'edge'
const round = (v: number) => +v.toFixed(9)
function prism(plane: string, at: number, depth: number, boundary: Ring, holes: Ring[] = []) {
  return formMesh({
    id: 'Drain',
    role: 'solid',
    plane,
    at,
    depth,
    boundary,
    shift: [0, 0],
    volume: 0,
    cuts: holes.map((boundary) => ({ boundary, depth })),
  })
}
const store = new WeakMap<Model, ReturnType<typeof build>[]>()
export function drainage(m: Model) {
  return store.get(m) ?? []
}
export function attachDrainage(m: Model, source: string, runs: Run[]) {
  const list: ReturnType<typeof build>[] = []
  const rows = source.split(/\r?\n/).flatMap((text, i) => {
    const match = text.match(/^\s*\/\/\s*@drainage\b(.*)$/)
    return match ? [{ i, read: (): Spec => JSON.parse(match[1]!) }] : []
  })
  for (const { line, endLine, ...spec } of m.routingMm?.drains ?? [])
    rows.push({ i: line - 1, read: () => spec })
  for (const { i, read } of rows) {
    try {
      const s = read()
      const run = runs.find((r) => r.id === s?.roof)
      if (
        !run ||
        run.role !== 'roof' ||
        list.some((d) => d.roof === s.roof) ||
        run.path.length !== 2 ||
        run.connect ||
        runs.some((r) => r.connect === run.id)
      )
        throw Error('Use one independent roof membrane per drainage study')
      list.push(build(m, run, s, i + 1))
    } catch (e) {
      throw Error(
        '@drainage at line ' + (i + 1) + ' · ' + (e instanceof Error ? e.message : String(e)),
      )
    }
  }
  store.set(m, list)
}
function build(m: Model, r: Run, s: Spec, line: number) {
  const [a, b] = r.range!,
    [u, z] = r.path[0]!,
    [v, h] = r.path[1]!
  const { slope, gutterSlope, low, outlet, width, diameter, discharge } = s
  if (z !== h || v <= u || u >= 0) throw Error('Draw the level reference from inside to the eave')
  if (
    Object.keys(s).some(
      (k) =>
        ![
          'roof',
          'slope',
          'gutterSlope',
          'low',
          'outlet',
          'width',
          'diameter',
          'discharge',
        ].includes(k),
    ) ||
    ![slope, gutterSlope].every(Number.isFinite) ||
    Math.abs(slope) > 100 ||
    gutterSlope < 0 ||
    gutterSlope > 20 ||
    ![width, diameter, low, discharge].every(Number.isSafeInteger) ||
    width < 40 ||
    width > 1000 ||
    diameter < 20 ||
    diameter > width - 6 ||
    Math.abs(discharge) > 1000000 ||
    low < a ||
    low > b ||
    (outlet !== null &&
      (!Number.isSafeInteger(outlet) || outlet - diameter / 2 < a || outlet + diameter / 2 > b))
  )
    throw Error('Check slopes, stations, gutter width and pipe diameter')
  const floor = m.floors.find((f) => f.name === r.floor)!,
    wall = floor.walls.find((w) => w.id === r.wall)!
  const along = wall.alongX,
    sign = /\.(north|east)$/.test(wall.sides[0]!) ? 1 : -1
  const offset = wall.baseOffset ?? 0
  const edge = wall.axis + sign * (wall.thickness / 2 + v / 1000)
  const length = (v - u) / 1000,
    k = slope / 100,
    factor = Math.hypot(1, k)
  const level = offset + z / 1000
  const thickness = (r.mm / 1000) * factor
  const rise = (x: number, y: number) => sign * (edge - (along ? y : x)) * k
  for (const p of r.pieces) {
    const { x, y, width: w, depth: d } = p
    const mesh = prism('xy', level - thickness / 2, thickness, [
      [x, y],
      [x + w, y],
      [x + w, y + d],
      [x, y + d],
    ])
    for (const t of mesh.vertices) t[2] += rise(t[0], t[1])
    p.mesh = mesh
    p.z = floor.elevation + level - thickness / 2 + Math.min(0, length * k)
    p.height = thickness + Math.abs(length * k)
    p.volume = w * d * thickness
  }
  r.developedMm = round(length * factor * 1000)
  for (const field of ['grossM2', 'coveredM2', 'gapM2', 'overlapM2'] as const)
    r[field] = round(r[field] * factor)
  const parts: Part[] = [],
    issues: Issue[] = []
  const span = width / 1000,
    t = 0.002
  const centre = edge + (sign * span) / 2,
    left = centre - span / 2,
    right = centre + span / 2
  const station = (x: number) => wall.start + x / 1000
  const top = level - thickness / 2
  const drop = (x: number) =>
    ((Math.max(low - a, b - low) - Math.abs(x - low)) * gutterSlope) / 100000
  const invert = (x: number) => top - drop(x) - span
  const xy = (x: number, y: number): [number, number] => (along ? [station(x), y] : [y, station(x)])
  const run = (start: number, end: number) => {
    if (start === end) return
    const l = (end - start) / 1000
    const mesh = prism(along ? 'yz' : 'xz', station(start), l, [
      [left, top - span],
      [right, top - span],
      [right, top],
      [right - t, top],
      [right - t, top - span + t],
      [left + t, top - span + t],
      [left + t, top],
      [left, top],
    ])
    for (const p of mesh.vertices) p[2] -= drop((p[along ? 0 : 1] - wall.start) * 1000)
    parts.push({ kind: 'gutter', length: l * Math.hypot(1, gutterSlope / 100), mesh })
  }
  run(a, low)
  run(low, b)
  if (slope <= 0) issues.push(slope === 0 ? 'flat' : 'reverse')
  if (!gutterSlope) issues.push('levelGutter')
  if (v < 0) issues.push('edge')
  if (r.joints.some((j) => j.kind === 'gap')) issues.push('gap')
  if (r.joints.some((j) => j.kind === 'short')) issues.push('lap')
  if (outlet === null) issues.push('noOutlet')
  else {
    const radius = diameter / 2000,
      [x, y] = xy(outlet, centre)
    const circle = (r: number): Ring =>
      Array.from({ length: 24 }, (_, i) => [
        x + r * Math.cos((i * Math.PI) / 12),
        y + r * Math.sin((i * Math.PI) / 12),
      ])
    const bottom = discharge / 1000,
      neck = invert(outlet) - 0.03
    if (bottom >= neck) throw Error('Discharge must be below outlet neck')
    if (gutterSlope && Math.abs(outlet - low) > diameter / 2) issues.push('missedLow')
    for (const [kind, at, depth] of [
      ['outlet', neck, 0.03],
      ['downpipe', bottom, neck - bottom],
    ] as const)
      parts.push({
        kind,
        length: depth,
        mesh: prism('xy', at, depth, circle(radius), [circle(radius - t)]),
      })
  }
  const flow = [0.2, 0.5, 0.8].map((f) => {
    const at = a + f * (b - a)
    return [
      [...xy(at, edge - sign * length), level + length * k],
      [...xy(at, edge), level],
      [...xy(at, centre), invert(at) + t],
      [...xy(low, centre), invert(low) + t],
    ]
  })
  return {
    ...s,
    line,
    floor: r.floor,
    wall: r.wall,
    range: r.range!,
    parts,
    issues,
    flow,
    fallMm: round(length * k * 1000),
    lowZmm: round(invert(low) * 1000),
    outletZmm: outlet === null ? null : round(invert(outlet) * 1000),
    planM2: round(((b - a) * length) / 1000),
    surfaceM2: r.coveredM2,
    gutterM: round(parts.filter((p) => p.kind === 'gutter').reduce((sum, p) => sum + p.length, 0)),
    pipeM: round(parts.find((p) => p.kind === 'downpipe')?.length ?? 0),
  }
}
