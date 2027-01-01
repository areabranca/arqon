import { billOfQuantities } from './bill.js'
import { feiraPack, pdmLabels, type PDMFinding } from './feira.js'
import { municipalKey as key, municipalPacks, packFor, readMunicipal } from './municipal.js'
import { planning, projectAreas, readParcel, type Planning } from './planning.js'
import { readPT } from './portugal.js'
import { revision } from './review.js'
import { terrainReview } from './terrain.js'
import { licensingDates, reviewed, type Stage } from './licensing-dates.js'
import { advice, documents, procedures, type Procedure } from './licensing-list.js'
import type { Result } from './model.js'

export { procedures }
export type { Procedure }
export const fields = {
  applicant: 'Requerente',
  location: 'Local da intervenção e freguesia',
  property: 'Registo, matriz e antecedentes',
  purpose: 'Operação, usos e programa',
  surroundings: 'Envolvente, espaço público e património',
  design: 'Solução e integração urbana e paisagística',
  networks: 'Acessos, estacionamento e infraestruturas',
  zoning: 'Classe e categoria do solo, artigo e cartografia',
  localRules: 'Regulamentação municipal e referências locais',
  constraints: 'Servidões, restrições e condicionantes',
  justification: 'Parâmetros aplicáveis, justificação e medidas de mitigação',
  allocation: 'Áreas por uso, cedências e espaços coletivos',
  costSource: 'Fonte, data e âmbito do preço, incluindo regime de IVA',
} as const
export const figures = {
  dwellings: 'Fogos',
  affordable: 'Fogos públicos, de custos controlados ou acessíveis',
  parking: 'Estacionamentos',
  facadeM: 'Altura da fachada (m)',
  heightM: 'Altura da edificação (m)',
  volumeM3: 'Volumetria (m³)',
  housingM2: 'Habitação (m²)',
  affordableM2: 'Habitação pública, de custos controlados ou acessível (m²)',
  servicesM2: 'Comércio e serviços (m²)',
  otherUseM2: 'Outros usos (m²)',
  collectiveM2: 'Espaços verdes e de utilização coletiva (m²)',
  roadsM2: 'Infraestruturas viárias (m²)',
  equipmentM2: 'Equipamentos (m²)',
  sealedM2: 'Área impermeabilizada física (m²)',
  permeableM2: 'Área permeável física (m²)',
  unitEUR: 'Referência de construção (€/m²)',
  otherEUR: 'Trabalhos adicionais (€)',
}
export type Settings = {
  procedure: Procedure
  municipality: string
  start: string
  action: string
  stage: Stage
} & Partial<Record<keyof typeof fields, string>> &
  Partial<Record<keyof typeof figures, number>>
const marker = /^[ \t]*\/\/[ \t]*@licensing\b([^\r\n]*)/gm
function validate(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Rever @licensing.')
  const o = value as Record<string, unknown>
  if (
    typeof o.procedure !== 'string' ||
    !Object.hasOwn(procedures, o.procedure) ||
    !['unknown', 'preliminary', 'later'].some((s) => s === o.stage)
  )
    throw Error('Rever procedimento e fase.')
  const required = ['start', 'action', 'municipality']
  if (required.some((k) => typeof o[k] !== 'string')) throw Error('Rever município e datas.')
  for (const [k, v] of Object.entries(o)) {
    if (k === 'procedure' || k === 'stage') continue
    if (Object.hasOwn(figures, k)) {
      if (
        typeof v !== 'number' ||
        !Number.isFinite(v) ||
        v < 0 ||
        v > 1e10 ||
        (['dwellings', 'affordable', 'parking'].includes(k) && !Number.isInteger(v))
      )
        throw Error('Rever valor · ' + k)
    } else if (
      (!Object.hasOwn(fields, k) && !required.includes(k)) ||
      typeof v !== 'string' ||
      v.length > 4000 ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)
    )
      throw Error('Rever campo · ' + k)
  }
  if (Number(o.affordable) > Number(o.dwellings)) throw Error('Rever o número de fogos.')
  if (Number(o.affordableM2) > Number(o.housingM2)) throw Error('Rever a área de habitação.')
  return o as Settings
}
function match(source: string) {
  const found = [...source.matchAll(marker)]
  if (found.length > 1) throw Error('Existe mais de uma ficha @licensing.')
  return found[0]
}
export function readLicensing(source: string): Settings {
  const entry = match(source)
  if (entry) return validate(JSON.parse(entry[1]!))
  const pdm = readMunicipal(source)
  return {
    procedure: 'licence',
    municipality:
      readPT(source).context?.municipality ?? (pdm ? municipalPacks[pdm.pack].municipality : ''),
    start: '',
    action: '',
    stage: 'unknown',
  }
}
export function licensingEdit(source: string, settings: Settings) {
  const row =
    '// @licensing ' +
    JSON.stringify(validate(settings))
      .replaceAll('\u2028', '\\u2028')
      .replaceAll('\u2029', '\\u2029')
  const m = match(source),
    nl = source.includes('\r\n') ? '\r\n' : '\n'
  const edit = m
    ? { start: m.index, end: m.index + m[0].length, text: row }
    : {
        start: source.length,
        end: source.length,
        text: (source.endsWith('\n') ? '' : nl) + row + nl,
      }
  if (
    new TextEncoder().encode(source.slice(0, edit.start) + edit.text + source.slice(edit.end))
      .length > 262144
  )
    throw Error('A fonte excede 256 KiB.')
  return edit
}
const dr = 'https://diariodarepublica.pt/dr/detalhe/'
const national = [
  ['RJUE · aplicação no tempo', dr + 'decreto-lei/108-2026-1128002421'],
  ['Entrada em vigor', dr + 'decreto-lei/155-b-2026-1153967387'],
  ['Portaria 320/2026/1', dr + 'portaria/320-2026-1153698591'],
  ['Alterações de dezembro', dr + 'portaria/588-2026-1207374461'],
]
export function municipalProfile(name: string, action: string) {
  const pack = packFor(name)
  const municipality = pack?.municipality ?? name.trim()
  const sources: string[][] = []
  let note =
    'Confirmar o regulamento, os planos, a cartografia, as taxas e os formulários com a câmara municipal.'
  let profile = 'manual'
  if (key(name) === key(feiraPack.municipality)) {
    profile = 'feira'
    sources.push([
      'Formulários municipais',
      'https://cm-feira.pt/web/guest/atendimento/formularios?inheritRedirect=true',
    ])
    note = 'Conferir a síntese da operação no Balcão Online e a versão do impresso. '
    if (action >= feiraPack.effectiveFrom && action <= reviewed) {
      sources.push(
        ['PDM — Santa Maria da Feira', 'https://cm-feira.pt/pt/web/guest/pdm'],
        [feiraPack.instrument, feiraPack.source],
      )
      note +=
        'Conferir categoria e nível de solo na cartografia da 2.ª revisão e verificar as disposições transitórias.'
    } else note += 'Confirmar a versão do plano aplicável à data do ato.'
  } else if (pack?.id === 'PT.OVR.2024') {
    profile = 'ovar'
    note =
      'Confirmar grau habitacional, alinhamentos, afastamentos e risco de inundação na cartografia aplicável.'
    sources.push(
      [pack.instrument, pack.source],
      ['PDM de Ovar', pack.maps],
      ['Riscos de inundação · Ovar', dr + 'aviso/18698-2024-885605346'],
    )
  } else if (pack?.id === 'PT.VNG.2009') {
    profile = 'gaia'
    note =
      'Conferir a carta de qualificação do solo, a dominância da frente urbana, os planos especiais e as salvaguardas.'
    sources.push(
      [pack.instrument, pack.source],
      ['Regulamento de Gaia', pack.maps],
      ['Orla costeira', dr + 'aviso/15421-2023-219975937'],
      ['Riscos de inundação · Gaia', dr + 'declaracao/60-2024-885028376'],
    )
  } else if (key(name) === 'porto') {
    profile = 'porto'
    note =
      'Conferir a instrução no Portal do Munícipe, o Código Regulamentar e as cartas de risco de inundação aplicáveis ao local.'
    sources.push(
      [
        'Urbanização e Edificação · Porto',
        'https://www.cm-porto.pt/urbanismo/urbanizacao-e-edificacao',
      ],
      ['Regulamentação municipal · Porto', dr + 'regulamento/1222-2025-944874377'],
      ['PDM — Porto · adaptação', dr + 'aviso/14529-2025-920793088'],
    )
  }
  return { profile, municipality, note, sources }
}
export const numberPT = (n: number, digits = 2) =>
  n.toLocaleString('pt-PT', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const money = (n: number) => Math.round(n * 100) / 100
export type Metric = {
  label: string
  value: number | null
  unit: string
  basis: string
  rule?: PDMFinding
}
export async function prepareLicensing(
  source: string,
  compile: (s: string) => Result,
  settings = readLicensing(source),
) {
  validate(settings)
  const result = compile(source)
  if (!result.success) throw Error(result.diagnostics[0]?.message ?? 'Modelo inválido.')
  const model = result.model
  const inputs = JSON.parse(JSON.stringify(settings)) as Settings
  const originalRevision = await revision(source)
  const config = licensingEdit(source, inputs)
  const draftRevision = await revision(
    source.slice(0, config.start) + config.text + source.slice(config.end),
  )
  const regime = licensingDates(inputs.start, inputs.action, inputs.stage)
  const city = municipalProfile(inputs.municipality, inputs.action)
  const municipal = city.municipality || 'Município por confirmar'
  const issues: string[] = []
  const pt = readPT(source).context
  const pdm = readMunicipal(source)
  const conflict =
    !!(pt?.municipality && key(pt.municipality) !== key(municipal)) ||
    !!(pdm && packFor(municipal)?.id !== pdm.pack)
  if (!city.municipality) issues.push('Indicar o município.')
  if (conflict)
    issues.push(
      'Município divergente de @pt ou @pdm. Rever a localização. Verificações locais suspensas.',
    )
  if (pt && pt.country !== 'PT') issues.push('Confirmar jurisdição portuguesa.')
  if (city.profile === 'manual')
    issues.push(
      'Sem perfil local pré-configurado. Identificar os instrumentos e artigos municipais.',
    )
  if (regime !== 'original' && regime !== 'amended') issues.push(advice[regime])
  const isTerrain = inputs.procedure === 'terrain'
  const simple = inputs.procedure === 'pip1'
  const areaRows: Metric[] = []
  const add = (label: string, value: number | null | undefined, unit: string, basis: string) => {
    areaRows.push({ label, value: value ?? null, unit, basis })
  }
  const parcel = readParcel(source)
  let plan: Planning | null = null,
    shape: ReturnType<typeof projectAreas> | null = null
  const usePDM =
    !conflict &&
    (regime === 'original' || regime === 'amended') &&
    (!pt || pt.country === 'PT') &&
    !!pdm &&
    (pdm.pack !== feiraPack.id || inputs.action >= feiraPack.effectiveFrom) &&
    inputs.action <= reviewed &&
    !isTerrain &&
    inputs.procedure !== 'pip1' &&
    (!pt || pt.scope === 'new-dwelling')
  try {
    shape = projectAreas(model)
    if (parcel)
      plan = planning(
        usePDM ? source : source.replace(/^[ \t]*\/\/[ \t]*@pdm\b[^\r\n]*/gm, ''),
        model,
      )
  } catch (e) {
    issues.push('Geometria urbanística por conferir · ' + (e as Error).message)
  }
  if (!parcel)
    issues.push('Sem @parcel. Confirmar área do prédio, limites, índices e superfícies exteriores.')
  if (plan && plan.checks.coveragePct.actual === null)
    issues.push('Projeção fora da parcela. Índices suspensos.')
  if (plan && plan.sealedM2 === null)
    issues.push('Rever limites e sobreposição das superfícies impermeabilizadas.')
  if (plan?.parcel.geo)
    issues.push('Conferir o sistema de coordenadas e a correspondência com o levantamento.')
  if (plan?.survey) issues.push('Consultar a conciliação dos limites levantados no painel Terreno.')
  if (!pdm && city.profile !== 'manual' && !simple && !isTerrain)
    issues.push(
      'Selecionar o PDM e a zona no painel Terreno. Sem confirmação cartográfica automática.',
    )
  if (pdm && !usePDM) issues.push('Perfil @pdm sem aplicação automática a esta seleção.')
  if (plan?.municipal?.evidence.mode === 'simulation')
    issues.push('Zonamento simulado. Não utilizar como prova cartográfica.')
  const floorRows = model.floors.map((f) => ({
    floor: f.name,
    elevation: f.elevation,
    rooms: f.rooms.filter((r) => r.kind === 'room').map((r) => ({ name: r.name, area: r.area })),
    gross: shape?.floorAreas.find((r) => r.floor === f.name)?.areaM2 ?? null,
  }))
  const below = floorRows.filter((r) => r.elevation < 0).length
  const gross = shape?.grossM2 ?? null
  if (below)
    issues.push('Existem pisos abaixo da cota zero. Rever implantação, áreas e custo global.')
  if (model.floors.some((f) => f.rooms.some((r) => r.kind !== 'room')))
    issues.push('Conferir espaços exteriores, anexos e superfícies declaradas separadamente.')
  const method = shape?.physical
    ? 'Envolventes explícitas, confirmar vazios'
    : 'Compartimentos e paredes modeladas'
  add('Superfície da parcela', plan?.areaM2, 'm²', parcel?.reference ?? 'Por documentar')
  if (!isTerrain) {
    for (const f of floorRows) {
      add(
        f.floor + ' · soma dos compartimentos',
        f.rooms.length ? f.rooms.reduce((n, r) => n + r.area, 0) : null,
        'm²',
        'Soma interior modelada',
      )
      add(
        f.floor + ' · área bruta geométrica',
        f.gross,
        'm²',
        f.elevation < 0 ? 'Abaixo da cota zero, rever' : method,
      )
    }
    add(
      'Implantação geométrica',
      shape?.footprintM2,
      'm²',
      'União das projeções a partir da cota zero',
    )
    add('Área bruta geométrica', gross, 'm²', method + ' a partir da cota zero')
    add('Pisos à cota zero e superiores', floorRows.length - below, 'un', 'Níveis do modelo')
    add('Pisos abaixo da cota zero', below, 'un', 'Níveis do modelo')
    add(
      'Cota superior relativa',
      shape
        ? Math.max(...shape.floors.map((f) => f.elevation + f.height + (f.roofThickness ?? 0)))
        : null,
      'm',
      'Modelo, confirmar soleira e regra municipal',
    )
    for (const k of [
      'heightM',
      'facadeM',
      'volumeM3',
      'dwellings',
      'affordable',
      'parking',
    ] as const) {
      add(
        figures[k].replace(/ \(.+\)$/, ''),
        inputs[k],
        k === 'volumeM3' ? 'm³' : k.endsWith('M') ? 'm' : 'un',
        'Declaração do projetista',
      )
    }
    add('Índice de ocupação', plan?.checks.coveragePct.actual, '%', 'Projeção / terreno')
    add('Índice de utilização', plan?.checks.far.actual, 'm²/m²', 'Área bruta geométrica / terreno')
  }
  add(
    'Área impermeabilizada equivalente',
    plan?.sealedM2,
    'm²',
    'Coeficientes declarados em @parcel',
  )
  add(
    'Área permeável equivalente',
    plan && plan.sealedM2 !== null ? plan.areaM2 - plan.sealedM2 : null,
    'm²',
    'Complemento ponderado',
  )
  add(
    'Índice de impermeabilização',
    plan?.checks.sealedPct.actual,
    '%',
    'Superfície ponderada / terreno',
  )
  for (const k of Object.keys(figures) as (keyof typeof figures)[]) {
    if (
      k.endsWith('M2') &&
      (!isTerrain ||
        ['sealedM2', 'permeableM2', 'roadsM2', 'collectiveM2', 'equipmentM2'].includes(k))
    )
      add(figures[k].replace(' (m²)', ''), inputs[k], 'm²', 'Declaração do projetista')
  }
  if (
    plan &&
    inputs.sealedM2 !== undefined &&
    inputs.permeableM2 !== undefined &&
    Math.abs(inputs.sealedM2 + inputs.permeableM2 - plan.areaM2) > 0.01
  )
    issues.push('A soma das áreas físicas permeável e impermeabilizada diverge da parcela.')
  const localStudy = plan?.municipal
  const local = localStudy?.evidence
  if (
    local &&
    local.pack === 'PT.OVR.2024' &&
    local.facadeHeightM !== undefined &&
    inputs.facadeM !== undefined &&
    local.facadeHeightM !== inputs.facadeM
  )
    issues.push('Altura da fachada divergente entre a ficha e o PDM. Reconciliar as medições.')
  const findings = (localStudy?.findings ?? []).map((f) => {
    const unit = f.unit ? ' ' + f.unit : ''
    const limit =
      f.limit === null
        ? 'rever âmbito'
        : (f.comparison === 'max' ? 'máx. ' : 'mín. ') + numberPT(f.limit, 3) + unit
    const basis = ['Art. ' + f.article, limit, pdmLabels[f.status], f.note]
      .filter(Boolean)
      .join(' · ')
    areaRows.push({
      label: 'PDM · ' + f.label,
      value: f.actual,
      unit: f.unit,
      basis: [localStudy?.zone?.name, basis].filter(Boolean).join(' · '),
      rule: f,
    })
    if (f.status === 'missing' || f.status === 'review')
      issues.push('PDM · ' + f.label + ' · ' + pdmLabels[f.status] + '. ' + f.note)
    const actual = f.actual === null ? 'por apurar' : numberPT(f.actual, 3) + unit
    if (f.status === 'outside')
      issues.push(
        f.label +
          ' · ' +
          actual +
          ' fora do limite de referência (' +
          limit +
          ', art. ' +
          f.article +
          ').',
      )
    return [f.label, actual, basis].join(' · ')
  })
  const terrain = terrainReview(model)
  if (terrain) {
    add('Escavação geral', terrain.cutM3, 'm³', 'Área comum do levantamento e proposta')
    add('Aterro geral', terrain.fillM3, 'm³', 'Área comum do levantamento e proposta')
    if (terrain.excavation) {
      add(
        'Escavação de fundações e valas',
        terrain.excavation.excavationM3,
        'm³',
        'Líquida de sobreposições',
      )
      add('Reaterro', terrain.excavation.backfillM3, 'm³', 'Após dedução do volume ocupado')
      if (terrain.excavation.outside)
        issues.push('Escavações fora do levantamento. Medições parciais.')
    }
  } else if (isTerrain)
    issues.push('Falta o modelo de terreno para calcular os movimentos de terras.')
  const estimate = billOfQuantities(model).filter((r) => !isTerrain || r.item.startsWith('site_'))
  const missing = estimate.filter((r) => r.costEUR === null).length
  const subtotal = money(estimate.reduce((sum, r) => sum + (r.costEUR ?? 0), 0))
  if (!estimate.length || missing)
    issues.push(
      !estimate.length ? 'Sem artigos medidos.' : 'Artigos sem preço no mapa · ' + missing + '.',
    )
  const benchmark =
    inputs.unitEUR !== undefined &&
    inputs.unitEUR > 0 &&
    !isTerrain &&
    gross !== null &&
    !below &&
    inputs.costSource?.trim()
      ? money(gross * inputs.unitEUR + (inputs.otherEUR ?? 0))
      : null
  if (inputs.unitEUR !== undefined && benchmark === null)
    issues.push('Estimativa por área suspensa. Verificar base de preço, fonte, pisos e operação.')
  if (inputs.otherEUR !== undefined && benchmark === null)
    issues.push('Adicionais por conciliar, excluídos do subtotal.')
  const memo: { title: string; text: string }[] = []
  function section(title: string, text: string) {
    memo.push({ title, text })
  }
  let pending = 0
  function note(k: keyof typeof fields) {
    if (inputs[k]?.trim()) return inputs[k]!.trim()
    pending++
    return '[' + fields[k] + ' por confirmar]'
  }
  const operation = procedures[inputs.procedure]
  section(
    'Identificação e objeto',
    operation +
      ' em ' +
      municipal +
      '. ' +
      note('location') +
      '. Requerente · ' +
      note('applicant') +
      '. ' +
      note('property'),
  )
  section('Pretensão e programa', note('purpose'))
  if (terrain)
    section(
      'Implantação e terreno',
      'A comparação entre o levantamento e a proposta mede ' +
        numberPT(terrain.cutM3, 3) +
        ' m³ de escavação e ' +
        numberPT(terrain.fillM3, 3) +
        ' m³ de aterro na área comum. As escavações temporárias são medidas em separado.',
    )
  if (!isTerrain) {
    section(
      'Organização do edifício',
      floorRows
        .map(
          (f) =>
            f.floor +
            ' à cota ' +
            numberPT(f.elevation) +
            ' m · ' +
            (f.rooms.map((r) => r.name + ' (' + numberPT(r.area) + ' m²)').join(', ') ||
              'sem compartimentos declarados') +
            '.',
        )
        .join('\n'),
    )
  }
  if (!simple) {
    section(
      'Enquadramento territorial',
      municipal + ' · ' + city.note + '\n' + note('zoning') + '\n' + note('localRules'),
    )
    section('Inserção urbana e paisagística', note('surroundings') + '\n' + note('design'))
    section(
      'Servidões, restrições e fundamentação',
      note('constraints') + '\n' + note('justification'),
    )
    section('Redes, acessos e distribuição dos usos', note('networks') + '\n' + note('allocation'))
    if (plan?.municipal) {
      const study = plan.municipal
      section(
        'PDM — ' +
          study.pack.municipality +
          ' · ' +
          (study.evidence.mode === 'simulation' ? 'simulação' : 'revisão de evidência'),
        [
          study.pack.instrument + ' · ' + study.pack.id,
          study.zone?.name,
          study.evidence.mapReference,
          ...findings,
        ]
          .filter(Boolean)
          .join('\n'),
      )
    }
  }
  if (!simple && shape && !isTerrain) {
    section(
      'Síntese quantitativa',
      'A projeção dos pisos a partir da cota zero ocupa ' +
        numberPT(shape.footprintM2) +
        ' m². A área bruta geométrica destes pisos é de ' +
        numberPT(shape.grossM2) +
        ' m².' +
        (plan ? ' A parcela declarada tem ' + numberPT(plan.areaM2) + ' m².' : '') +
        ' Conferir no quadro anexo os critérios de medição municipais e as áreas por uso.',
    )
  }
  if (pending) issues.push('Campos por confirmar na memória · ' + pending + '.')
  if (simple)
    issues.push('No PIP de tipo 1, usar a memória sucinta. Quadro e custos para estudo interno.')
  if (regime === 'original' && !simple)
    issues.push(
      'Rever a estimativa pelas quantidades e tipologias dos trabalhos e as regras da redação inicial.',
    )
  const instructions = documents(
    inputs.procedure,
    regime,
    municipal,
    [city.note, inputs.localRules?.trim()].filter(Boolean).join(' '),
  )
  // A non-Portuguese project context cannot establish Portuguese requirements.
  const list =
    pt && pt.country !== 'PT'
      ? instructions.filter((r) => r.requirement === 'Interno')
      : instructions
  return {
    building: model.building,
    revision: originalRevision,
    draftRevision,
    reviewed,
    settings: inputs,
    operation,
    municipal,
    municipalStudy: localStudy ?? null,
    regime,
    advice: advice[regime],
    issues,
    memo,
    areaRows,
    list,
    cost: { estimate, missing, subtotal, benchmark, gross },
    sources: [...city.sources, ...national],
    professionalReviewRequired: true as const,
  }
}
export type Dossier = Awaited<ReturnType<typeof prepareLicensing>>
