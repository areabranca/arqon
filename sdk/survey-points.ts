import type { Point } from './terrain-grid.js'
import { toLocal } from './geography.js'

export type SurveyUnit = 'm' | 'cm' | 'mm'
export interface SurveyFrame {
  unit?: SurveyUnit
  origin?: [number, number]
  rotationDeg?: number
  vertical: 'absolute' | 'relative'
  offsetM?: number
}
const factors = { m: 1000, cm: 10, mm: 1 }
function columns(line: string, separator: string) {
  if (!separator) return line.trim().split(/\s+/)
  const fields: string[] = []
  let field = '',
    quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && c === separator) {
      fields.push(field.trim())
      field = ''
    } else field += c
  }
  if (quoted) throw Error('Unclosed quote')
  return [...fields, field.trim()]
}
function axis(text: string) {
  const key = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
  const token =
    /^(x|y|z|easting|northing|e|n|este|norte|cota|altitude|elevation|height|altura|m|p)(?:[ _[(]+(mm|cm|m)[\])]?)?$/.exec(
      key,
    )
  if (!token) return null
  return {
    index: ['x', 'e', 'easting', 'este', 'm'].includes(token[1]!)
      ? 0
      : ['y', 'n', 'northing', 'norte', 'p'].includes(token[1]!)
        ? 1
        : 2,
    unit: token[2] as SurveyUnit | undefined,
  }
}
export function surveyTransform(frame: SurveyFrame, datumMm: number, unit: SurveyUnit) {
  const { origin = [0, 0], rotationDeg = 0, vertical, offsetM = 0 } = frame
  if (
    !Array.isArray(origin) ||
    origin.length !== 2 ||
    ![...origin, rotationDeg, offsetM, datumMm].every(Number.isFinite) ||
    Math.abs(rotationDeg) > 360 ||
    !['absolute', 'relative'].includes(vertical)
  )
    throw Error('Invalid origin, rotation or height reference')
  if (!Object.hasOwn(factors, unit)) throw Error('Specify consistent m, cm or mm units')
  return (raw: Point, location: string) => {
    const [x, y, z] = raw.map((v) => (v * factors[unit]) / 1000) as Point
    const [u, v] = toLocal([x, y], { origin, rotationDeg })
    const p = [u, v, z + offsetM - (vertical === 'absolute' ? datumMm / 1000 : 0)].map((n) =>
      Math.round(n * 1000),
    ) as Point
    if (!p.every((n) => Number.isSafeInteger(n) && Math.abs(n) <= 100000000))
      throw Error('Check origin and units at ' + location)
    return p
  }
}
export function readSurveyPoints(text: string, frame: SurveyFrame, datumMm: number) {
  return parsePoints(text, frame, datumMm, false)
}
export function readControls(text: string, frame: SurveyFrame, datumMm: number) {
  return parsePoints(text, frame, datumMm, true)
}
function parsePoints(text: string, frame: SurveyFrame, datumMm: number, controls: boolean) {
  if (
    typeof text !== 'string' ||
    new TextEncoder().encode(text).length > 1048576 ||
    text.includes('\0')
  )
    throw Error('Use a text file up to 1 MiB')
  const rows = text
    .replace(/^\uFEFF/, '')
    .split(/\r\n?|\n/)
    .map((s, i) => ({ line: i + 1, s: s.trim() }))
    .filter((q) => q.s && !q.s.startsWith('#') && !q.s.startsWith('//'))
  if (!rows.length || rows.length > 10001) throw Error('Use 3–10000 points')
  const first = rows[0]!.s
  const separator = first.includes(';')
    ? ';'
    : first.includes('\t')
      ? '\t'
      : first.includes(',') && !/^[+-]?[\d,]+\s+[+-]?[\d,]+\s+[+-]?[\d,]+$/.test(first)
        ? ','
        : ''
  const header = columns(first, separator)
  const labels = header.map(axis)
  const indices = [0, 1, 2].map((i) => labels.findIndex((l) => l?.index === i))
  const named = indices.every((i) => i >= 0)
  if (named) {
    if (labels.filter(Boolean).length !== 3) throw Error('Ambiguous XYZ columns')
    rows.shift()
  } else if (header.length !== 3) throw Error('Expected X Y Z or named coordinates')
  const units = new Set(labels.flatMap((l) => (l?.unit ? [l.unit] : [])))
  const unit = frame.unit ?? [...units][0]
  if (
    typeof unit !== 'string' ||
    !Object.hasOwn(factors, unit) ||
    units.size > 1 ||
    [...units].some((u) => u !== unit)
  )
    throw Error('Specify consistent m, cm or mm units')
  const local = surveyTransform(frame, datumMm, unit)
  const points: Point[] = [],
    seen = new Map<string, number>()
  let duplicates = 0
  if (rows.length > 10000) throw Error('Use at most 10000 points')
  for (const { s, line } of rows) {
    const values = columns(s, separator)
    if (values.length !== header.length) throw Error('Unexpected columns at line ' + line)
    const [x, y, z] = (named ? indices : [0, 1, 2]).map((i) => {
      const v = separator === ',' ? values[i]! : values[i]!.replace(',', '.')
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v) || !Number.isFinite(Number(v)))
        throw Error('Invalid coordinate at line ' + line)
      return Number(v)
    }) as Point
    const p = local([x, y, z], 'line ' + line)
    const key = p[0] + '/' + p[1]
    if (seen.has(key)) {
      if (seen.get(key) !== p[2]) throw Error('Conflicting XY at line ' + line)
      duplicates++
      continue
    }
    seen.set(key, p[2])
    points.push(p)
  }
  const [a, b] = points
  if (!points.length) throw Error('No survey points')
  if (
    !controls &&
    (!a ||
      !b ||
      !points.some((p) => (p[0] - a[0]) * (b[1] - a[1]) !== (p[1] - a[1]) * (b[0] - a[0])))
  )
    throw Error('Need three non-collinear points')
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  return {
    unit,
    duplicates,
    points,
    columns: named ? indices.map((i) => header[i]!) : ['X', 'Y', 'Z'],
  }
}
// Extend the nearest ray in angular order on either side. The first pair
// spanning at least half a turn encloses the sample with that ray.
export function interpolate(points: Point[], x: number, y: number, radius: number) {
  const candidates: { p: Point; d: number }[] = []
  for (const p of points) {
    const d = (p[0] - x) ** 2 + (p[1] - y) ** 2
    if (!d) return { z: p[2], distanceMm: 0, method: 'measured' }
    if (d <= radius ** 2) candidates.push({ p, d })
  }
  candidates.sort((a, b) => a.d - b.d)
  const a = candidates[0]?.p
  if (!a) return null
  const cross = (p: Point, q: Point) => (p[0] - x) * (q[1] - y) - (p[1] - y) * (q[0] - x)
  let left = a,
    right = a
  for (const { p, d } of candidates) {
    const k = cross(a, p)
    if (k === 0 && (a[0] - x) * (p[0] - x) + (a[1] - y) * (p[1] - y) < 0) {
      const r = Math.sqrt(candidates[0]!.d),
        s = Math.sqrt(d)
      return { z: Math.round((s * a[2] + r * p[2]) / (r + s)), distanceMm: s, method: 'edge' }
    }
    if (k > 0 && cross(left, p) > 0) left = p
    if (k < 0 && cross(right, p) < 0) right = p
    if (left === a || right === a || cross(left, right) < 0) continue
    const wa = cross(left, right),
      wl = cross(right, a),
      wr = cross(a, left)
    return {
      z: Math.round((a[2] * wa + left[2] * wl + right[2] * wr) / (wa + wl + wr)),
      distanceMm: Math.sqrt(d),
      method: 'triangle',
    }
  }
  return null
}

// Adapter boundary for future CAD readers. Coordinates and interval in metres.
// Densified points are derived samples, never independent observations.
export function sampleContourLines(
  lines: { elevationM: number; vertices: [number, number][] }[],
  intervalM: number,
) {
  if (!Number.isFinite(intervalM) || intervalM <= 0 || !lines.length)
    throw Error('Use positive spacing and at least one contour')
  const samples: Point[] = []
  for (const { elevationM, vertices } of lines) {
    if (
      !Number.isFinite(elevationM) ||
      vertices.length < 2 ||
      !vertices.every((p) => p.length === 2 && p.every(Number.isFinite))
    )
      throw Error('Invalid contour')
    for (let i = 1; i < vertices.length; i++) {
      const a = vertices[i - 1]!,
        b = vertices[i]!
      const count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / intervalM)
      if (!count || samples.length + count + (i === 1 ? 1 : 0) > 10000)
        throw Error('Repeated contour point or sample limit exceeded')
      for (let j = i === 1 ? 0 : 1; j <= count; j++)
        samples.push([
          a[0] + ((b[0] - a[0]) * j) / count,
          a[1] + ((b[1] - a[1]) * j) / count,
          elevationM,
        ])
    }
  }
  return samples
}
