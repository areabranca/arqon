import { matchPDM, writePDM } from './pdm-data.js'
import {
  assessFeira,
  feiraPack,
  feiraZones,
  validateFeira,
  type FeiraEvidence,
  type PDMFinding,
} from './feira.js'
import { reviewed } from './licensing-dates.js'
import { readPT } from './portugal.js'

const dr = 'https://diariodarepublica.pt/dr/detalhe/'
const common = { version: '0.1.0', checkedOn: reviewed }
export const municipalPacks = {
  [feiraPack.id]: { ...feiraPack, zones: feiraZones },
  'PT.OVR.2024': {
    ...common,
    id: 'PT.OVR.2024',
    municipality: 'Ovar',
    instrument: 'Aviso 12001/2024/2',
    source: dr + 'aviso/12001-2024-868101293',
    maps: 'https://www.cm-ovar.pt/pt/menu/2780/pdm---plano-diretor-municipal.aspx',
    zones: {
      H1: {
        name: 'Espaços habitacionais · grau I',
        article: '79.º, n.º 1',
        coverage: 80,
        far: 2.4,
        sealed: 90,
        floors: 4,
        height: 13,
      },
      H2: {
        name: 'Espaços habitacionais · grau II',
        article: '79.º, n.º 2',
        coverage: 50,
        far: 0.7,
        sealed: 65,
        floors: 2,
        height: 7.5,
      },
      BD: {
        name: 'Espaços urbanos de baixa densidade',
        article: '88.º',
        coverage: 50,
        far: 0.6,
        sealed: 70,
        floors: 2,
        height: 7.5,
      },
    },
  },
  'PT.VNG.2009': {
    ...common,
    id: 'PT.VNG.2009',
    municipality: 'Vila Nova de Gaia',
    instrument: 'Aviso 14327/2009 · arts. 57.º e 58.º',
    source: dr + 'aviso/14327-2009-1239835',
    maps: 'https://files.diariodarepublica.pt/2s/2009/08/155000000/3247332545.pdf#page=10',
    zones: {
      MC: { name: 'Áreas urbanizadas consolidadas de moradias' },
      MT: { name: 'Áreas urbanizadas em transformação de moradias' },
    },
  },
  'PT.PRT.2025': {
    ...common,
    id: 'PT.PRT.2025',
    municipality: 'Porto',
    instrument: 'Aviso 14529/2025/2',
    source: dr + 'aviso/14529-2025-920793088',
    maps: 'https://pdm.cm-porto.pt/documentacao/',
    zones: {
      M: { name: 'Área de edifícios de tipo moradia' },
      BD: { name: 'Espaços urbanos de baixa densidade' },
    },
  },
} as const
export type PackId = keyof typeof municipalPacks
type LocalId = Exclude<PackId, typeof feiraPack.id>
export interface LocalEvidence {
  pack: LocalId
  zone?: string
  mode?: 'simulation' | 'documented'
  context?: 'standard' | 'special'
  mapReference?: string
  datumZero?: boolean
  excludedM2?: number
  imperviousM2?: number
  facadeHeightM?: number
  bodyM?: number
  upperHeightM?: number
  upperSetbackM?: number
}
export type MunicipalEvidence = LocalEvidence | FeiraEvidence
export const municipalKey = (name: string) => {
  const s = name.trim().toLocaleLowerCase('pt-PT').replace(/\s+/g, ' ')
  return s === 'gaia' ? 'vila nova de gaia' : s
}
export function packFor(name: string) {
  return Object.values(municipalPacks).find(
    (p) => municipalKey(name) === municipalKey(p.municipality),
  )
}
export function localFields(pack: LocalId, zone?: string) {
  if (pack === 'PT.OVR.2024') return ['excludedM2', 'imperviousM2', 'facadeHeightM']
  if (pack === 'PT.VNG.2009') return zone === 'MC' ? ['bodyM'] : []
  return zone === 'BD'
    ? ['imperviousM2', 'excludedM2']
    : ['imperviousM2', 'upperHeightM', 'upperSetbackM']
}
function validate(value: unknown): MunicipalEvidence {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Rever @pdm.')
  const o = value as Record<string, unknown>
  if (o.pack === feiraPack.id) return validateFeira(value)
  if (typeof o.pack !== 'string' || !Object.hasOwn(municipalPacks, o.pack))
    throw Error('Perfil @pdm desconhecido.')
  const id = o.pack as LocalId
  const allowed = localFields(id, String(o.zone))
  for (const [k, v] of Object.entries(o)) {
    if (k === 'pack') continue
    if (k === 'zone' && typeof v === 'string' && Object.hasOwn(municipalPacks[id].zones, v))
      continue
    if (k === 'mode' && (v === 'simulation' || v === 'documented')) continue
    if (k === 'context' && (v === 'standard' || v === 'special')) continue
    if (k === 'datumZero' && typeof v === 'boolean') continue
    if (k === 'mapReference' && typeof v === 'string' && !/[\r\n]/.test(v) && v.length <= 2000)
      continue
    if (
      allowed.includes(k) &&
      typeof v === 'number' &&
      Number.isFinite(v) &&
      v <= 1e10 &&
      v >= (['excludedM2', 'imperviousM2', 'upperSetbackM'].includes(k) ? 0 : 0.001)
    )
      continue
    throw Error('Rever @pdm · ' + k)
  }
  return value as LocalEvidence
}
export function readMunicipal(source: string) {
  const m = matchPDM(source)
  return m ? validate(JSON.parse(m[1]!)) : null
}
export function municipalEdit(source: string, e: MunicipalEvidence | null) {
  return writePDM(source, e ? validate(e) : null)
}
type Measures = Parameters<typeof assessFeira>[1] & {
  floorAreas: { areaM2: number; elevation: number }[]
  below: boolean
}
export type LocalReport = {
  pack: (typeof municipalPacks)[LocalId]
  zone: { name: string } | null
  evidence: LocalEvidence
  findings: PDMFinding[]
  professionalReviewRequired: true
}
export function assessMunicipal(source: string, e: MunicipalEvidence, m: Measures) {
  const pt = readPT(source).context
  const pack = municipalPacks[e.pack]
  const conflict =
    pt &&
    (pt.country !== 'PT' ||
      pt.scope !== 'new-dwelling' ||
      (pt.municipality && municipalKey(pt.municipality) !== municipalKey(pack.municipality)))
  if (e.pack === feiraPack.id) {
    if (!conflict) return assessFeira(e, m)
    const r = assessFeira({ ...e, context: 'special' }, m)
    r.evidence = e
    r.findings[0]!.note = 'Rever município, país e âmbito declarados em @pt.'
    return r
  }
  return local(e, m, !!conflict)
}
function local(e: LocalEvidence, m: Measures, conflict: boolean): LocalReport {
  const pack = municipalPacks[e.pack]
  const zone = Object.entries(pack.zones).find(([key]) => key === e.zone)?.[1] ?? null
  const findings: PDMFinding[] = []
  const result = { pack, evidence: e, zone, findings, professionalReviewRequired: true as const }
  function check(
    key: string,
    label: string,
    article: string,
    value: number | null | undefined,
    limit: number | null,
    unit: string,
    note = '',
    manual = false,
    comparison: 'min' | 'max' = 'max',
  ) {
    const actual = value == null ? null : Number(value.toFixed(9))
    const status = manual
      ? 'review'
      : actual === null || limit === null
        ? 'missing'
        : (comparison === 'max' ? actual <= limit + 1e-8 : actual + 1e-8 >= limit)
          ? 'within'
          : 'outside'
    findings.push({ key, label, article, actual, limit, unit, note, comparison, status })
  }
  const article =
    e.pack === 'PT.OVR.2024'
      ? '72.º, 79.º e 88.º'
      : e.pack === 'PT.VNG.2009'
        ? '41.º, 57.º e 58.º'
        : '30.º e 47.º'
  const hold = conflict
    ? 'Rever município, país e âmbito em @pt.'
    : e.context === 'special'
      ? 'Rever exceções, instrumentos especiais, frente dominante e condicionantes.'
      : m.coveragePct === null
        ? 'A projeção ultrapassa a parcela.'
        : ''
  if (hold || !e.mode || !e.mapReference?.trim() || !zone || !e.context) {
    check(
      'scope',
      'Âmbito',
      article,
      null,
      null,
      '',
      hold || 'Confirmar a zona, carta, origem e regime aplicável.',
      !!hold,
    )
    return result
  }
  const datum = m.hasZero && e.datumZero === true
  const levels = datum ? m.storeys : null
  const levelNote = datum ? '' : 'Confirmar a correspondência dos pisos com o referencial do PDM.'
  const sealed = e.imperviousM2
  const invalid =
    sealed !== undefined &&
    (sealed > m.areaM2 ||
      (m.coveragePct !== null && sealed + 1e-6 < (m.areaM2 * m.coveragePct) / 100))
  function impermeability(art: string, max: number) {
    check(
      'sealed',
      'Impermeabilização',
      art,
      invalid || sealed === undefined ? null : (100 * sealed) / m.areaM2,
      max,
      '%',
      invalid
        ? 'Área superior à parcela ou inferior à projeção modelada. Rever os critérios de medição.'
        : 'Área regulamentar declarada, a conferir na implantação.',
      invalid,
    )
  }
  function ratio(art: string, max: number) {
    const bad = e.excludedM2 !== undefined && e.excludedM2 > m.grossAllM2
    const actual =
      bad || e.excludedM2 === undefined || !datum ? null : (m.grossAllM2 - e.excludedM2) / m.areaM2
    check(
      'far',
      e.pack === 'PT.PRT.2025' ? 'Edificação' : 'Utilização',
      art,
      actual,
      max,
      'm²/m²',
      bad
        ? 'Exclusões superiores à área total.'
        : levelNote || 'Todos os pisos menos exclusões declaradas, incluindo zero.',
      bad,
    )
  }
  if (e.pack === 'PT.OVR.2024') {
    const zones = municipalPacks[e.pack].zones
    const z = zones[e.zone as keyof typeof zones]
    check(
      'coverage',
      'Ocupação',
      z.article + ' a)',
      m.coveragePct,
      z.coverage,
      '%',
      m.below ? 'Rever projeção de caves.' : 'Confirmar implantação e alinhamentos do art. 72.º.',
      m.below,
    )
    ratio(z.article + ' b)', z.far)
    impermeability(z.article + ' c)', z.sealed)
    check('storeys', 'Pisos acima da soleira', z.article + ' d)', levels, z.floors, 'un', levelNote)
    check(
      'facade',
      'Altura da fachada',
      z.article + ' e)',
      e.facadeHeightM,
      z.height,
      'm',
      'Altura regulamentar declarada.',
    )
  } else if (e.pack === 'PT.VNG.2009') {
    const consolidated = e.zone === 'MC'
    const art = consolidated ? '57.º, n.º 2 c)' : '58.º, n.º 3'
    if (consolidated)
      check(
        'body',
        'Comprimento do corpo contínuo',
        '57.º, n.º 2 b)',
        e.bodyM,
        24,
        'm',
        'Confirmar o corpo contínuo, alinhamento e morfologia.',
      )
    check(
      'storeys',
      'Cércea em pisos',
      art,
      levels,
      2,
      'un',
      levelNote ||
        (levels === 3
          ? 'Terceiro piso parcial. Rever art. 41.º, n.º 3.'
          : 'Confirmar dominância e colmatação.'),
      levels === 3,
    )
    if (levels === 3) {
      const [a, b, c] = [...m.floorAreas].sort((a, b) => a.elevation - b.elevation)
      const distinct =
        a && b && c && a.elevation < b.elevation && b.elevation < c.elevation && b.areaM2 > 0
      check(
        'third',
        'Área do 3.º piso / 2.º piso',
        art,
        distinct ? (100 * c.areaM2) / b.areaM2 : null,
        50,
        '%',
        distinct
          ? 'Comparação geométrica. Rever áreas brutas e admissibilidade do terceiro piso.'
          : 'Rever ordem e áreas dos pisos.',
        !distinct,
      )
    }
  } else if (e.zone === 'M') {
    impermeability('30.º, n.º 1 b)', 60)
    check(
      'storeys',
      'Pisos acima do solo',
      '30.º, n.º 1 c)',
      levels,
      3,
      'un',
      levelNote || 'Confirmar colmatação e UOPG.',
    )
    if (levels !== null && levels > 1)
      check(
        'setback',
        'Afastamento mínimo dos pisos superiores',
        '30.º, n.º 1 d)',
        e.upperSetbackM,
        e.upperHeightM === undefined ? null : Math.max(3, e.upperHeightM / 2),
        'm',
        'Confirmar altura, estremas e empenas. Medições declaradas.',
        false,
        'min',
      )
  } else if (m.areaM2 >= 1000) {
    impermeability('47.º, n.º 2', 30)
    ratio('47.º, n.º 2', 0.2)
  } else {
    check(
      'scope',
      'Parcela inferior a 1 000 m²',
      '47.º, n.os 2 a 4',
      null,
      null,
      '',
      'Verificar integração urbanística e paisagística, alinhamentos e UOPG antes de aplicar o regime de exceção.',
      true,
    )
  }
  return result
}
