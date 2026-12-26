import { codeFor, editionMatches, validateEvidence, type Evidence } from './evidence.js'
import { feiraPack } from './feira.js'
import clip from 'polygon-clipping'
import { feiraZones } from './feira.js'
import {
  validRing,
  area,
  geometry,
  toGrid,
  toLocal,
  toPT,
  toLonLat,
  validateGeo,
  type Geography,
} from './geography.js'
import type { XY, Parcel } from './planning.js'
type ZoneCode = keyof typeof feiraZones
type Control = { id: string; local: XY; observed: XY }
type Zone = { code: ZoneCode; ring: XY[] }
export type Survey = {
  mode: 'simulation' | 'documented'
  reference: string
  boundary: XY[]
  controls: Control[]
  positionToleranceM: number
  areaToleranceM2: number
  zones: Zone[]
  record?: Evidence
  zoneReference?: string
}
const round = (v: number) => Number(v.toFixed(6))
const obj = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x)
const text = (x: unknown): x is string =>
  typeof x === 'string' && !!x.trim() && x.length <= 500 && !/[\n\r]/.test(x)
const point = (p: unknown): p is XY =>
  Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)
function validate(input: unknown): Survey {
  if (
    !obj(input) ||
    Object.keys(input).some(
      (k) =>
        ![
          'mode',
          'reference',
          'boundary',
          'controls',
          'positionToleranceM',
          'areaToleranceM2',
          'zones',
          'zoneReference',
          'record',
        ].includes(k),
    ) ||
    !text(input.reference) ||
    !['simulation', 'documented'].includes(String(input.mode)) ||
    typeof input.mode !== 'string' ||
    !Array.isArray(input.controls) ||
    input.controls.length > 100 ||
    !Array.isArray(input.zones) ||
    input.zones.length > 24 ||
    (input.zones.length && !text(input.zoneReference)) ||
    ('zoneReference' in input && !text(input.zoneReference)) ||
    ![input.positionToleranceM, input.areaToleranceM2].every(
      (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0,
    )
  )
    throw Error('Invalid survey metadata, references or tolerances.')
  const s = input as unknown as Survey
  validRing(s.boundary, false)
  const ids = new Set<string>()
  for (const c of s.controls) {
    if (
      !obj(c) ||
      !text(c.id) ||
      ids.has(c.id.trim()) ||
      !point(c.local) ||
      !point(c.observed) ||
      Object.keys(c).length !== 3
    )
      throw Error('Supply unique control IDs and valid local and observed pairs.')
    ids.add(c.id.trim())
    toLonLat(c.observed)
  }
  for (const z of s.zones) {
    if (
      !obj(z) ||
      !text(z.code) ||
      !Object.hasOwn(feiraZones, z.code) ||
      Object.keys(z).length !== 2
    )
      throw Error('Unknown Feira zone code.')
    validRing(z.ring, false)
  }
  if ('record' in s) validateEvidence(s.record!)
  return s
}
const tag = /^[ \t]*\/\/[ \t]*@survey\b([^\r\n]*)/gm
function match(source: string) {
  const entries = [...source.matchAll(tag)]
  if (entries.length > 1) throw Error('Duplicate @survey declaration.')
  return entries[0]
}
export function readSurvey(source: string) {
  const m = match(source)
  return m ? validate(JSON.parse(m[1]!)) : null
}
export function surveyEdit(source: string, survey: Survey | null) {
  const m = match(source)
  const nl = source.includes('\r\n') ? '\r\n' : '\n'
  const line = survey ? '// @survey ' + JSON.stringify(validate(survey)) : ''
  const edit = m
    ? { start: m.index, end: m.index + m[0].length, text: line }
    : {
        start: source.length,
        end: source.length,
        text: line ? (source.endsWith('\n') ? '' : nl) + line + nl : '',
      }
  if (
    new TextEncoder().encode(source.slice(0, edit.start) + edit.text + source.slice(edit.end))
      .length > 262144
  )
    throw Error('Source exceeds 256 KiB. Use a smaller extract.')
  return edit
}
function entries(data: unknown): unknown[] {
  if (obj(data) && data.type === 'FeatureCollection') {
    if ('crs' in data || !Array.isArray(data.features) || !data.features.length)
      throw Error('Expected a non-empty RFC 7946 collection.')
    return data.features
  }
  return [data]
}
export function importSurvey(
  boundary: unknown,
  metadata: Pick<
    Survey,
    'mode' | 'reference' | 'positionToleranceM' | 'areaToleranceM2' | 'zoneReference'
  >,
  controls?: unknown,
  zones?: unknown,
) {
  const features = entries(boundary)
  if (features.length !== 1) throw Error('Provide exactly one survey polygon.')
  const pts = controls === undefined ? [] : entries(controls)
  const layers = zones === undefined ? [] : entries(zones)
  if (pts.length > 100 || layers.length > 24)
    throw Error('Use at most 100 controls and 24 zoning features.')
  if (
    metadata.mode === 'documented' &&
    [...features, ...pts, ...layers].some(
      (f) => obj(f) && obj(f.properties) && f.properties.simulation === true,
    )
  )
    throw Error('Use simulation mode for simulated features.')
  return validate({
    ...metadata,
    boundary: geometry(features[0], false),
    controls: pts.map((c) => {
      if (
        !obj(c) ||
        c.type !== 'Feature' ||
        'crs' in c ||
        !obj(c.properties) ||
        !obj(c.geometry) ||
        'crs' in c.geometry ||
        c.geometry.type !== 'Point' ||
        !point(c.geometry.coordinates)
      )
        throw Error('Expected a WGS84 control point feature.')
      return {
        id: c.properties.id,
        local: [c.properties.x, c.properties.y],
        observed: toPT(c.geometry.coordinates),
      }
    }),
    zones: layers.map((z) => {
      if (!obj(z) || z.type !== 'Feature' || !obj(z.properties))
        throw Error('Each zoning feature requires properties.zone.')
      return { code: z.properties.zone, ring: geometry(z, false) }
    }),
  })
}
export function measure(polys: XY[][][]) {
  return polys.reduce(
    (s, p) => s + p.reduce((a, r, i) => a + (i ? -1 : 1) * Math.abs(area(r)), 0),
    0,
  )
}
export function distanceToSegment(p: XY, a: XY, b: XY) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1]
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)),
  )
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}
function offsets(from: XY[], to: XY[]) {
  return from.map((p) =>
    Math.min(...to.map((a, i) => distanceToSegment(p, a, to[(i + 1) % to.length]!))),
  )
}
function zoning(boundary: XY[], zones: Zone[]) {
  const hits = new Map<ZoneCode, XY[][][]>()
  for (const { code, ring } of zones) {
    const hit = clip.intersection([boundary], [ring])
    if (!hit.length) continue
    const old = hits.get(code)
    hits.set(code, old ? clip.union(old, hit) : hit)
  }
  const total = Math.abs(area(boundary))
  const pieces = [...hits].map(([code, shape]) => ({
    code,
    areaM2: round(measure(shape)),
    percent: round((100 * measure(shape)) / total),
    shape,
  }))
  const combined = pieces.reduce<XY[][][]>(
    (a, b) => (a.length ? clip.union(a, b.shape) : b.shape),
    [],
  )
  const covered = measure(combined)
  const gap = Math.max(0, total - covered),
    overlap = Math.max(0, pieces.reduce((a, x) => a + measure(x.shape), 0) - covered)
  const status = !zones.length
    ? 'missing'
    : !pieces.length
      ? 'uncovered'
      : overlap > 1e-6
        ? 'conflict'
        : pieces.length > 1
          ? 'split'
          : gap > 1e-6
            ? 'partial'
            : 'single'
  return {
    status,
    pieces,
    gapM2: round(gap),
    overlapM2: round(overlap),
    candidate: status === 'single' ? pieces[0]!.code : null,
  } as const
}
export function reconcile(parcel: Parcel, s: Survey) {
  validate(s)
  if (!parcel.geo) throw Error('Georeference the parcel before adding survey evidence.')
  const g: Geography = validateGeo(parcel.geo)
  const cad = parcel.boundary.map((p) => toGrid(p, g)),
    sur = s.boundary
  validRing(cad, false)
  const cadOnly = clip.difference([cad], [sur]),
    surOnly = clip.difference([sur], [cad])
  const delta = measure(cadOnly) + measure(surOnly)
  const left = offsets(cad, sur),
    right = offsets(sur, cad)
  const maxOffset = Math.max(...left, ...right)
  const controls = s.controls.map((c) => {
    const [x, y] = toGrid(c.local, g),
      dx = c.observed[0] - x,
      dy = c.observed[1] - y
    const error = Math.hypot(dx, dy)
    return {
      id: c.id,
      eastM: round(dx),
      northM: round(dy),
      errorM: round(error),
      within: error <= s.positionToleranceM + 1e-7,
    }
  })
  const controlRmsM = controls.length
    ? round(Math.sqrt(controls.reduce((v, c) => v + c.errorM ** 2, 0) / controls.length))
    : null
  const cadastralZones = zoning(cad, s.zones),
    surveyZones = zoning(sur, s.zones)
  const candidate =
    cadastralZones.candidate === surveyZones.candidate ? surveyZones.candidate : null
  const positionWithin = maxOffset <= s.positionToleranceM + 1e-7
  const areaWithin = delta <= s.areaToleranceM2 + 1e-6
  const flags: string[] = []
  if (!positionWithin) flags.push('Vertex deviation exceeds tolerance.')
  if (!areaWithin) flags.push('Disputed area exceeds tolerance.')
  if (!controls.length) flags.push('No control points.')
  else if (
    new Set(s.controls.map((c) => c.local.join(','))).size < 2 ||
    new Set(s.controls.map((c) => c.observed.join(','))).size < 2
  )
    flags.push('At least two distinct controls required for a proposal.')
  if (controls.some((c) => !c.within)) flags.push('Control residual exceeds tolerance.')
  if (!candidate) flags.push('Zoning is missing, partial, split or inconsistent.')
  const context = (s.record?.context ?? []).map(({ id, label, date, ring }) => ({
    id,
    label,
    date,
    cadastreM2: round(measure(clip.intersection([cad], [ring]))),
    surveyM2: round(measure(clip.intersection([sur], [ring]))),
  }))
  if ((s.mode === 'documented' || s.record?.context.length) && !editionMatches(s.record))
    flags.push('Unverified or incompatible Feira plan edition.')
  if (context.some((c) => (c.cadastreM2 > 0 || c.surveyM2 > 0) && !codeFor(c.label)))
    flags.push('Unmapped CRUS designation intersects the site.')
  const provisions = [
    ...new Set([...cadastralZones.pieces, ...surveyZones.pieces].map((p) => p.code)),
  ].map((code) => ({ code, ...feiraZones[code], source: feiraPack.source }))
  const restrictions = g.restrictions.map((r) => ({
    reference: r.reference,
    cadastreM2: round(measure(clip.intersection([cad], [r.ring]))),
    surveyM2: round(measure(clip.intersection([sur], [r.ring]))),
  }))
  return {
    evidence: s,
    context,
    provisions,
    local: sur.map((p) => toLocal(p, g)),
    cadastreM2: round(Math.abs(area(cad))),
    surveyM2: round(Math.abs(area(sur))),
    areaDeltaM2: round(Math.abs(area(sur)) - Math.abs(area(cad))),
    sharedM2: round(measure(clip.intersection([cad], [sur]))),
    cadastreOnlyM2: round(measure(cadOnly)),
    surveyOnlyM2: round(measure(surOnly)),
    disputedM2: round(delta),
    cadOnly,
    surOnly,
    maxVertexOffsetM: round(maxOffset),
    vertexOffsets: { cadastre: left.map(round), survey: right.map(round) },
    positionWithin,
    areaWithin,
    controls,
    controlRmsM,
    cadastralZones,
    surveyZones,
    restrictions,
    proposedZone: flags.length ? null : candidate,
    flags,
    reviewRequired: true as const,
  }
}
export type SurveyReport = ReturnType<typeof reconcile>
export function surveyHTML(r: SurveyReport) {
  const esc = (s: string) =>
    s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const n = (v: number | null) =>
    v === null ? '—' : v.toLocaleString('pt-PT', { maximumFractionDigits: 5 })
  const s = r.evidence
  const names = {
    missing: 'sem dados',
    uncovered: 'sem cobertura',
    single: 'zona única',
    partial: 'cobertura parcial',
    split: 'várias zonas',
    conflict: 'conflito',
  }
  const zones = (z: SurveyReport['surveyZones']) =>
    names[z.status] +
    ' · ' +
    z.pieces.map((p) => esc(p.code) + ' ' + n(p.percent) + '%').join(' · ') +
    ' · Sem cobertura ' +
    n(z.gapM2) +
    ' m² · Sobreposição ' +
    n(z.overlapM2) +
    ' m²'
  return `<section><h2>Reconciliação · ${s.mode === 'simulation' ? 'SIMULAÇÃO' : 'Dados declarados'}</h2>
 <p>${esc(s.reference)} · Tolerâncias de ${n(s.positionToleranceM)} m e ${n(s.areaToleranceM2)} m²</p>
 <p>Cadastro ${n(r.cadastreM2)} m² · Levantamento ${n(r.surveyM2)} m² · Diferença ${n(r.areaDeltaM2)} m² · Interseção ${n(r.sharedM2)} m²</p>
 <p>Exclusivo do cadastro ${n(r.cadastreOnlyM2)} m² · Exclusivo do levantamento ${n(r.surveyOnlyM2)} m² · Divergência total ${n(r.disputedM2)} m² · Desvio máximo dos vértices ${n(r.maxVertexOffsetM)} m</p>
 <p>Posição · ${r.positionWithin ? 'dentro' : 'fora'} da tolerância · Área divergente · ${r.areaWithin ? 'dentro' : 'fora'} da tolerância</p>
 <p>Erro quadrático médio dos pontos de controlo · ${n(r.controlRmsM)} m</p>
 <table><thead><tr><th>Ponto</th><th>Δ E (m)</th><th>Δ N (m)</th><th>Erro (m)</th></tr></thead><tbody>${r.controls.map((c) => '<tr><td>' + esc(c.id) + '</td><td>' + n(c.eastM) + '</td><td>' + n(c.northM) + '</td><td class="' + (c.within ? 'ok' : 'warn') + '">' + n(c.errorM) + (c.within ? '' : ' · fora da tolerância') + '</td></tr>').join('')}</tbody></table>
 <p>Zoneamento · ${esc(s.zoneReference ?? 'Sem dados')}</p><p>Cadastro · ${zones(r.cadastralZones)}</p><p>Levantamento · ${zones(r.surveyZones)}</p>
 ${r.restrictions.map((x) => '<p>' + esc(x.reference) + ' · Cadastro ' + n(x.cadastreM2) + ' m² · Levantamento ' + n(x.surveyM2) + ' m²</p>').join('')}
 <strong>Proposta para revisão · ${esc(r.proposedZone ?? 'Sem proposta')}</strong><p>Revisão técnica obrigatória. O estudo não altera o cadastro, o enquadramento do PDM ou o modelo.</p></section>`
}
