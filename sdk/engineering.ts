import { alignment, type Alignment, type ReferenceSnapshot } from './reference.js'
import { revision } from './review.js'
import {
  alignMesh,
  meshes,
  targets,
  boundsDelta,
  intersects,
  overlap,
  type MeshGroup,
  type V3,
} from './engineering-mesh.js'
import type { Result } from './model.js'

export interface AnalysisLink {
  globalId: string
  member: string
  models: string[]
}
export interface EngineeringReference extends ReferenceSnapshot {
  groups: MeshGroup[]
  productNames?: Record<string, string>
  analysis: AnalysisLink[]
  skipped: number
  fallback: number
  unlinkedMembers: number
}
export const structuralTypes = [
  'Column',
  'Beam',
  'Slab',
  'Wall',
  'Footing',
  'Pile',
  'Member',
  'Plate',
] as const
const structural = (kind: string) => structuralTypes.some((k) => k === kind)
const header = [
  'ifcSHA256',
  'globalId',
  'ifcType',
  'model',
  'revision',
  'analysisId',
  'arqId',
  'combination',
  'N_kN',
  'My_kNm',
  'Mz_kNm',
  'uz_mm',
]
function inventory(ref: EngineeringReference) {
  const products = ref.products.filter((p) => structural(p.kind))
  if (!products.length) throw Error('Sem elementos estruturais reconhecidos no IFC.')
  if (
    !/^[a-f0-9]{64}$/.test(ref.digest) ||
    products.some((p) => !/^[0-3][a-zA-Z0-9_$]{21}$/.test(p.id)) ||
    new Set(products.map((p) => p.id)).size !== products.length
  )
    throw Error('Identificação IFC inválida ou repetida.')
  return products
}
export function analysisTemplate(ref: EngineeringReference) {
  return (
    [
      header,
      ...inventory(ref).map((p) => [
        ref.digest,
        p.id,
        p.kind,
        ...Array<string>(header.length - 3).fill(''),
      ]),
    ]
      .map((r) => r.join(';'))
      .join('\r\n') + '\r\n'
  )
}
function fields(s: string) {
  const values: string[] = []
  let value = '',
    quoted = false,
    closed = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!
    if (quoted && c === '"' && s[i + 1] === '"') {
      value += '"'
      i++
      continue
    }
    if (quoted && c === '"') {
      closed = true
      quoted = false
      continue
    }
    if (!quoted && c === ';') {
      values.push(value.trim())
      value = ''
      closed = false
      continue
    }
    if (c === '"' && !value && !closed) {
      quoted = true
      continue
    }
    if (closed || (!quoted && c === '"')) throw Error('CSV com aspas inválidas.')
    value += c
  }
  if (quoted) throw Error('Fechar as aspas na mesma linha do CSV.')
  return [...values, value.trim()]
}
function analysisRows(ref: EngineeringReference, csv: string) {
  const products = new Map(inventory(ref).map((p) => [p.id, p.kind]))
  const rows: AnalysisRow[] = []
  if (!csv) return rows
  if (new TextEncoder().encode(csv).length > 4 * 1024 * 1024)
    throw Error('CSV demasiado grande. Máximo 4 MiB.')
  const [first, ...lines] = csv.replace(/^\uFEFF/, '').split(/\r\n?|\n/)
  if (fields(first!).join(';') !== header.join(';')) throw Error('Usar o cabeçalho do modelo CSV.')
  const seen = new Set<string>(),
    bindings = new Map<string, string>()
  let selected = ''
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue
    const err = (s: string) => new Error('CSV · linha ' + (i + 2) + ' · ' + s)
    if (line.length > 2048 || i >= 50000) throw err('Limite de leitura excedido.')
    const cells = fields(line)
    if (
      cells.length !== header.length ||
      cells.some((c) => c.length > 160 || /[\u0000-\u001f]/.test(c))
    )
      throw err('Rever campos.')
    const [sha, globalId, kind, model, version, analysisId, arqId, combination, ...data] =
      cells as [string, string, string, string, string, string, string, string, ...string[]]
    if (sha !== ref.digest) throw err('Revisão IFC diferente. Atualizar a tabela.')
    if (products.get(globalId) !== kind) throw err('GlobalId ou tipo IFC desconhecido.')
    if (cells.slice(3).every((c) => !c)) continue
    if (!model || !version || !analysisId)
      throw err('Indicar modelo, revisão e elemento de cálculo.')
    const key = JSON.stringify([model, version])
    if (selected && key !== selected) throw err('Mistura de modelos ou revisões de cálculo.')
    selected = key
    const pair = JSON.stringify([globalId, analysisId, combination])
    if (seen.has(pair)) throw err('Associação e combinação repetidas.')
    seen.add(pair)
    if (arqId) {
      if (bindings.has(globalId) && bindings.get(globalId) !== arqId)
        throw err('Identificadores Arqon contraditórios.')
      bindings.set(globalId, arqId)
    }
    const result = data.map((s) => {
      if (!s) return null
      if (
        !combination ||
        !/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(s) ||
        !Number.isFinite(Number(s.replace(',', '.')))
      )
        throw err('Indicar combinação e valores numéricos.')
      return Number(s.replace(',', '.'))
    })
    rows.push({
      globalId,
      model,
      revision: version,
      analysisId,
      arqId,
      combination,
      N_kN: result[0]!,
      My_kNm: result[1]!,
      Mz_kNm: result[2]!,
      uz_mm: result[3]!,
    })
  }
  if (!rows.length)
    throw Error('Tabela sem ligações. Preencher o modelo CSV ou retirar o ficheiro.')
  return rows
}
interface AnalysisRow {
  globalId: string
  model: string
  revision: string
  analysisId: string
  arqId: string
  combination: string
  N_kN: number | null
  My_kNm: number | null
  Mz_kNm: number | null
  uz_mm: number | null
}
export interface EngineeringOptions {
  alignment?: Alignment
  csv?: string
}
interface Finding {
  globalId: string
  target: string
  kind: string
  method: 'surface' | 'contained' | 'uncertain' | 'bounds' | 'unmatched'
  centerMm: V3
  boundsOverlapMm?: V3
  deltaMm?: number
}
function byProduct<T extends { globalId: string }>(items: T[]) {
  const map = new Map<string, T[]>()
  for (const row of items) {
    if (!map.has(row.globalId)) map.set(row.globalId, [])
    map.get(row.globalId)!.push(row)
  }
  return map
}
export async function coordinateStructure(
  source: string,
  compile: (s: string) => Result,
  ref: EngineeringReference,
  options: EngineeringOptions = {},
) {
  const r = compile(source)
  if (!r.success) throw Error(r.diagnostics[0]?.message ?? 'Projeto inválido.')
  const a = alignment(options.alignment),
    csv = options.csv ?? ''
  const { checks, mapped, skipped } = targets(r.model)
  const rows = analysisRows(ref, csv),
    external = byProduct(rows),
    embedded = byProduct(ref.analysis)
  const records = new Map(inventory(ref).map((p) => [p.id, p]))
  const findings: Finding[] = [],
    products = []
  const seen = new Set<string>()
  let tested = 0,
    triangles = 0,
    unlinked = 0
  for (const g of ref.groups) {
    if (!structural(g.kind)) continue
    const level = ref.levels[g.level]
    if (!level) throw Error('Piso IFC desconhecido.')
    const world = alignMesh(g, level.elevationMm, a, g.level, 0)
    for (const mesh of meshes(world)) {
      const globalId = mesh.id,
        record = records.get(globalId)
      if (!record || record.kind !== g.kind || record.storey !== level.id || seen.has(globalId))
        throw Error('Geometria IFC sem identificação inequívoca.')
      seen.add(globalId)
      const analysis = embedded.get(globalId) ?? [],
        table = external.get(globalId) ?? []
      if (!analysis.length && !table.length) unlinked++
      products.push({
        globalId,
        kind: g.kind,
        name: ref.productNames?.[globalId] ?? '',
        storey: level.name,
        storeyId: level.id,
        minMm: mesh.min,
        maxMm: mesh.max,
        analysis,
        table,
      })
      const id = table.find((v) => v.arqId)?.arqId
      if (id) {
        const local = mapped.get(id)
        const kind = ({ Column: 'column', Beam: 'beam', Slab: 'deck' } as Record<string, string>)[
          g.kind
        ]
        if (!kind || (local && local.kind !== kind) || !/^[a-zA-Z]\w*\.[a-zA-Z]\w*$/.test(id))
          throw Error('Rever associação ao elemento Arqon · ' + id)
        if (!local) {
          findings.push({
            globalId,
            target: id,
            kind,
            method: 'unmatched',
            centerMm: mesh.min.map((n, k) => (n + mesh.max[k]!) / 2) as V3,
          })
        } else {
          const deltaMm = boundsDelta(mesh, local)
          if (deltaMm > 0)
            findings.push({
              globalId,
              target: id,
              kind: local.kind,
              method: 'bounds',
              centerMm: local.center,
              deltaMm,
            })
        }
      }
      for (const check of checks) {
        if (++tested > 5000000) throw Error('Demasiados pares. Exportar uma seleção IFC menor.')
        const shared = overlap(mesh, check)
        if (!shared) continue
        triangles += (mesh.end - mesh.start) / 3
        if (triangles > 4000000 || findings.length >= 10000)
          throw Error('Análise demasiado extensa. Reduzir a seleção IFC.')
        const method = intersects(mesh, check)
        if (method)
          findings.push({ globalId, target: check.id, kind: check.kind, method, ...shared })
      }
    }
  }
  if (seen.size !== records.size) throw Error('Falta geometria de referência. Conferir IFC.')
  return {
    building: r.model.building,
    architectureRevision: await revision(source),
    ifcSHA256: ref.digest,
    schema: ref.schema,
    alignmentMm: a,
    analysisRevision: rows[0]?.revision ?? null,
    analysisModel: rows[0]?.model ?? null,
    tableRevision: csv ? await revision(csv) : null,
    products,
    findings,
    coverage: {
      targets: checks.length,
      tested,
      unlinked,
      skippedForms: skipped,
      otherProducts: ref.products.length - seen.size,
      skippedIFC: ref.skipped,
      inferredStoreys: ref.fallback,
      unlinkedMembers: ref.unlinkedMembers,
    },
    scope:
      'Verificação geométrica dos vãos e das instalações face à estrutura IFC. A comparação de pilares, vigas e plataformas usa os limites exteriores. Confirmar coordenadas, omissões, paredes resistentes e ligações. Sem cálculo de estabilidade.',
    professionalReviewRequired: true as const,
  }
}
export type EngineeringReport = Awaited<ReturnType<typeof coordinateStructure>>
export function engineeringRequest(report: EngineeringReport) {
  const c = report.coverage
  const lines = [
    'MINUTA · REVISÃO DE ESTRUTURAS · ' + report.building,
    'Destinatário · Projetista de estabilidade',
    'Arquitetura · ' + report.architectureRevision,
    report.schema + ' · SHA-256 · ' + report.ifcSHA256,
    'Alinhamento · rotação de ' +
      report.alignmentMm.rotation +
      '° · translação XYZ em mm (' +
      [report.alignmentMm.x, report.alignmentMm.y, report.alignmentMm.z].join(', ') +
      ')',
    report.tableRevision
      ? 'Modelo de cálculo · ' +
        report.analysisModel +
        ' · revisão ' +
        report.analysisRevision +
        '\nTabela · ' +
        report.tableRevision
      : 'Sem tabela externa de cálculo.',
    '',
    'Solicitamos a conferência das correspondências e dos pontos abaixo face à revisão de arquitetura indicada.',
    report.scope,
    '',
    'Produtos IFC analisados · ' +
      report.products.length +
      '    Vãos e instalações · ' +
      c.targets +
      '    Ocorrências · ' +
      report.findings.length,
    'Sem ligação analítica · ' +
      c.unlinked +
      '    Membros analíticos sem produto · ' +
      c.unlinkedMembers +
      '    Atribuições de piso inferidas · ' +
      c.inferredStoreys,
    'Fora do filtro · ' +
      c.otherProducts +
      '    Sem geometria · ' +
      c.skippedIFC +
      '    Formas omitidas com aberturas · ' +
      (c.skippedForms.join(', ') || 'nenhuma'),
  ]
  if (!c.targets)
    lines.push('Não há vãos ou instalações elegíveis para a pesquisa de interferências.')
  const issues = byProduct(report.findings)
  for (const p of report.products) {
    const hits = issues.get(p.globalId)
    if (!hits && (p.table.length || p.analysis.length)) continue
    lines.push('', ['Ifc' + p.kind, p.name, p.globalId, p.storey].filter(Boolean).join(' · '))
    for (const a of p.analysis)
      lines.push(
        'Membro analítico IFC · ' +
          a.member +
          ' · modelo ' +
          (a.models.join(', ') || 'por identificar'),
      )
    for (const row of p.table) {
      const values = (['N_kN', 'My_kNm', 'Mz_kNm', 'uz_mm'] as const)
        .filter((k) => row[k] !== null)
        .map((k) => k + ' = ' + row[k])
      lines.push(
        ['Cálculo · ' + row.analysisId, row.arqId, row.combination, ...values]
          .filter(Boolean)
          .join(' · '),
      )
    }
    if (!p.analysis.length && !p.table.length)
      lines.push(
        'Indicar o elemento correspondente no modelo de cálculo ou justificar a sua exclusão.',
      )
    for (const h of hits ?? []) {
      if (h.method === 'unmatched') {
        lines.push(
          'Sem correspondência atual na arquitetura · ' + h.target,
          'Confirmar se o elemento mudou de nome, foi omitido ou deixou de estar previsto. Rever a continuidade dos apoios.',
        )
        continue
      }
      const label =
        h.method === 'bounds'
          ? 'Diferença máxima entre limites de caixas de ' + h.deltaMm + ' mm'
          : h.method === 'uncertain'
            ? 'Malha a confirmar'
            : 'Possível interferência'
      lines.push(
        label +
          ' · ' +
          h.target +
          ' · centro de referência XYZ em mm (' +
          h.centerMm.join(', ') +
          ')',
      )
      if (h.boundsOverlapMm)
        lines.push('Sobreposição das caixas XYZ em mm · ' + h.boundsOverlapMm.join(' × '))
      lines.push(
        h.method === 'bounds'
          ? 'Qual a posição e secção a adotar nos desenhos coordenados?'
          : ['door', 'window'].includes(h.kind)
            ? 'É necessário rever a posição ou a dimensão do vão? Indicar a solução compatível com os apoios.'
            : 'Confirmar o traçado e as reservas admissíveis. Indicar alternativa se necessário.',
      )
    }
  }
  lines.push(
    '',
    'Indicar por GlobalId a decisão, condicionantes, desenhos atualizados e revisão de cálculo que a fundamenta.',
    'Minuta para conferência da equipa. Não autoriza intervenção em obra.',
  )
  return lines.join('\n') + '\n'
}
