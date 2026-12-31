import { compare, review, revision, type ChangeRequest } from './review.js'
import { readStudy } from './studies.js'
import type { Model, Result } from './model.js'

type Compiler = (s: string) => Result
type Preview = Extract<Awaited<ReturnType<typeof review>>, { success: true }>
type Drawing = { id: string; kind: string; dependsOn: string[] }
type Link = { from: string; to: string; relation: string }
export type Decision = { reviewer: string; proposal: string; accept: string[]; reject: string[] }
const round = (v: number) => Number(v.toFixed(6))
const validId = (s: unknown): s is string => typeof s === 'string' && /^[\w.-]{1,80}$/.test(s)
const named = (s: unknown): s is string => typeof s === 'string' && !!s.trim() && s.length <= 120
function ensure(v: unknown, msg: string): asserts v {
  if (!v) throw Error(msg)
}
function annotations(source: string) {
  let project: string | null = null
  const drawings: Drawing[] = []
  for (const [, type, text] of source.matchAll(
    /^[ \t]*\/\/[ \t]*@(deliverable|legup)\b([^\r\n]*)/gm,
  )) {
    const row = JSON.parse(text!)
    if (type === 'legup') {
      ensure(
        !project && validId(row?.project) && Object.keys(row).length === 1,
        'Invalid or repeated @legup',
      )
      project = row.project
    } else {
      ensure(
        validId(row?.id) &&
          !drawings.some((d) => d.id === row.id) &&
          drawings.length < 256 &&
          ['plan', 'section', 'elevation', 'schedule', 'presentation'].includes(row.kind) &&
          Array.isArray(row.dependsOn) &&
          row.dependsOn.length > 0 &&
          row.dependsOn.length <= 128 &&
          row.dependsOn.every(
            (k: unknown) => typeof k === 'string' && k.length < 160 && k.includes('.'),
          ),
        'Invalid or repeated @deliverable',
      )
      drawings.push({ id: row.id, kind: row.kind, dependsOn: row.dependsOn })
    }
  }
  return { project, drawings }
}
const openingChecks = {
  structure: 'Rever a verga e os apoios com o projetista.',
  interiors: 'Verificar as folgas do mobiliário e a circulação.',
  electrical: 'Conferir a localização dos pontos elétricos junto ao vão.',
  shading: 'Rever o sombreamento e a compatibilidade da caixa de estore.',
  thermal: 'Rever os encontros da caixilharia e o isolamento.',
  budget: 'Atualizar a cotação da caixilharia e do vidro.',
  presentation: 'Comparar vistas antes e depois com a mesma câmara.',
}
function keys(model: Model) {
  return new Set(
    model.floors.flatMap((f) =>
      [
        ...f.rooms.map((r) => r.name),
        ...f.walls.flatMap((w) => [w.id, ...w.openings.map((o) => o.id)]),
        ...[f.members, f.sills, f.shutters, f.ceilings, f.slats, f.tiling, f.underfloor].flatMap(
          (list) => list?.map((x) => x.id) ?? [],
        ),
      ].map((id) => f.name + '.' + id),
    ),
  )
}
// Search both original and proposed extents, including points lost on narrowing.
// Distances use the directed wall axis and local storey elevations in metres.
function geometry(m: Model, target: string) {
  const [floor, id] = target.split('.')
  const f = m.floors.find((x) => x.name === floor)
  const w = f?.walls.find((x) => x.openings.some((o) => o.id === id))
  const o = w?.openings.find((x) => x.id === id)
  if (!w || !o || !f) return null
  const length = Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1])
  const ux = (w.to[0] - w.from[0]) / length,
    uy = (w.to[1] - w.from[1]) / length
  const bottom = (w.baseOffset ?? 0) + o.sill
  const near = (f.members ?? [])
    .filter((p) => {
      if (p.kind !== 'point' || !p.systems?.includes('electric')) return false
      const x = p.x - w.from[0],
        y = p.y - w.from[1],
        u = x * ux + y * uy
      return (
        Math.abs(x * uy - y * ux) <= w.thickness / 2 + 0.3 &&
        u >= o.offset - 0.3 &&
        u <= o.offset + o.width + 0.3 &&
        p.elevation <= bottom + o.height + 0.3 &&
        p.elevation + p.height >= bottom - 0.3
      )
    })
    .map((p) => floor + '.' + p.id)
  return {
    host: floor + '.' + w.id,
    rooms: [...new Set(w.sides.map((s) => floor + '.' + s.split('.')[0]))],
    width: o.width,
    height: o.height,
    offset: o.offset,
    sill: o.sill,
    area: round(o.width * o.height),
    wallNet: round(w.netArea),
    near,
    shutters: (f.shutters ?? []).filter((p) => p.host === id).map((p) => floor + '.' + p.id),
    sills: (f.sills ?? []).filter((p) => p.host === id).map((p) => floor + '.' + p.id),
  }
}
type Input = Pick<Preview, 'source' | 'model' | 'changed' | 'quantities'> & {
  request: { revision: string }
}
export async function compareVersions(
  source: string,
  next: string,
  projectId: string,
  compile: Compiler,
) {
  const before = compile(source),
    after = compile(next)
  ensure(
    before.success && after.success && before.model.building === after.model.building,
    'Invalid or different building',
  )
  const diff = compare(before.model, after.model)
  const request = {
    revision: await revision(source),
  }
  return impact(source, { ...diff, model: after.model, source: next, request }, compile, projectId)
}
export async function impact(source: string, r: Input, compile: Compiler, projectId?: string) {
  const original = compile(source)
  ensure(original.success && (await revision(source)) === r.request.revision, 'Stale impact base')
  const register = annotations(source),
    next = annotations(r.source)
  const project = projectId ?? register.project ?? next.project
  ensure(
    [register.project, next.project].every((x) => !x || x === project),
    'Wrong LegUp project',
  )
  const drawings = register.drawings

  const owners = readStudy(source).responsible
  const base = r.request.revision,
    proposal = await revision(r.source)
  const declared = keys(original.model),
    current = keys(r.model)
  const links: Link[] = []
  const affected = new Set(r.changed.map((c) => c.target))
  const openings = r.changed
    .filter((c) => c.kind === 'opening' && c.before && c.after)
    .map((c) => {
      const before = geometry(original.model, c.target),
        after = geometry(r.model, c.target)
      ensure(before && after, 'Cannot pair changed opening')
      for (const g of [before, after]) {
        const add = (to: string, relation: string) => {
          if (!links.some((l) => l.from === c.target && l.to === to && l.relation === relation))
            links.push({ from: c.target, to, relation })
        }
        add(g.host, 'host')
        g.rooms.forEach((k) => add(k, 'room'))
        g.shutters.forEach((k) => add(k, 'shutter'))
        g.sills.forEach((k) => add(k, 'sill'))
        g.near.forEach((k) => add(k, 'nearby-electric'))
      }
      return {
        target: c.target,
        before,
        after,
        openingDeltaM2: round(after.area - before.area),
        hostDeltaM2: before.host === after.host ? round(after.wallNet - before.wallNet) : null,
      }
    })
  // A moved opening can leave host net area unchanged. Include its dependent drawings.
  for (const l of links) if (['host', 'sill', 'shutter'].includes(l.relation)) affected.add(l.to)
  const deliverables = drawings.map((d) => {
    const reasons = d.dependsOn.filter((k) => affected.has(k))
    const changedRegister =
      JSON.stringify(next.drawings.find((row) => row.id === d.id)) !== JSON.stringify(d)
    const missing = d.dependsOn.filter((k) => !declared.has(k) || !current.has(k))
    for (const k of d.dependsOn)
      links.push({ from: k, to: 'drawing:' + d.id, relation: 'declared' })
    return {
      ...d,
      reasons,
      missing,
      status: reasons.length
        ? 'stale'
        : missing.length || changedRegister
          ? 'unknown'
          : 'unaffected',
    }
  })
  for (const d of next.drawings)
    if (!drawings.some((old) => old.id === d.id)) {
      deliverables.push({
        ...d,
        status: 'unknown',
        reasons: [],
        missing: d.dependsOn.filter((k) => !current.has(k)),
      })
    }
  const tasks: {
    key: string
    target: string
    role: string
    owner: string | null
    action: string
    basis: string
    references: string[]
    status: 'draft'
  }[] = []
  const add = (target: string, role: string, action: string, basis: string, refs: string[]) => {
    const scope = [target + '_' + role, role, target].find((k) => Object.hasOwn(owners, k))
    if (tasks.some((a) => a.role === role && a.target === target)) return
    tasks.push({
      key: JSON.stringify([project ?? r.model.building, base, proposal, target, role]),
      target,
      role,
      owner: scope ? owners[scope]! : null,
      action,
      basis,
      references: refs,
      status: 'draft',
    })
  }
  // Derive task identity from both models, regardless of which tool produced the edit.
  // A hosted change is already included in the opening review.
  const hosted = new Set(
    links.filter((l) => ['host', 'sill', 'shutter'].includes(l.relation)).map((l) => l.to),
  )
  for (const op of r.changed)
    if (!hosted.has(op.target))
      add(
        op.target,
        op.kind === 'service' ? 'services' : 'architecture',
        'Confirmar a solução proposta no modelo.',
        'measured',
        [
          op.target,
          ...links.filter((l) => l.from === op.target && hosted.has(l.to)).map((l) => l.to),
        ],
      )
  for (const o of openings) {
    for (const [role, action] of Object.entries(openingChecks)) {
      const relation =
        role === 'electrical'
          ? 'nearby-electric'
          : role === 'shading'
            ? 'shutter'
            : role === 'thermal'
              ? 'sill'
              : null
      const refs = links
        .filter((l) => l.from === o.target && l.relation === relation)
        .map((l) => l.to)
      add(
        o.target,
        role,
        action,
        refs.length ? (role === 'electrical' ? 'proximity' : 'hosted') : 'review',
        refs,
      )
    }
  }
  for (const d of deliverables)
    if (d.status !== 'unaffected')
      add(
        'drawing:' + d.id,
        'documentation',
        d.status === 'stale' ? 'Regenerar e rever a peça.' : 'Confirmar referências da peça.',
        d.status === 'stale' ? 'declared' : 'missing',
        d.reasons.concat(d.missing),
      )
  const priced = (m: Model) => m.quantities.filter((x) => x.cost !== null)
  const cost = (m: Model) => priced(m).reduce((a, b) => a + b.cost!, 0)
  await Promise.all(
    tasks.map(async (task) => {
      task.key = await revision(task.key)
    }),
  )
  return {
    format: 'arqon.legup.impact.v1',
    project,
    building: r.model.building,
    base,
    proposal,
    changes: r.changed.map((c) => ({
      kind: c.kind,
      target: c.target,
      change: !c.before ? 'added' : !c.after ? 'removed' : 'modified',
    })),
    quantities: r.quantities,
    pricedDeltaEUR:
      priced(original.model).length || priced(r.model).length
        ? round(cost(r.model) - cost(original.model))
        : null,
    totalCostDeltaEUR: null,
    openings,
    links,
    deliverables,
    tasks,
  }
}
export async function decide(
  source: string,
  request: ChangeRequest,
  d: Decision,
  compile: Compiler,
) {
  const full = await review(source, request, compile)
  ensure(full.success && (await revision(full.source)) === d.proposal, 'Proposal mismatch')
  ensure(
    named(d.reviewer) && Array.isArray(d.accept) && Array.isArray(d.reject),
    'Expected reviewer and explicit decisions',
  )
  const all = [...d.accept, ...d.reject]
  ensure(
    all.length === request.operations.length &&
      new Set(all).size === all.length &&
      request.operations.every((o) => all.includes(o.target)),
    'Decide each operation exactly once',
  )
  const operations = request.operations.filter((o) => d.accept.includes(o.target))
  const selected = operations.length
    ? await review(source, { revision: request.revision, operations }, compile)
    : null
  ensure(!selected || selected.success, 'Selected operations cannot compile')
  const result = selected?.success ? await impact(source, selected, compile) : null
  ensure(!result || result.changes.length > 0, 'No model change')
  return {
    format: 'arqon.legup.decision.v1',
    request,
    decision: { reviewer: d.reviewer, proposal: d.proposal, accept: d.accept, reject: d.reject },
    status: !selected ? 'rejected' : d.reject.length ? 'partial' : 'accepted',
    result,
  }
}
