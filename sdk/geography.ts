import proj4 from 'proj4'
import clip from 'polygon-clipping'
import type { Parcel, XY } from './planning.js'

const tm = proj4(
  'EPSG:4326',
  '+proj=tmerc +lat_0=39.66825833333333 +lon_0=-8.13310833333333 +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs',
)
export interface Frame {
  origin: XY
  rotationDeg: number
}
export interface Restriction {
  reference: string
  ring: XY[]
}
export interface Geography extends Frame {
  crs: 'EPSG:3763'
  reference: string
  expectedM2?: number
  toleranceM2?: number
  restrictions: Restriction[]
}
function point(p: unknown): p is XY {
  return Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])
}
function mainland(p: XY) {
  if (!point(p) || p[0] < -9.65 || p[0] > -6 || p[1] < 36.8 || p[1] > 42.3)
    throw Error('Expected mainland Portugal longitude, latitude.')
  return p
}
export function toPT(p: XY): XY {
  return tm.forward(mainland(p))
}
export function toLonLat(p: XY): XY {
  if (!point(p) || Math.abs(p[0]) > 250000 || Math.abs(p[1]) > 350000)
    throw Error('Invalid PT-TM06 easting or northing.')
  return mainland(tm.inverse(p))
}
function frame(f: Frame) {
  toLonLat(f.origin)
  if (!Number.isFinite(f.rotationDeg) || Math.abs(f.rotationDeg) > 360)
    throw Error('Invalid grid rotation.')
}
function rotate([x, y]: XY, deg: number): XY {
  const a = (deg * Math.PI) / 180
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]
}
export function toGrid(p: XY, f: Frame): XY {
  const [x, y] = rotate(p, f.rotationDeg)
  return [f.origin[0] + x, f.origin[1] + y]
}
export function toLocal([x, y]: XY, f: Frame): XY {
  return rotate([x - f.origin[0], y - f.origin[1]], -f.rotationDeg)
}
export function area(r: XY[]) {
  const [x0, y0] = r[0]!
  return (
    r.reduce((a, [x, y], i) => {
      const [u, v] = r[(i + 1) % r.length]!
      return a + (x - x0) * (v - y0) - (u - x0) * (y - y0)
    }, 0) / 2
  )
}
function cross([x, y]: XY, [a, b]: XY, [u, v]: XY) {
  return (a - x) * (v - y) - (b - y) * (u - x)
}
export function validRing(r: XY[], parcel: boolean) {
  simpleRing(r, parcel ? 128 : 512)
  r.forEach((p) => toLonLat(p))
}
export function simpleRing(r: XY[], limit = 128) {
  if (
    !Array.isArray(r) ||
    r.length < 3 ||
    r.length > limit ||
    !r.every(point) ||
    Math.abs(area(r)) < 1e-7
  )
    throw Error('Expected a non-degenerate ring with 3–' + limit + ' vertices.')

  for (const [i, a] of r.entries()) {
    const next = (i + 1) % r.length,
      b = r[next]!
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) throw Error('Duplicate vertex.')
    const following = r[(i + 2) % r.length]!
    if (
      Math.abs(cross(a, b, following)) < 1e-10 &&
      (a[0] - b[0]) * (following[0] - b[0]) + (a[1] - b[1]) * (following[1] - b[1]) > 0
    )
      throw Error('Reversed segment.')
    for (let j = i + 2; j < r.length; j++) {
      if (i === 0 && j === r.length - 1) continue
      const c = r[j]!,
        d = r[(j + 1) % r.length]!
      if (
        [0, 1].some(
          (k) =>
            Math.max(a[k]!, b[k]!) < Math.min(c[k]!, d[k]!) ||
            Math.max(c[k]!, d[k]!) < Math.min(a[k]!, b[k]!),
        )
      )
        continue
      if (cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0)
        throw Error('Self-intersecting ring.')
    }
  }
}
function obj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}
function ref(s: unknown): s is string {
  return typeof s === 'string' && !!s.trim() && s.length <= 500 && !/[\r\n]/.test(s)
}
export function validateGeo(value: unknown): Geography {
  if (
    !obj(value) ||
    Object.keys(value).some(
      (k) =>
        ![
          'crs',
          'origin',
          'rotationDeg',
          'reference',
          'expectedM2',
          'toleranceM2',
          'restrictions',
        ].includes(k),
    ) ||
    value.crs !== 'EPSG:3763' ||
    !ref(value.reference) ||
    !Array.isArray(value.restrictions) ||
    value.restrictions.length > 12
  )
    throw Error('Invalid geography. Use EPSG:3763, a reference and up to 12 restrictions.')
  if (value.expectedM2 !== undefined || value.toleranceM2 !== undefined) {
    if (
      !Number.isFinite(value.expectedM2) ||
      Number(value.expectedM2) <= 0 ||
      !Number.isFinite(value.toleranceM2) ||
      Number(value.toleranceM2) < 0
    )
      throw Error('Enter both positive reference area and nonnegative tolerance.')
  }
  const g = value as unknown as Geography
  frame(g)
  for (const x of g.restrictions) {
    if (!x || !ref(x.reference) || Object.keys(x).some((k) => !['ring', 'reference'].includes(k)))
      throw Error('Invalid restriction reference.')
    validRing(x.ring, false)
  }
  return g
}
export function geometry(v: unknown, parcel: boolean): XY[] {
  if (!obj(v) || 'crs' in v) throw Error('Use RFC 7946 longitude/latitude without a custom CRS.')
  if (v.type === 'Feature') return geometry(v.geometry, parcel)
  let rings = v.coordinates
  if (v.type === 'MultiPolygon' && Array.isArray(rings) && rings.length === 1) rings = rings[0]
  else if (v.type !== 'Polygon') throw Error('Expected one Polygon or single-part MultiPolygon.')
  if (!Array.isArray(rings) || rings.length !== 1 || !Array.isArray(rings[0]))
    throw Error('Holes or multiple parts require GIS review.')
  const ring = rings[0]
  if (
    ring.length < 4 ||
    ring.length > 513 ||
    !ring.every(point) ||
    ring[0]![0] !== ring.at(-1)![0] ||
    ring[0]![1] !== ring.at(-1)![1]
  )
    throw Error('Expected a closed two-dimensional polygon ring.')
  const grid = ring.slice(0, -1).map(toPT)
  validRing(grid, parcel)
  return grid
}
function features(v: unknown): unknown[] {
  if (obj(v) && v.type === 'FeatureCollection') {
    if ('crs' in v || !Array.isArray(v.features) || !v.features.length || v.features.length > 12)
      throw Error('Use a local extract of 1–12 GeoJSON features.')
    return v.features
  }
  return [v]
}
export function importParcel(v: unknown, anchor: Frame) {
  frame(anchor)
  const entries = features(v)
  if (entries.length !== 1) throw Error('Import just one parcel.')
  return geometry(entries[0], true).map((p) => toLocal(p, anchor))
}
export function importRestrictions(v: unknown, reference: string): Restriction[] {
  if (!ref(reference)) throw Error('Supply a restriction source.')
  const entries = features(v)
  return entries.map((item, i) => ({
    reference: entries.length === 1 ? reference : reference + ' #' + (i + 1),
    ring: geometry(item, false),
  }))
}
export function exportParcel(parcel: Parcel) {
  const geo = validateGeo(parcel.geo)
  const ring = parcel.boundary.map((p) => toGrid(p, geo))
  validRing(ring, true)
  // RFC 7946 outer rings wind counter-clockwise. Preserve the starting point.
  if (area(ring) < 0) ring.splice(1, ring.length - 1, ...ring.slice(1).reverse())
  const coordinates = ring.map(toLonLat)
  coordinates.push(coordinates[0]!)
  return {
    type: 'Feature',
    properties: { reference: geo.reference, areaM2: Math.abs(area(ring)) },
    geometry: { type: 'Polygon', coordinates: [coordinates] },
  }
}
export function geographicReport(parcel: Parcel) {
  const g = validateGeo(parcel.geo)
  const boundary = parcel.boundary.map((p) => toGrid(p, g))
  validRing(boundary, true)
  const measured = Math.abs(area(boundary))
  const delta = g.expectedM2 === undefined ? null : measured - g.expectedM2
  const intersections = g.restrictions.map((r) => {
    const clipped = clip.intersection([boundary], [r.ring])
    const areaM2 = clipped.reduce(
      (s, poly) => s + poly.reduce((a, ring, i) => a + (i ? -1 : 1) * Math.abs(area(ring)), 0),
      0,
    )
    return {
      reference: r.reference,
      areaM2: +areaM2.toFixed(6),
      percent: +((areaM2 * 100) / measured).toFixed(5),
      clipped,
      local: clipped.map((poly) => poly.map((ring) => ring.map((p) => toLocal(p, g)))),
    }
  })
  return {
    boundary,
    areaM2: +measured.toFixed(6),
    deltaM2: delta === null ? null : +delta.toFixed(6),
    withinTolerance: delta === null ? null : Math.abs(delta) <= g.toleranceM2! + 1e-8,
    intersections,
    reviewRequired: true as const,
  }
}
