import type { XY } from './planning.js'

// Local identifiers, independent of the colours and codes used in municipal maps.
const zone = (name: string, article: number, far: number, storeys: number) =>
  Object.freeze({ name, article, far, storeys })
export const feiraZones = Object.freeze({
  C1: zone('Espaços centrais I', 36, 1.4, 7),
  C2: zone('Espaços centrais II', 37, 1.3, 6),
  C3: zone('Espaços centrais III', 38, 1, 4),
  H1: zone('Espaços habitacionais I', 41, 1.6, 10),
  H2: zone('Espaços habitacionais II', 42, 1.3, 6),
  H3: zone('Espaços habitacionais III', 43, 1, 3),
  BD: zone('Espaços urbanos de baixa densidade', 45, 0.7, 3),
})
export const feiraPack = Object.freeze({
  id: 'PT.SMF.2026',
  version: '0.1.0',
  municipality: 'Santa Maria da Feira',
  instrument: '2.ª revisão do PDM · Aviso n.º 30853/2026/2',
  published: '2026-12-16',
  effectiveFrom: '2026-12-17',
  checkedOn: '2026-12-24',
  source: 'https://diariodarepublica.pt/dr/detalhe/aviso/30853-2026-1205178971',
  maps: 'https://cm-feira.pt/web/guest/pdm',
})
const fronts = Object.freeze({ detached: 18, semi: 11, row: 8 })
export interface FeiraEvidence {
  pack: typeof feiraPack.id
  mode?: 'simulation' | 'documented'
  mapReference?: string
  zone?: keyof typeof feiraZones
  context?: 'standard' | 'special'
  land?: 'lot' | 'parcel'
  form?: keyof typeof fronts
  publicEdge?: number
  facadeM?: number
  datumZero?: boolean
  excludedM2?: number
}
const tag = /^[ \t]*\/\/[ \t]*@pdm\b([^\r\n]*)/gm
function validate(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw Error('Expected @pdm object.')
  const e = value as Record<string, unknown>
  if (e.pack !== feiraPack.id) throw Error('Unsupported PDM package.')
  const choices = {
    mode: ['simulation', 'documented'],
    zone: Object.keys(feiraZones),
    context: ['standard', 'special'],
    land: ['lot', 'parcel'],
    form: Object.keys(fronts),
  }
  for (const [k, v] of Object.entries(e)) {
    if (k === 'pack') continue
    if (
      Object.hasOwn(choices, k) &&
      typeof v === 'string' &&
      choices[k as keyof typeof choices].includes(v)
    )
      continue
    if (k === 'mapReference' && typeof v === 'string' && !/[\r\n]/.test(v)) continue
    if (k === 'datumZero' && typeof v === 'boolean') continue
    if (typeof v === 'number' && Number.isFinite(v)) {
      if (k === 'publicEdge' && v >= 1 && Number.isInteger(v) && v <= 64) continue
      if (k === 'facadeM' && v > 0) continue
      if (k === 'excludedM2' && v >= 0) continue
    }
    throw Error('Invalid PDM field · ' + k)
  }
  return value as FeiraEvidence
}
function match(source: string) {
  const matches = [...source.matchAll(tag)]
  if (matches.length > 1) throw Error('Duplicate @pdm declaration.')
  return matches[0]
}
export function readPDM(source: string) {
  const m = match(source)
  return m ? validate(JSON.parse(m[1]!)) : null
}
export function pdmEdit(source: string, evidence: FeiraEvidence | null) {
  const m = match(source)
  const nl = source.includes('\r\n') ? '\r\n' : '\n'
  const text = evidence ? '// @pdm ' + JSON.stringify(validate(evidence)) : ''
  const edit = m
    ? { start: m.index, end: m.index + m[0].length, text }
    : {
        start: source.length,
        end: source.length,
        text: text ? (source.endsWith('\n') ? '' : nl) + text + nl : '',
      }
  if (
    new TextEncoder().encode(source.slice(0, edit.start) + edit.text + source.slice(edit.end))
      .length > 262144
  )
    throw Error('Source exceeds 256 KiB.')
  return edit
}
type Measures = {
  boundary: XY[]
  areaM2: number
  grossAllM2: number
  coveragePct: number | null
  storeys: number
  hasZero: boolean
}
type Status = 'within' | 'outside' | 'missing' | 'review'
export interface PDMFinding {
  key: string
  label: string
  article: string
  actual: number | null
  limit: number | null
  unit: string
  comparison: 'min' | 'max'
  status: Status
  note: string
}
export function assessFeira(e: FeiraEvidence, m: Measures) {
  validate(e)
  const findings: PDMFinding[] = []
  const z = e.zone ? feiraZones[e.zone] : null
  const base = {
    pack: feiraPack,
    evidence: e,
    zone: z,
    findings,
    professionalReviewRequired: true as const,
  }
  function pause(status: 'missing' | 'review', note: string) {
    findings.push({
      key: 'scope',
      label: 'Âmbito',
      article: '8, 30–31',
      actual: null,
      limit: null,
      unit: '',
      comparison: 'max',
      status,
      note,
    })
    return base
  }
  if (!z || !e.mode || !e.mapReference?.trim())
    return pause('missing', 'Indicar a zona, a origem do estudo e a referência cartográfica.')
  if (e.context === 'special')
    return pause(
      'review',
      'Rever usos, direitos anteriores, instrumentos especiais, colmatação e frente consolidada.',
    )
  if (!e.context || !e.land || !e.form)
    return pause('missing', 'Confirmar moradia nova, regime do terreno e tipologia.')
  if (m.coveragePct === null)
    return pause('review', 'A projeção ultrapassa a parcela. Rever limites.')
  const low = e.zone === 'BD'
  const art = String(z.article)
  function check(
    key: string,
    label: string,
    article: string,
    actual: number | null,
    limit: number | null,
    comparison: 'min' | 'max',
    unit: string,
    note = '',
    manual = false,
  ) {
    const ok =
      actual !== null &&
      limit !== null &&
      (comparison === 'max' ? actual <= limit + 1e-8 : actual + 1e-8 >= limit)
    findings.push({
      key,
      label,
      article,
      actual: actual === null ? null : Number(actual.toFixed(9)),
      limit,
      comparison,
      unit,
      note,
      status: manual
        ? 'review'
        : actual === null || limit === null
          ? 'missing'
          : ok
            ? 'within'
            : 'outside',
    })
  }
  const i = (e.publicEdge ?? 0) - 1
  const a = m.boundary[i],
    b = m.boundary[(i + 1) % m.boundary.length]
  const front = a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : null
  if (e.land === 'lot') {
    check(
      'area',
      'Área do lote',
      art + (low ? ' b)' : ' c)'),
      m.areaM2,
      low ? 300 : 200,
      'min',
      'm²',
    )
    check(
      'front',
      'Frente do lote',
      art + (low ? ' b)' : ' c)'),
      front,
      fronts[e.form],
      'min',
      'm',
      front === null ? 'Indicar uma aresta completa confinante com espaço público.' : '',
    )
  }
  const narrow =
    e.land === 'parcel' && front !== null && e.facadeM !== undefined && front < e.facadeM
  check(
    'access',
    'Frente pública',
    '30 (1–3)',
    front,
    e.facadeM === undefined ? null : Math.max(3, e.facadeM),
    'min',
    'm',
    narrow
      ? 'Rever a regra de frente exígua.'
      : !front || !e.facadeM
        ? 'Confirmar aresta pública e maior fachada.'
        : '',
    narrow,
  )
  if (low || e.land === 'parcel')
    check(
      'coverage',
      'Ocupação',
      low ? '45 a)' : '30 (4–5)',
      m.coveragePct,
      low ? 60 : 70,
      'max',
      '%',
    )
  const datum = e.datumZero === true && m.hasZero
  const invalid = e.excludedM2 !== undefined && e.excludedM2 > m.grossAllM2
  const far =
    datum && !invalid && e.excludedM2 !== undefined
      ? (m.grossAllM2 - e.excludedM2) / m.areaM2
      : null
  const datumNote = 'Confirmar a soleira no piso à cota zero.'
  check(
    'far',
    'Utilização',
    art + ' a) · 30 (7)',
    far,
    z.far,
    'max',
    '',
    invalid
      ? 'Exclusões superiores à área total.'
      : !datum
        ? datumNote
        : e.excludedM2 === undefined
          ? 'Declarar exclusões, incluindo zero.'
          : '',
    invalid || e.datumZero === false,
  )
  const extra = e.zone === 'H3' && m.storeys === 4 && datum
  check(
    'storeys',
    'Pisos acima da soleira',
    art + (low ? ' c)' : ' b)'),
    datum ? m.storeys : null,
    z.storeys,
    'max',
    '',
    extra ? 'Validar desvão do telhado ou piso recuado.' : datum ? '' : datumNote,
    extra || e.datumZero === false,
  )
  const budget = z.far * m.areaM2
  const counted = far === null ? null : m.grossAllM2 - e.excludedM2!
  return {
    ...base,
    grossAllM2: m.grossAllM2,
    countedM2: counted === null ? null : Number(counted.toFixed(6)),
    farBudgetM2: Number(budget.toFixed(6)),
    farBalanceM2: counted === null ? null : Number((budget - counted).toFixed(6)),
  }
}
export type FeiraReport = ReturnType<typeof assessFeira>
export const pdmLabels = {
  within: 'Dentro do limite',
  outside: 'Fora do limite',
  missing: 'Faltam dados',
  review: 'Revisão técnica',
}
export function feiraHTML(r: FeiraReport) {
  const esc = (s: string) =>
    s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const n = (v: number | null | undefined) =>
    v == null ? '—' : v.toLocaleString('pt-PT', { maximumFractionDigits: 6 })
  const e = validate(r.evidence)
  const rows = r.findings
    .map(
      (f) =>
        '<tr><td>' +
        esc(f.label) +
        ' · art. ' +
        esc(f.article) +
        '</td><td>' +
        n(f.actual) +
        ' ' +
        esc(f.unit) +
        '</td><td>' +
        (f.comparison === 'max' ? '≤ ' : '≥ ') +
        n(f.limit) +
        '</td><td class="' +
        (f.status === 'within' ? 'ok' : 'warn') +
        '">' +
        esc(pdmLabels[f.status]) +
        '<br>' +
        esc(f.note) +
        '</td></tr>',
    )
    .join('')
  return `<section><h2>Santa Maria da Feira · ${e.mode === 'simulation' ? 'SIMULAÇÃO' : e.mode === 'documented' ? 'Zoneamento declarado' : 'Origem por confirmar'}</h2>
 <p>${esc(r.zone?.name ?? 'Zona por identificar')} · ${esc(e.mapReference ?? '—')}</p>
 <p>${e.land === 'lot' ? 'Lote' : e.land === 'parcel' ? 'Parcela' : 'Terreno por confirmar'} · ${e.form ? { detached: 'Isolada', semi: 'Geminada', row: 'Banda' }[e.form] : 'Tipologia por confirmar'} · Aresta ${n(e.publicEdge)} · Fachada ${n(e.facadeM)} m</p>
 ${'grossAllM2' in r ? '<p>Todos os pisos ' + n(r.grossAllM2) + ' m² · Exclusões declaradas ' + n(e.excludedM2) + ' m² · Área de referência pelo índice ' + n(r.farBudgetM2) + ' m² · Saldo pelo índice ' + n(r.farBalanceM2) + ' m²</p>' : ''}
 <table><thead><tr><th>PDM · artigo</th><th>Estimativa</th><th>Limite</th><th>Análise parcial</th></tr></thead><tbody>${rows}</tbody></table>
 <p>Verificar cartografia, condicionantes, direitos anteriores, alinhamentos, áreas e exceções com o técnico responsável. Sem validação geográfica automática ou decisão de licenciamento.</p>
 <small><a href="${feiraPack.source}">${feiraPack.instrument}</a> · <a href="${feiraPack.maps}">Plantas municipais</a> · ${feiraPack.id} v${feiraPack.version} · Vigência desde ${feiraPack.effectiveFrom} · Consulta ${feiraPack.checkedOn}</small></section>`
}
