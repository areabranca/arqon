import { measureBrief, validateRequirements, type Briefing } from './briefing.js'
import { quality } from './quality.js'
import { planning, projectAreas, readParcel } from './planning.js'
import { readMunicipal } from './municipal.js'
import { billOfQuantities } from './bill.js'
import { revision } from './review.js'
import { structuralImpact, type ImpactReference } from './support-impact.js'
import { coordinateStructure } from './engineering.js'
import { designLand } from './design-land.js'
import type { Model, Result } from './model.js'

type Compiler = (s: string) => Result
export type DesignProgram = {
  brief: string
  count: number
  requirements: Briefing['requirements']
  quality?: Briefing['quality']
  budgetEUR: number | null
  unitEUR: number | null
  fixedEUR: number
  costBasis: string
}
export type DesignReply = {
  requestId: string
  options: { label: string; intent: string; edits: { before: string; after: string }[] }[]
}
const size = (s: string) => new TextEncoder().encode(s).length
const validText = (s: string, n: number) => typeof s === 'string' && !!s.trim() && s.length <= n
const money = (n: number) => Math.round(n * 100) / 100
function project(s: string, compile: Compiler) {
  if (typeof s !== 'string' || size(s) > 262144 || /^\s*import\b/m.test(s))
    throw Error('Use um .arq completo até 256 KiB.')
  const r = compile(s)
  if (!r.success)
    throw Error(
      r.diagnostics
        .slice(0, 4)
        .map((d) => 'Linha ' + d.line + ' · ' + d.message)
        .join('\n'),
    )
  return r.model
}
function constraints(source: string, m: Model) {
  return JSON.stringify(
    {
      evidence: source.split(/\r?\n/).filter((l) => /^\s*\/\/\s*@/.test(l)),
      site: m.physicalMm?.siteBoundary ?? [],
      materials: m.materials,
      assemblies: m.assemblies,
      terrain: m.routingMm?.terrain,
      terrainElevation: m.floors.find((f) => f.name === m.routingMm?.terrain?.floor)?.elevation,
      building: m.building,
    },
    (k, v) => (k === 'line' ? undefined : v),
  )
}
function inspect(s: string, m: Model, p: DesignProgram) {
  const brief = measureBrief(m, p.requirements)
  const bill = billOfQuantities(m)
  const priced = bill.filter((row) => row.costEUR !== null)
  const pdm = readMunicipal(s),
    parcel = readParcel(s)
  // Withhold unsupported planning and terrain results instead of awarding a pass.
  let site = null,
    land = null,
    grossM2 = null
  const notes: string[] = []
  try {
    grossM2 = projectAreas(m).grossM2
    if (parcel) {
      const a = planning(s, m)
      site = {
        areaM2: a.areaM2,
        footprintM2: a.footprintM2,
        edges: a.edges,
        checks: a.checks,
        warnings: a.warnings,
        municipal: a.municipal
          ? {
              pack: a.municipal.pack.id,
              zone: a.municipal.zone?.name ?? null,
              findings: a.municipal.findings,
            }
          : null,
      }
    }
  } catch (e) {
    notes.push('Medição urbanística · ' + String(e))
  }
  try {
    land = designLand(m)
  } catch (e) {
    notes.push('Terreno · ' + String(e))
  }
  const estimateEUR =
    grossM2 !== null && p.unitEUR !== null ? money(grossM2 * p.unitEUR + p.fixedEUR) : null
  const balanceEUR =
    estimateEUR !== null && p.budgetEUR !== null ? money(p.budgetEUR - estimateEUR) : null
  const budget = {
    limitEUR: p.budgetEUR,
    estimateEUR,
    balanceEUR,
    pricedEUR: priced.length ? money(priced.reduce((sum, row) => sum + row.costEUR!, 0)) : null,
    unpriced: bill.length - priced.length,
    items: bill.length,
  }
  return { brief, quality: quality(m, p.quality), site, pdm, land, grossM2, budget, notes }
}
export async function designRequest(
  source: string,
  program: DesignProgram,
  compile: Compiler,
  ifc?: ImpactReference,
) {
  if (
    !program ||
    Object.keys(program).some(
      (k) =>
        ![
          'brief',
          'count',
          'requirements',
          'quality',
          'budgetEUR',
          'unitEUR',
          'fixedEUR',
          'costBasis',
        ].includes(k),
    ) ||
    !validText(program.brief, 4000) ||
    !Number.isInteger(program.count) ||
    program.count < 2 ||
    program.count > 4
  )
    throw Error('Descreva o objetivo e peça entre 2 e 4 alternativas.')
  if (
    [program.budgetEUR, program.unitEUR].some(
      (x) => x !== null && (!Number.isFinite(x) || x <= 0 || x > 1e10),
    ) ||
    !Number.isFinite(program.fixedEUR) ||
    program.fixedEUR < 0 ||
    program.fixedEUR > 1e10 ||
    typeof program.costBasis !== 'string' ||
    program.costBasis.length > 500 ||
    (program.unitEUR !== null && !program.costBasis.trim())
  )
    throw Error('Reveja o orçamento, a referência por m² e a respetiva fonte.')
  validateRequirements(program.requirements)
  const model = project(source, compile)
  const base = inspect(source, model, program)
  const baseRevision = await revision(source)
  const ref = ifc ? await coordinateStructure(source, compile, ifc.reference, ifc.options) : null
  const structure = ref
    ? {
        digest: ref.ifcSHA256,
        alignment: ref.alignmentMm,
        tableRevision: ref.tableRevision,
        boxes: ref.products
          .slice(0, 150)
          .map(({ kind, globalId, minMm, maxMm }) => ({ kind, globalId, minMm, maxMm })),
        omitted: Math.max(0, ref.products.length - 150),
      }
    : null
  const data = {
    format: 'arqon.design.v1' as const,
    source,
    baseRevision,
    program,
    base,
    structure,
  }
  const raw = JSON.stringify(data)
  if (size(raw) > 900000) throw Error('Reduza o âmbito do estudo de arquitetura.')
  return { ...data, requestId: await revision(raw) }
}
export type DesignRequest = Awaited<ReturnType<typeof designRequest>>
export { designPrompt } from './design-prompt.js'
function apply(source: string, edits: DesignReply['options'][number]['edits']) {
  if (!Array.isArray(edits) || !edits.length || edits.length > 64)
    throw Error('Use entre 1 e 64 substituições por opção.')
  const spans = edits
    .map(({ before, after }) => {
      if (typeof before !== 'string' || !before.trim() || typeof after !== 'string')
        throw Error('Substituição inválida.')
      const start = source.indexOf(before)
      if (start < 0 || source.indexOf(before, start + 1) >= 0)
        throw Error('Excerto ausente ou ambíguo · ' + before.slice(0, 120))
      return { start, end: start + before.length, after }
    })
    .sort((a, b) => a.start - b.start)
  let at = 0,
    output = ''
  for (const s of spans) {
    if (s.start < at) throw Error('Substituições sobrepostas.')
    output += source.slice(at, s.start) + s.after
    at = s.end
  }
  return output + source.slice(at)
}
export async function compareDesign(
  source: string,
  program: DesignProgram,
  reply: DesignReply,
  compile: Compiler,
  ifc?: ImpactReference,
) {
  const req = await designRequest(source, program, compile, ifc)
  return evaluateDesign(req, reply, compile, ifc)
}

export function designCandidate(
  source: string,
  initial: Model,
  baseline: string,
  o: DesignReply['options'][number],
  id: string,
  compile: Compiler,
) {
  if (!o || !validText(o.label, 72) || !validText(o.intent, 700)) throw Error('Descrição inválida.')
  const candidate = apply(source, o.edits)
  const model = project(candidate, compile)
  if (constraints(candidate, model) !== constraints(baseline, initial))
    throw Error('Foram alterados dados fixos do projeto.')
  return { id, label: o.label, intent: o.intent, source: candidate, model }
}

export async function evaluateDesign(
  req: DesignRequest,
  reply: DesignReply,
  compile: Compiler,
  ifc?: ImpactReference,
) {
  const { source, program } = req
  if (!reply || reply.requestId !== req.requestId)
    throw Error(
      'Pedido desatualizado. Confirme a revisão, o briefing, os custos e a referência IFC.',
    )
  if (
    !Array.isArray(reply.options) ||
    reply.options.length !== program.count ||
    size(JSON.stringify(reply)) > 1048576
  )
    throw Error('Reveja o número ou tamanho das alternativas.')
  const initial = project(source, compile)
  const entries = [
    { id: 'base', label: 'Base', intent: 'Revisão de referência', source, model: initial },
  ]
  const seen = new Set([JSON.stringify(initial.floors)])
  for (const [i, o] of reply.options.entries()) {
    try {
      const entry = designCandidate(
        source,
        initial,
        source,
        o,
        String.fromCharCode(65 + i),
        compile,
      )
      if (entries.some((e) => e.label === o.label)) throw Error('Identificação repetida.')
      const shape = JSON.stringify(entry.model.floors)
      if (seen.has(shape)) throw Error('Geometria repetida.')
      seen.add(shape)
      entries.push(entry)
    } catch (e) {
      throw Error('Alternativa ' + (i + 1) + ' · ' + String(e))
    }
  }
  const support = await structuralImpact(source, entries, compile, ifc ? { ifc } : {})
  const options = entries.map((entry, i) =>
    measureDesign(entry, program, support.options[i]!, i === 0 ? req.base : undefined),
  )
  return {
    entries,
    report: {
      format: 'arqon.design-report.v1' as const,
      requestId: req.requestId,
      baseRevision: req.baseRevision,
      building: initial.building,
      program,
      ifc: support.reference,
      options,
      professionalReviewRequired: true as const,
    },
  }
}
export function measureDesign(
  {
    id,
    label,
    intent,
    model,
    source,
  }: { id: string; label: string; intent: string; model: Model; source: string },
  program: DesignProgram,
  impact: Awaited<ReturnType<typeof structuralImpact>>['options'][number],
  data = inspect(source, model, program),
) {
  const { brief, site, land, budget } = data
  const conflicts = brief.checks
    .filter((r) => r.status === 'fail' && r.priority === 'required')
    .map((r) => 'Programa · ' + r.label)
  const pending = [
    ...data.notes,
    ...brief.checks.filter((r) => r.status === 'unknown').map((r) => 'Confirmar · ' + r.label),
  ]
  if (!site) pending.push('Parcela e parâmetros por verificar')
  if (site) {
    for (const e of site.edges) if (!e.within) conflicts.push('Afastamento · lado ' + e.edge)
    for (const [name, c] of Object.entries(site.checks)) {
      if (c.within === false) conflicts.push('Parcela · ' + name)
      if (c.within === null) pending.push('Parcela · ' + name)
    }
    pending.push(...site.warnings)
  }
  if (!site?.municipal) pending.push('PDM por verificar')
  else {
    for (const f of site.municipal.findings) {
      if (f.status === 'outside') conflicts.push('PDM · ' + f.label)
      else if (f.status !== 'within') pending.push('PDM · ' + f.label)
    }
    if (id !== 'base') pending.push('Revalidar as declarações do PDM para esta geometria')
  }
  if (!land?.complete) pending.push(land ? 'Levantamento parcial' : 'Terreno sem medição')
  if (budget.balanceEUR === null) pending.push('Sem referência de orçamento')
  else if (budget.balanceEUR < 0) conflicts.push('Acima do orçamento indicativo')
  if (impact.status === 'changed') conflicts.push('Alteração dos apoios')
  if (impact.summary.remainingInterferences) conflicts.push('Interferências com a estrutura')
  const coverage = impact.coverage
  if (
    !coverage.baseMembers ||
    !coverage.baseContacts ||
    coverage.beforeGaps.length ||
    coverage.afterGaps.length ||
    coverage.beforeOmitted.length ||
    coverage.afterOmitted.length
  )
    pending.push('Cobertura estrutural incompleta')
  return {
    id,
    label,
    intent,
    revision: impact.candidateRevision,
    ...data,
    conflicts,
    pending,
    structure: {
      status: impact.status,
      summary: impact.summary,
      affected: impact.affected,
      interferences: impact.interferences,
      contacts: impact.contacts,
      coverage: impact.coverage,
    },
  }
}

export type DesignComparison = Awaited<ReturnType<typeof compareDesign>>
