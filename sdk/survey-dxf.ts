import { dxfRecords, dxfNumber, type Pair } from './dxf-records.js'
import { surveyTransform, type SurveyFrame, type SurveyUnit } from './survey-points.js'
import type { Point } from './terrain-grid.js'

export type SurveyLayer = { layer: string; role: 'points' | 'contour' | 'breakline' }
export type SurveyPath = {
  layer: string
  role: 'contour' | 'breakline'
  indices: number[]
}
type Entity = { layer: string; kind: string; record: Pair[]; vertices: Pair[][]; id: number }

function field(record: Pair[], code: number) {
  const values = record.filter(([key]) => key === code)
  if (values.length > 1) throw Error('Repeated DXF group ' + code)
  return values[0]?.[1]
}
function value(record: Pair[], code: number, fallback?: number) {
  const s = field(record, code)
  if (s !== undefined) return dxfNumber(s)
  if (fallback === undefined) throw Error('Missing DXF coordinate or elevation · ' + code)
  return fallback
}

function drawing(text: string) {
  const { records, insunits } = dxfRecords(text)
  const unit: SurveyUnit | null =
    insunits === 4 ? 'mm' : insunits === 5 ? 'cm' : insunits === 6 ? 'm' : null
  if (insunits !== undefined && insunits !== 0 && !unit) throw Error('Unsupported DXF units')
  const entities: Entity[] = []
  const layers = new Map<string, { layer: string; points: number; lines: number; other: number }>()
  let paper = 0
  for (let i = 0; i < records.length; i++) {
    const record = records[i]!,
      kind = record[0]![1],
      id = i + 1
    const vertices: Pair[][] = []
    if (kind === 'POLYLINE') {
      while (records[i + 1]?.[0]?.[1] === 'VERTEX') vertices.push(records[++i]!)
      if (records[++i]?.[0]?.[1] !== 'SEQEND') throw Error('Missing DXF SEQEND')
    }
    if (value(record, 67, 0) !== 0 || (field(record, 410) ?? 'Model').toLowerCase() !== 'model') {
      paper++
      continue
    }
    const layer = field(record, 8) ?? '0'
    if (!layer || layer.length > 255 || layer.includes('\uFFFD'))
      throw Error('Check DXF layer encoding')
    const row = layers.get(layer) ?? { layer, points: 0, lines: 0, other: 0 }
    if (kind === 'POINT') row.points++
    else if (['POLYLINE', 'LWPOLYLINE', 'LINE'].includes(kind)) row.lines++
    else row.other++
    layers.set(layer, row)
    entities.push({ layer, kind, record, vertices, id })
  }
  return { entities, inventory: { unit, layers: [...layers.values()], paper } }
}

export function surveyDxfLayers(text: string) {
  return drawing(text).inventory
}

function straight(r: Pair[]) {
  if (
    value(r, 210, 0) !== 0 ||
    value(r, 220, 0) !== 0 ||
    value(r, 230, 1) !== 1 ||
    r.some(([k, v]) => [39, 42].includes(k) && dxfNumber(v) !== 0)
  )
    throw Error('Use straight DXF geometry in world XY')
}
function geometry({ kind, record: r, vertices }: Entity) {
  straight(r)
  const xyz = (v: Pair[], k = 0): Point => [value(v, 10 + k), value(v, 20 + k), value(v, 30 + k)]
  if (kind === 'POINT') return { raw: [xyz(r)], closed: false }
  if (kind === 'LINE') return { raw: [xyz(r), xyz(r, 1)], closed: false }
  const flags = value(r, 70, 0)
  const spatial = kind === 'POLYLINE' && !!(flags & 8)
  if (![0, 1, 128, 129].includes(flags - (spatial ? 8 : 0)))
    throw Error('Unsupported DXF polyline flags')
  const raw: Point[] = []
  if (kind === 'LWPOLYLINE') {
    const z = value(r, 38)
    if (field(r, 30) !== undefined) throw Error('Ambiguous LWPOLYLINE elevation')
    let x: number | undefined
    for (const [k, v] of r) {
      if (k === 10) {
        if (x !== undefined) throw Error('Missing DXF Y')
        x = dxfNumber(v)
      }
      if (k === 20) {
        if (x === undefined) throw Error('Missing DXF X')
        raw.push([x, dxfNumber(v), z])
        x = undefined
      }
    }
    if (x !== undefined || raw.length !== value(r, 90)) throw Error('Incorrect DXF vertex count')
  } else {
    const z = spatial ? 0 : value(r, 30)
    for (const v of vertices) {
      straight(v)
      if (![0, ...(spatial ? [32] : [])].includes(value(v, 70, 0)))
        throw Error('Unsupported DXF vertex flags')
      if (spatial) raw.push(xyz(v))
      else {
        const vz = value(v, 30, 0)
        if (vz !== 0 && vz !== z) throw Error('Inconsistent 2D POLYLINE elevation')
        raw.push([value(v, 10), value(v, 20), z])
      }
    }
  }
  return { raw, closed: !!(flags & 1) }
}

export function readSurveyDxf(
  text: string,
  selection: SurveyLayer[],
  frame: SurveyFrame,
  datumMm: number,
) {
  const { entities, inventory } = drawing(text)
  const unit = inventory.unit ?? frame.unit
  if (!unit || (frame.unit !== undefined && unit !== frame.unit))
    throw Error('Specify consistent m, cm or mm units')
  const local = surveyTransform(frame, datumMm, unit)
  if (!Array.isArray(selection) || !selection.length) throw Error('Select DXF survey layers')
  const selected = new Map<string, SurveyLayer['role']>()
  const key = (layer: string, points: boolean) => (points ? 'p:' : 'l:') + layer
  const rows = new Map(inventory.layers.map((r) => [r.layer, r]))
  for (const s of selection) {
    const row = rows.get(s?.layer),
      isPoint = s?.role === 'points'
    if (
      !row ||
      !(isPoint ? row.points : row.lines) ||
      !['points', 'contour', 'breakline'].includes(s.role) ||
      selected.has(key(s.layer, isPoint))
    )
      throw Error('Invalid DXF layer selection')
    selected.set(key(s.layer, isPoint), s.role)
  }
  const points: Point[] = [],
    paths: SurveyPath[] = [],
    spots: number[] = []
  const seen = new Map<string, number>()
  let duplicates = 0,
    omitted = 0
  for (const e of entities) {
    const { layer, kind } = e
    const role = selected.get(key(layer, kind === 'POINT'))
    if (!role || !['LINE', 'POINT', 'LWPOLYLINE', 'POLYLINE'].includes(kind)) {
      omitted++
      continue
    }
    const label = layer + ' · ' + kind + ' #' + e.id
    try {
      const { raw, closed } = geometry(e)
      const indices = raw.map((p) => {
        const q = local(p, label)
        const xy = q[0] + '/' + q[1]
        const i = seen.get(xy)
        if (i !== undefined) {
          if (points[i]![2] !== q[2])
            throw Error('Conflicting XY (mm) ' + xy + ' · Z ' + points[i]![2] + ' / ' + q[2])
          duplicates++
          return i
        }
        if (points.length >= 10000) throw Error('Use at most 10000 points')
        seen.set(xy, points.length)
        return points.push(q) - 1
      })
      if (role === 'points') spots.push(indices[0]!)
      else {
        if (role === 'contour' && indices.some((i) => points[i]![2] !== points[indices[0]!]![2]))
          throw Error('Variable elevation on contour')
        if (closed && indices.at(-1) !== indices[0]) indices.push(indices[0]!)
        if (
          new Set(indices).size < (closed ? 3 : 2) ||
          indices.some((v, i) => i > 0 && v === indices[i - 1])
        )
          throw Error('Degenerate DXF polyline')
        paths.push({ layer, role, indices })
      }
    } catch (e) {
      throw Error((e instanceof Error ? e.message : String(e)) + ' · ' + label)
    }
  }
  return { points, unit, duplicates, columns: ['X', 'Y', 'Z'], paths, spots, inventory, omitted }
}
