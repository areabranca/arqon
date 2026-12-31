import { stormwater } from './stormwater.js'
import { catchments } from './catchments.js'
import type { Model } from './model.js'

export const references = [
  'https://diariodarepublica.pt/dr/detalhe/decreto-regulamentar/23-1995-431873',
  'https://siaia.apambiente.pt/AIADOC/AIA2756/eia_sovenaxxi_anexos_v32019415102334.pdf#page=67',
  'https://www.epa.gov/sites/default/files/2019-02/documents/epaswmm5_1_manual_master_8-2-15.pdf#page=52',
  'https://eprints.hrwallingford.com/id/eprint/495/1/Manual-roof-drainage-system-HRWallingford-SR620.pdf#page=44',
]
// Explicit table, including B/10. Do not derive B or C by scaling A.
const table = [
  [2, 202.72, 162.18, 243.26, -0.577],
  [5, 259.26, 207.41, 311.11, -0.562],
  [10, 290.68, 232.21, 348.82, -0.549],
  [20, 317.74, 254.19, 381.29, -0.538],
  [50, 349.54, 279.63, 419.45, -0.524],
  [100, 365.62, 292.5, 438.75, -0.508],
] as const
export const periods = table.map((r) => r[0])
type Spec = {
  roof: string
  location: string
  region: 'A' | 'B' | 'C' | 'manual'
  minutes: number
  years: number
  intensity?: number
  source?: string
  coefficients?: Record<string, number>
  bore?: Record<string, number>
  manning?: number
  kMm?: number
  fill?: number
}
type Network = ReturnType<typeof stormwater>[number]
type Roof = ReturnType<typeof catchments>[number]
const round = (x: number) => +x.toFixed(8)
const range = (x: unknown, a: number, b: number): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x >= a && x <= b
const label = (s: unknown) =>
  typeof s === 'string' && s.trim().length > 0 && s.length <= 180 && !/[\x00-\x1f]/.test(s)
export function idf(region: string, years: number, minutes: number) {
  const row = table.find((r) => r[0] === years)
  if (!row || !['A', 'B', 'C'].includes(region) || !range(minutes, 5, 120))
    throw Error('Check region, period and duration')
  const a = row[region === 'A' ? 1 : region === 'B' ? 2 : 3],
    b = row[4]
  return { a, b, mmH: a * minutes ** b }
}
function checkMap(value: unknown, valid: (key: string, x: unknown) => boolean) {
  if (
    value !== undefined &&
    (!value ||
      typeof value !== 'object' ||
      Array.isArray(value) ||
      Object.entries(value).some(([k, v]) => !valid(k, v)))
  )
    throw Error('Invalid surface coefficient or internal diameter')
}
function build(spec: Spec, line: number, n: Network, c: Roof) {
  const {
    location,
    region,
    minutes,
    years,
    intensity,
    source,
    coefficients,
    bore,
    manning,
    kMm,
    fill,
  } = spec
  const manual = region === 'manual'
  if (
    Object.keys(spec).some(
      (k) =>
        ![
          'roof',
          'location',
          'region',
          'minutes',
          'years',
          'intensity',
          'source',
          'coefficients',
          'bore',
          'manning',
          'kMm',
          'fill',
        ].includes(k),
    ) ||
    !label(location) ||
    !range(minutes, 5, 120) ||
    !range(years, 1, 1000) ||
    !Number.isInteger(years)
  )
    throw Error('Check location, duration, period and fields')
  if (
    manual ? !label(source) || !range(intensity, 0, 10000) : 'source' in spec || 'intensity' in spec
  )
    throw Error(
      'Manual rainfall needs intensity and source. Regional curves cannot have overrides.',
    )
  if (
    ('manning' in spec && !range(manning, 0.001, 0.2)) ||
    ('kMm' in spec && !range(kMm, 0.001, 10)) ||
    ('fill' in spec && !range(fill, 0.01, 1 / 3))
  )
    throw Error('Check roughness and filling factor')
  checkMap(
    coefficients,
    (key, x) => /^(0|[1-9]\d*)$/.test(key) && Number(key) < c.planes.length && range(x, 0, 1),
  )
  checkMap(bore, (key, x) => range(x, 1, n.pipes.find((p) => p.from === key)?.mm ?? 0))
  const curve = manual ? null : idf(region, years, minutes)
  const mmH = curve?.mmH ?? intensity!
  const warnings: string[] = []
  if (!manual) warnings.push('confirmRegion')
  if (minutes !== 5 || years < 5 || Object.values(coefficients ?? {}).some((x) => x !== 1))
    warnings.push('exploratory')
  if (manual) warnings.push('confirmSource')
  if (n.issues.length) warnings.push('networkReview')
  const areas = new Map<string, number>()
  const loads = new Map<string, number>()
  const outlets = new Map<string, number>()
  let effective = 0,
    unserved = 0
  for (const r of c.regions) {
    const area = r.planM2 * (coefficients?.[r.face] ?? 1)
    effective += area
    if (!r.target.startsWith('outlet/')) {
      unserved += area
      continue
    }
    const inlet = 'R' + r.target.split('/')[1]
    areas.set(inlet, (areas.get(inlet) ?? 0) + area)
  }
  let siteM2=0
  for(const b of n.boxes)if(b.kind==='gully'){
    const a=b.spec.areaM2!*b.spec.coefficient!
    siteM2+=b.spec.areaM2!
    effective+=a
    areas.set(b.id,a)
  }
  for (const r of n.routes) {
    const area = areas.get(r.inlet) ?? 0
    const route = r.via === 'primary' ? r.primary : r.via === 'overflow' ? r.overflow : null
    if (!route) {
      unserved += area
      continue
    }
    for (const from of route.path.slice(0, -1)) loads.set(from, (loads.get(from) ?? 0) + area)
    const end = route.path.at(-1)!
    outlets.set(end, (outlets.get(end) ?? 0) + area)
  }
  const flow = (area: number) => (area * mmH) / 3600
  const pipes = n.pipes.map((p) => {
    const area = loads.get(p.from) ?? 0,
      demand = flow(area),
      vertical = p.kind === 'downpipe'
    const di = bore && Object.hasOwn(bore, p.from) ? bore[p.from] : undefined
    const slope = p.slopePercent === null ? null : p.slopePercent / 100
    const method = vertical ? 'Wyly-Eaton' : 'Manning'
    // Q in L/s, internal bore in mm. Full circular area for the uniform-flow screen.
    const capacity = (mm: number) =>
      vertical
        ? kMm && fill
          ? 2.5e-4 * kMm ** -0.167 * mm ** 2.667 * fill ** 1.667
          : null
        : manning && slope && slope > 0
          ? (((1000 * Math.PI * (mm / 1000) ** 2) / 4) *
              (mm / 4000) ** (2 / 3) *
              Math.sqrt(slope)) /
            manning
          : null
    const cap = di === undefined ? null : capacity(di)
    const blocked = n.issues.some(
      (i) =>
        (i.at === p.from && ['backfall', 'level', 'cycle', 'blocked'].includes(i.code)) ||
        (i.at === p.to && i.code === 'blocked'),
    )
    const status = blocked
      ? 'invalid'
      : !p.areaM2
        ? 'inactive'
        : cap === null
          ? 'missing'
          : demand > cap
            ? 'over'
            : 'within'
    const unit = capacity(1)
    const required =
      unit && demand > 0 && !blocked ? (demand / unit) ** (1 / (vertical ? 2.667 : 8 / 3)) : null
    return {
      from: p.from,
      to: p.to,
      method,
      status,
      internalMm: di ?? null,
      slopePercent: p.slopePercent,
      effectiveM2: round(area),
      demandLs: round(demand),
      capacityLs: cap === null ? null : round(cap),
      utilization: cap && !blocked && p.areaM2 ? round(demand / cap) : null,
      requiredBoreMm: required === null ? null : Math.ceil(required),
    } as const
  })
  return {
    spec,
    line,
    curve,
    mmH: round(mmH),
    warnings,
    references,
    planM2: round(c.planM2+siteM2),
    effectiveM2: round(effective),
    totalLs: round(flow(effective)),
    unservedLs: round(flow(unserved)),
    unservedM2: n.unservedM2,
    outfalls: n.outfalls.map((q) => ({ id: q.id, demandLs: round(flow(outlets.get(q.id) ?? 0)) })),
    pipes,
    comparison: manual
      ? []
      : periods.map((y) => {
          const i = idf(region, y, minutes).mmH
          return { years: y, mmH: round(i), totalLs: round((i * effective) / 3600) }
        }),
  }
}
const store = new WeakMap<Model, ReturnType<typeof build>[]>()
export const rainfall = (m: Model) => store.get(m) ?? []
export function attachRainfall(m: Model, source: string) {
  const studies: ReturnType<typeof build>[] = []
  for (const [i, s] of source.split(/\r?\n/).entries()) {
    const match = s.match(/^\s*\/\/\s*@rainfall\b(.*)$/)
    if (!match) continue
    try {
      const spec: Spec = JSON.parse(match[1]!)
      const n = stormwater(m).find((q) => q.spec.roof === spec?.roof)
      const c = catchments(m).find((q) => q.spec.id === spec?.roof)
      if (!n || !c || studies.some((q) => q.spec.roof === spec.roof))
        throw Error('Use one scenario per existing network')
      studies.push(build(spec, i + 1, n, c))
    } catch (e) {
      throw Error(
        '@rainfall at line ' + (i + 1) + ' · ' + (e instanceof Error ? e.message : String(e)),
      )
    }
  }
  store.set(m, studies)
}
