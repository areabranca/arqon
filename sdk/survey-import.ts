import { readSurveyDxf, type SurveyLayer } from './survey-dxf.js'
import { surveyTin, lineFit } from './survey-tin.js'
import type { Result, TerrainGrid } from './model.js'
import { declarations } from './source.js'
import { revision } from './review.js'
import { grade, earthworks, type Point } from './terrain-grid.js'
import {
  interpolate,
  readSurveyPoints,
  readControls,
  type SurveyFrame,
  type SurveyUnit,
} from './survey-points.js'

export interface TerrainSurvey extends SurveyFrame {
  text: string
  date: string
  radiusM: number
  dxfLayers?: SurveyLayer[]
  controls?: { text: string; date: string; unit?: SurveyUnit }
  previous?: { text: string; date: string; unit?: SurveyUnit }
  create?: {
    floor: string
    datumM: number
    columns: number
    rows: number
    coverMm: number
    separationMm: number
    insetM?: number
  }
}
function validDate(value: string) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  )
}
function gridFor(options: TerrainSurvey['create'], points: Point[]): TerrainGrid {
  if (!options) throw Error('Choose a floor, datum and grid for new terrain')
  const { floor, datumM, columns, rows, coverMm, separationMm, insetM = 0 } = options
  if (
    ![columns, rows, coverMm, separationMm].every(Number.isSafeInteger) ||
    !Number.isFinite(datumM) ||
    !Number.isFinite(insetM) ||
    insetM < 0 ||
    columns < 2 ||
    rows < 2 ||
    columns > 64 ||
    rows > 64 ||
    coverMm < 0 ||
    separationMm < 0
  )
    throw Error('Check grid size, datum and targets')
  function axis(k: 0 | 1, count: number) {
    const list = points.map((p) => p[k]),
      lo = Math.min(...list) + Math.round(insetM * 1000),
      hi = Math.max(...list) - Math.round(insetM * 1000)
    if (hi - lo < count - 1) throw Error('Grid is too narrow for this inset')
    return Array.from({ length: count }, (_, i) => Math.round(lo + ((hi - lo) * i) / (count - 1)))
  }
  return {
    id: 'Site',
    floor,
    datum: Math.round(datumM * 1000),
    cover: coverMm,
    separation: separationMm,
    xs: axis(0, columns),
    ys: axis(1, rows),
    existing: [],
    proposed: [],
    buried: [],
  }
}
function edit(source: string, t: TerrainGrid, create: boolean) {
  const spans = declarations(source)
  const newline = source.includes('\r\n') ? '\r\n' : '\n'
  const list = (ns: number[]) => '[' + ns.map((x) => x + ' mm').join(', ') + ']'
  if (create) {
    const building = spans.find((s) => s.kind === 'building')
    if (!building || source[building.end - 1] !== '}') throw Error('Expected a complete building')
    const lines = [
      '  terrain Site {',
      '    floor ' +
        t.floor +
        ' datum ' +
        t.datum +
        ' mm cover ' +
        t.cover +
        ' mm separation ' +
        t.separation +
        ' mm',
      '    x ' + list(t.xs),
      '    y ' + list(t.ys),
      '    existing ' + list(t.existing),
      '    proposed ' + list(t.proposed),
      '  }',
      '',
    ]
    return (
      source.slice(0, building.end - 1) +
      newline +
      lines.join(newline) +
      source.slice(building.end - 1)
    )
  }
  const span = spans.find((s) => s.kind === 'terrain' && s.name === t.id)
  if (!span) throw Error('Cannot locate terrain block')
  const block = source.slice(span.start, span.end)
  const masked = block.replace(/\/\/[^\r\n]*/g, (c) => ' '.repeat(c.length))
  const match = /\bexisting\s*\[([^\]]*)\]/.exec(masked)
  if (!match) throw Error('Cannot locate existing levels')
  const start = span.start + match.index + match[0].indexOf('[') + 1
  const parts = match[1]!.split(',')
  if (parts.length !== t.existing.length) throw Error('Review grid expressions')
  let cursor = start
  const next = parts.map((p, i) => {
    const raw = source.slice(cursor, cursor + p.length)
    cursor += p.length + 1
    const a = p.search(/\S/),
      b = p.trimEnd().length
    if (a < 0 || raw.slice(a, b).includes('//'))
      throw Error('Review comments inside elevation expressions')
    return raw.slice(0, a) + t.existing[i] + ' mm' + raw.slice(b)
  })
  return source.slice(0, start) + next.join(',') + source.slice(start + match[1]!.length)
}
function residuals(points: Point[], t: TerrainGrid) {
  return residualStats(
    points.map(([x, y, z]) => {
      const g = grade(t, x, y, 'existing')
      return g === null ? null : g - z
    }),
  )
}
function residualStats(values: (number | null)[]) {
  const errors = values.filter((v): v is number => v !== null)
  return {
    inside: errors.length,
    outside: values.length - errors.length,
    rmsMm: errors.length
      ? Math.sqrt(errors.reduce((sum, e) => sum + e * e, 0) / errors.length)
      : null,
    maxMm: errors.length ? Math.max(...errors.map(Math.abs)) : null,
  }
}
export async function inspectSurvey(
  source: string,
  options: TerrainSurvey,
  compile: (s: string) => Result,
) {
  const r = compile(source)
  if (!r.success) throw Error('Compile the project before importing')
  // The two observations share a project frame, but never infer one file's units from the other.
  const old = r.model.routingMm?.terrain
  const { previous, create, date, radiusM } = options
  if (!validDate(date) || (previous && (!validDate(previous.date) || previous.date >= date)))
    throw Error('Use ISO dates in chronological order')
  if (!Number.isFinite(radiusM) || radiusM <= 0 || radiusM > 100000)
    throw Error('Use a positive search radius in metres')
  if (old && create) throw Error('An existing terrain grid cannot be replaced')
  if (!old && !r.model.floors.some((f) => f.name === create?.floor))
    throw Error('Select an existing floor')
  const datum = old?.datum ?? Math.round(create!.datumM * 1000)
  const dxf =
    options.dxfLayers === undefined
      ? null
      : readSurveyDxf(options.text, options.dxfLayers, options, datum)
  const current = dxf ?? readSurveyPoints(options.text, options, datum)
  const tin = dxf ? surveyTin(dxf.points, dxf.paths) : null
  const priorFrame: SurveyFrame = { ...options }
  delete priorFrame.unit
  const prior = previous
    ? readSurveyPoints(
        previous.text,
        { ...priorFrame, ...(previous.unit ? { unit: previous.unit } : {}) },
        datum,
      )
    : null
  const controls = options.controls
  if (controls !== undefined && (!controls || !validDate(controls.date)))
    throw Error('Invalid control date')
  const check = controls
    ? readControls(
        controls.text,
        { ...priorFrame, ...(controls.unit ? { unit: controls.unit } : {}) },
        datum,
      )
    : null
  const xy = new Set(current.points.map(([x, y]) => x + '/' + y))
  if (check?.points.some(([x, y]) => xy.has(x + '/' + y)))
    throw Error('Control overlaps a survey vertex')
  const grid = old ?? gridFor(create, current.points)
  const points = grid.ys.flatMap((y) => grid.xs.map((x) => [x, y] as const))
  if (
    (points.length + (check?.points.length ?? 0)) * current.points.length +
      points.length * (prior?.points.length ?? 0) >
    10000000
  )
    throw Error('Reduce grid or survey density')
  const cells = points.map(([x, y], i) => {
    const observation = tin
      ? tin.sample(x, y, radiusM * 1000)
      : interpolate(current.points, x, y, radiusM * 1000)
    const baseline = prior
      ? (interpolate(prior.points, x, y, radiusM * 1000)?.z ?? null)
      : (grid.existing[i] ?? null)
    return {
      x,
      y,
      observation,
      baseline,
      deltaMm: observation && baseline !== null ? observation.z - baseline : null,
    }
  })
  const heights = cells.flatMap((c) => (c.observation ? [c.observation.z] : []))
  const deltas = cells.flatMap((c) => (c.deltaMm === null ? [] : [c.deltaMm]))
  const missing = points.length - heights.length
  const updated: TerrainGrid = { ...grid, existing: heights, proposed: old?.proposed ?? heights }
  let candidate: string | null = null
  if (!missing) {
    candidate = edit(source, updated, !old)
    const result = compile(candidate)
    if (!result.success) throw Error(result.diagnostics[0]?.message ?? 'Invalid terrain')
    const actual = result.model.routingMm?.terrain
    if (
      !actual ||
      JSON.stringify(actual.existing) !== JSON.stringify(heights) ||
      JSON.stringify(actual.proposed) !== JSON.stringify(updated.proposed) ||
      JSON.stringify(actual.buried) !== JSON.stringify(updated.buried)
    )
      throw Error('Terrain verification failed')
  }
  const checks = check?.points.map((point) => {
    const [x, y, z] = point
    const tinZ = tin?.sample(x, y)?.z
    const gridZ = missing ? null : grade(updated, x, y, 'existing')
    return {
      point,
      tinDeltaMm: tinZ === undefined ? null : tinZ - z,
      gridDeltaMm: gridZ === null ? null : Math.round(gridZ) - z,
    }
  })
  const report = {
    tin:
      tin && dxf
        ? {
            vertices: dxf.points,
            faces: tin.faces,
            edges: tin.edges,
            paths: dxf.paths,
            spots: dxf.spots,
            inventory: dxf.inventory,
            omitted: dxf.omitted,
            selection: options.dxfLayers,
            gridLineMaxMm: missing ? null : lineFit(updated, dxf.points, tin.edges),
          }
        : null,
    controls:
      controls && check && checks
        ? {
            revision: await revision(controls.text),
            date: controls.date,
            unit: check.unit,
            duplicates: check.duplicates,
            checks,
            tin: tin ? residualStats(checks.map((p) => p.tinDeltaMm)) : null,
            grid: missing ? null : residualStats(checks.map((p) => p.gridDeltaMm)),
          }
        : null,
    sourceRevision: await revision(source),
    candidateRevision: candidate ? await revision(candidate) : null,
    surveyRevision: await revision(options.text),
    previousRevision: previous ? await revision(previous.text) : null,
    date,
    previousDate: previous?.date ?? null,
    baseline: prior ? 'survey' : old ? 'model' : 'none',
    unit: current.unit,
    previousUnit: prior?.unit ?? null,
    columns: current.columns,
    vertical: options.vertical,
    origin: options.origin ?? [0, 0],
    rotationDeg: options.rotationDeg ?? 0,
    offsetM: options.offsetM ?? 0,
    radiusM,
    floor: grid.floor,
    datumMm: datum,
    created: !old,
    xs: grid.xs,
    ys: grid.ys,
    count: current.points.length,
    duplicates: current.duplicates,
    measured: cells.filter((c) => c.observation?.method === 'measured').length,
    interpolated: cells.filter((c) => c.observation && c.observation.method !== 'measured').length,
    missing,
    cells,
    compared: deltas.length,
    deltaMinMm: deltas.length ? Math.min(...deltas) : null,
    deltaMaxMm: deltas.length ? Math.max(...deltas) : null,
    before: old ? earthworks(old) : null,
    after: missing ? null : earthworks(updated),
    fit: missing ? null : residuals(current.points, updated),
  }
  return {
    report,
    points: current.points,
    apply(currentSource: string) {
      if (currentSource !== source) throw Error('Stale preview. Review the current project again.')
      if (candidate === null) throw Error('Missing survey coverage')
      return candidate
    },
  }
}
