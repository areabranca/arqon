import {
  designRequest,
  evaluateDesign,
  designCandidate,
  measureDesign,
  type DesignProgram,
  type DesignComparison,
  type DesignReply,
  type DesignRequest,
} from './design.js'
import { structuralImpact, type ImpactReference } from './support-impact.js'
import { revision } from './review.js'
import type { Result } from './model.js'

type Option = DesignComparison['report']['options'][number]
type Support = Awaited<ReturnType<typeof structuralImpact>>['options'][number]
export type RefinementGoal = { parentId: string; instruction: string }
export type RefinementStep = RefinementGoal & { reply: DesignReply }
export type DesignStudy = {
  format: 'arqon.design-study.v1'
  program: DesignProgram
  reply: DesignReply
  refinements?: RefinementStep[]
  selectedId?: string
}
export const maxRefinements = 12
export type RefinementRequest = RefinementGoal & {
  format: 'arqon.refine.v1'
  source: string
  baseRevision: string
  baseRequestId: string
  parentRevision: string
  parentLabel: string
  id: string
  history: (RefinementGoal & { id: string; revision: string })[]
  program: DesignProgram
  current: Pick<
    Option,
    'brief' | 'grossM2' | 'budget' | 'site' | 'pdm' | 'land' | 'conflicts' | 'pending'
  >
  supports: Pick<Option['structure'], 'status' | 'summary' | 'interferences'>
  structure: DesignRequest['structure']
  requestId: string
}

function delta(before: number | null, after: number | null) {
  return before === null || after === null ? null : Number((after - before).toFixed(6))
}
function changes(a: Option, b: Option, impact: Support) {
  const { status, summary, contacts, affected, interferences, coverage } = impact
  const before = a.site?.municipal?.findings ?? [],
    after = b.site?.municipal?.findings ?? []
  const keys = new Set([...before, ...after].map((f) => f.key))
  const areas = (o: Option) => new Map(o.brief.rooms.map((r) => [r.target, r.area]))
  const left = areas(a),
    right = areas(b)
  return {
    grossM2: delta(a.grossM2, b.grossM2),
    areaM2: delta(a.brief.area, b.brief.area),
    rooms: [...new Set([...left.keys(), ...right.keys()])].flatMap((target) => {
      const before = left.get(target) ?? null,
        after = right.get(target) ?? null
      return before === after ? [] : [{ target, before, after }]
    }),
    estimateEUR: delta(a.budget.estimateEUR, b.budget.estimateEUR),
    balanceEUR: delta(a.budget.balanceEUR, b.budget.balanceEUR),
    cutM3: delta(a.land?.cutM3 ?? null, b.land?.cutM3 ?? null),
    fillM3: delta(a.land?.fillM3 ?? null, b.land?.fillM3 ?? null),
    brief: a.brief.checks.flatMap((check, i) => {
      const next = b.brief.checks[i]!
      if (check.value === next.value && check.status === next.status) return []
      return [
        {
          id: check.id,
          label: check.label,
          metric: check.metric,
          priority: check.priority,
          before: check.value,
          after: next.value,
          from: check.status,
          to: next.status,
        },
      ]
    }),
    pdm: [...keys].flatMap((key) => {
      const x = before.find((f) => f.key === key),
        y = after.find((f) => f.key === key)
      if (x?.status === y?.status && x?.actual === y?.actual) return []
      const f = (y ?? x)!
      return [
        {
          key,
          label: f.label,
          unit: f.unit,
          limit: f.limit,
          before: x?.actual ?? null,
          after: y?.actual ?? null,
          from: x?.status ?? null,
          to: y?.status ?? null,
        },
      ]
    }),
    structure: { status, summary, contacts, affected, interferences, coverage },
    added: b.conflicts.filter((c) => !a.conflicts.includes(c)),
    removed: a.conflicts.filter((c) => !b.conflicts.includes(c)),
    pending: b.pending,
  }
}
export type RefinementResult = RefinementGoal & {
  id: string
  requestId: string
  parentRevision: string
  revision: string
  change: ReturnType<typeof changes>
}
export type DesignReview = DesignComparison & {
  report: { refinements: RefinementResult[] }
  selectedId: string
  prepareRefinement: (goal: RefinementGoal) => Promise<RefinementRequest>
}

const bytes = (s: string) => new TextEncoder().encode(s).length
// Rebuild the graph from the original project and the replies. Never trust a saved model, total or report.
export async function reviewDesign(
  source: string,
  study: DesignStudy,
  compile: (s: string) => Result,
  ifc?: ImpactReference,
): Promise<DesignReview> {
  if (study?.format !== 'arqon.design-study.v1' || bytes(JSON.stringify(study)) > 4194304)
    throw Error('Use um estudo de alternativas até 4 MiB.')
  const { program, reply, refinements = [] } = study
  if (!Array.isArray(refinements) || refinements.length > maxRefinements)
    throw Error('Use até ' + maxRefinements + ' refinamentos por estudo.')
  const base = await designRequest(source, program, compile, ifc)
  const { entries, report } = await evaluateDesign(base, reply, compile, ifc)
  const results: RefinementResult[] = []
  const shapes = new Set(entries.map((e) => JSON.stringify(e.model.floors)))
  async function prepareRefinement(goal: RefinementGoal): Promise<RefinementRequest> {
    const parentId = goal?.parentId,
      instruction = goal?.instruction
    const index = entries.findIndex((e) => e.id === parentId)
    if (index <= 0) throw Error('Selecione uma alternativa existente para refinar.')
    if (typeof instruction !== 'string' || !instruction.trim() || instruction.length > 2000)
      throw Error('Descreva a alteração em até 2 000 caracteres.')
    if (results.length >= maxRefinements)
      throw Error('Este estudo atingiu o limite de refinamentos.')
    const parent = report.options[index]!
    const { brief, grossM2, budget, site, pdm, land, conflicts, pending, structure } = parent
    const history: RefinementRequest['history'] = []
    let previous = results.find((r) => r.id === parentId)
    while (previous) {
      const { id, revision, parentId, instruction } = previous
      history.unshift({ id, revision, parentId, instruction })
      previous = results.find((r) => r.id === parentId)
    }
    const data = {
      format: 'arqon.refine.v1' as const,
      source: entries[index]!.source,
      baseRevision: base.baseRevision,
      baseRequestId: base.requestId,
      parentId,
      parentRevision: parent.revision,
      parentLabel: parent.label,
      id: 'R' + (results.length + 1),
      instruction,
      history,
      program,
      current: { brief, grossM2, budget, site, pdm, land, conflicts, pending },
      supports: {
        status: structure.status,
        summary: structure.summary,
        interferences: structure.interferences.slice(0, 40),
      },
      structure: base.structure,
    }
    const raw = JSON.stringify(data)
    if (bytes(raw) > 900000) throw Error('Reduza o âmbito do estudo de arquitetura.')
    return { ...data, requestId: await revision(raw) }
  }
  for (const step of refinements) {
    const req = await prepareRefinement(step)
    const { parentId, id, instruction, parentRevision, requestId } = req
    if (step.reply?.requestId !== requestId)
      throw Error(id + ' · Pedido desatualizado. Confirme a alternativa, o pedido e a revisão.')
    if (
      !Array.isArray(step.reply.options) ||
      step.reply.options.length !== 1 ||
      bytes(JSON.stringify(step.reply)) > 1048576
    )
      throw Error(id + ' · Cada refinamento requer uma única proposta até 1 MiB.')
    const child = designCandidate(
      req.source,
      entries[0]!.model,
      source,
      step.reply.options[0]!,
      id,
      compile,
    )
    const shape = JSON.stringify(child.model.floors)
    if (shapes.has(shape)) throw Error(id + ' · Geometria repetida. Selecione a versão existente.')
    const parent = report.options.find((o) => o.id === parentId)!
    const assess = async (from: string) =>
      (await structuralImpact(from, [child], compile, ifc ? { ifc } : {})).options[0]!
    // A parent may already have lost a bearing. Keep that finding even when this particular step leaves it untouched.
    const row = measureDesign(child, program, await assess(source))
    const change = changes(parent, row, await assess(req.source))
    shapes.add(shape)
    entries.push(child)
    report.options.push(row)
    results.push({
      id,
      parentId,
      instruction,
      parentRevision,
      requestId,
      revision: row.revision,
      change,
    })
  }
  const selectedId = study.selectedId ?? results.at(-1)?.id ?? entries[1]!.id
  if (!entries.some((e) => e.id === selectedId)) throw Error('Versão selecionada inexistente.')
  return { entries, report: { ...report, refinements: results }, selectedId, prepareRefinement }
}
