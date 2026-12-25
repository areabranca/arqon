import { area, toLonLat } from './geography.js'
import type { Planning } from './planning.js'
import type { fieldReview } from './field-review.js'
import { date } from './evidence.js'
import { revision } from './review.js'
type Review = Awaited<ReturnType<typeof fieldReview>>
type Value = number | string | boolean | null
type Metric = { key: string; actual: Value; unit: string; tolerance: number }
const format = 'arqon.validation/1'
export interface Assessment {
  format: typeof format
  basis: string
  kind: 'gis' | 'professional'
  reference: string
  method: string
  day: string
  expected: Record<string, Value>
}
function measurements(p: Planning) {
  const s = p.survey
  if (!s) throw Error('Survey evidence required.')
  const rows: Metric[] = []
  const add = (key: string, actual: Value, unit = '', tolerance = 0) => {
    if (rows.some((r) => r.key === key)) throw Error('Duplicate validation key ' + key)
    rows.push({ key, actual, unit, tolerance })
  }
  const area = (key: string, v: number) => add(key, v, 'm²', 0.01)
  const length = (key: string, v: number | null) => add(key, v, 'm', 0.001)
  for (const k of [
    'cadastreM2',
    'surveyM2',
    'areaDeltaM2',
    'sharedM2',
    'cadastreOnlyM2',
    'surveyOnlyM2',
    'disputedM2',
  ] as const)
    area(k, s[k])
  length('maxVertexOffsetM', s.maxVertexOffsetM)
  length('controlRmsM', s.controlRmsM)
  for (const c of s.controls) {
    const id = 'control/' + c.id + '/'
    length(id + 'eastM', c.eastM)
    length(id + 'northM', c.northM)
    length(id + 'errorM', c.errorM)
    add(id + 'within', c.within)
  }
  add('positionWithin', s.positionWithin)
  add('areaWithin', s.areaWithin)
  for (const c of s.context) {
    const id = 'crus/' + c.id + '/'
    add(id + 'edition', c.date)
    area(id + 'cadastreM2', c.cadastreM2)
    area(id + 'surveyM2', c.surveyM2)
  }
  s.restrictions.forEach((v, i) => {
    const id = 'restriction/' + (i + 1) + '/'
    area(id + 'cadastreM2', v.cadastreM2)
    area(id + 'surveyM2', v.surveyM2)
  })
  add('zoneCandidate', s.proposedZone ?? 'withheld')
  area('footprintM2', p.footprintM2)
  area('grossM2', p.grossM2)
  area('envelopeM2', p.envelopeM2)
  length('minimumClearanceM', Math.min(...p.edges.map((e) => e.actualM)))
  length('heightM', p.checks.heightM.actual)
  add('storeys', p.checks.storeys.actual)
  add('coveragePct', p.checks.coveragePct.actual, '%', 0.001)
  add('far', p.checks.far.actual, '', 0.00001)
  return rows
}
export function blankAssessment(p: Planning, review: Review): Assessment {
  return {
    format,
    basis: review.basis,
    kind: 'professional',
    reference: '',
    method: '',
    day: '',
    expected: Object.fromEntries(measurements(p).map((m) => [m.key, null])),
  }
}
function record(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}
export async function compareAssessment(p: Planning, review: Review, input: unknown) {
  const metrics = measurements(p)
  if (
    !record(input) ||
    input.format !== format ||
    !record(input.expected) ||
    !date(input.day) ||
    (input.kind !== 'gis' && input.kind !== 'professional') ||
    typeof input.basis !== 'string' ||
    !/^[a-f0-9]{64}$/.test(input.basis) ||
    ![input.reference, input.method].every(
      (t) => typeof t === 'string' && !!t.trim() && t.length <= 500 && !/[\r\n]/.test(t),
    ) ||
    Object.keys(input).some((k) => !Object.hasOwn(blankAssessment(p, review), k))
  )
    throw Error('Invalid assessment metadata. Include date, method and reference.')
  const assessment = input as unknown as Assessment
  if (assessment.basis !== review.basis)
    throw Error('Stale assessment. Export a template for this project revision.')
  const extra = Object.keys(assessment.expected).find((k) => !metrics.some((m) => m.key === k))
  if (extra !== undefined) throw Error('Unknown measurement ' + extra)
  const rows = metrics.map((m) => {
    const expected = Object.hasOwn(assessment.expected, m.key)
      ? (assessment.expected[m.key] ?? null)
      : null
    if (
      expected !== null &&
      ((m.actual !== null && typeof expected !== typeof m.actual) ||
        (typeof expected === 'number' && !Number.isFinite(expected)) ||
        (typeof expected === 'string' && (!expected.trim() || expected.length > 200)) ||
        typeof expected === 'object')
    )
      throw Error('Invalid assessment value for ' + m.key)
    const delta =
      typeof expected === 'number' && typeof m.actual === 'number' ? m.actual - expected : null
    const status =
      expected === null || m.actual === null
        ? 'missing'
        : (delta === null ? expected === m.actual : Math.abs(delta) <= m.tolerance + 1e-10)
          ? 'agree'
          : 'different'
    return { ...m, expected, delta, status }
  })
  const differences = rows.filter((r) => r.status === 'different').length,
    missing = rows.filter((r) => r.status === 'missing').length
  const { reference, method, day, kind, basis } = assessment
  return {
    format: 'arqon.comparison/1',
    reference,
    method,
    day,
    kind,
    basis,
    assessmentDigest: await revision(JSON.stringify(assessment)),
    mode: p.survey!.evidence.mode,
    reviewStatus: review.status,
    blocked: review.blocked,
    reviewRequired: true,
    rows,
    differences,
    missing,
    agreed: rows.length - differences - missing,
    status: differences ? 'discrepancy' : missing ? 'incomplete' : 'agreement',
  }
}
export type Comparison = Awaited<ReturnType<typeof compareAssessment>>
export function comparisonHTML(r: Comparison) {
  const esc = (v: unknown) =>
    String(v ?? '—')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
  const num = (v: Value) =>
    typeof v === 'number' ? v.toLocaleString('pt-PT', { maximumFractionDigits: 8 }) : esc(v)
  const title = r.differences
    ? 'Divergências'
    : r.missing
      ? 'Incompleto'
      : 'Concordância dos cálculos'
  return `<!doctype html><html lang="pt"><meta charset="utf-8"><title>Arqon · Conferência</title>
 <style>body{font:15px system-ui;color:#203341;max-width:1020px;margin:32px auto;padding:15px;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:right;padding:6px;border-bottom:1px solid #ccd9da}td:first-child,th:first-child{text-align:left}tr{break-inside:avoid}.warn{color:#982e10}h1{color:#06685c}@media print{body{margin:0}table{font-size:10px}}</style>
 <h1>Arqon · ${title}</h1><p><a href="https://areabranca.pt">by Areabranca</a></p><b>${r.mode === 'simulation' ? 'SIMULAÇÃO' : 'Dados declarados'} · ${r.kind === 'gis' ? 'Cálculo SIG' : 'Avaliação profissional declarada'}</b>
 <p>${esc(r.reference)} · ${esc(r.day)} · ${esc(r.method)}</p>
 <p>${r.agreed} concordantes · ${r.differences} divergentes · ${r.missing} em falta</p>
 <p>Estado da revisão · ${esc(r.reviewStatus)}. A comparação não valida o levantamento ou a classificação do solo. A revisão técnica mantém-se obrigatória.</p>
 <table><thead><tr><th>Indicador</th><th>Referência</th><th>Arqon</th><th>Diferença</th><th>Tolerância</th><th>Resultado</th></tr></thead><tbody>
 ${r.rows.map((x) => '<tr class="' + (x.status === 'agree' ? '' : 'warn') + '"><td>' + esc(x.key) + ' ' + esc(x.unit) + '</td><td>' + num(x.expected) + '</td><td>' + num(x.actual) + '</td><td>' + num(x.delta) + '</td><td>' + num(x.tolerance) + '</td><td>' + (x.status === 'agree' ? 'OK' : x.status === 'missing' ? 'Em falta' : 'Divergência') + '</td></tr>').join('')}</tbody></table>
 <p>Diferença = Arqon − referência. Tolerâncias numéricas para reprodução dos cálculos.</p><small>Projeto · ${esc(r.basis)}<br>Avaliação · ${esc(r.assessmentDigest)}</small></html>`
}

// Export only polygon differences. Control IDs and reviewer details stay in the local report.
export function discrepancyGeoJSON(p: Planning, review: Review) {
  const s = p.survey
  if (!s || !p.parcel.geo) throw Error('Survey evidence required.')
  const features = []
  for (const side of ['cadOnly', 'surOnly'] as const) {
    for (const [index, polygon] of s[side].entries()) {
      const areaM2 = polygon.reduce((sum, ring, i) => sum + (i ? -1 : 1) * Math.abs(area(ring)), 0)
      const coordinates = polygon.map((ring, i) => {
        const oriented = area(ring) > 0 === (i === 0) ? ring : [...ring].reverse()
        return oriented.map(toLonLat)
      })
      features.push({
        type: 'Feature' as const,
        id: side + '-' + (index + 1),
        properties: {
          side: side === 'cadOnly' ? 'cadastre-only' : 'survey-only',
          areaM2,
          simulation: s.evidence.mode === 'simulation',
          basis: review.basis,
          source: p.parcel.geo.reference,
          survey: s.evidence.reference,
        },
        geometry: { type: 'Polygon' as const, coordinates },
      })
    }
  }
  return { type: 'FeatureCollection' as const, features }
}
