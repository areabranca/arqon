import {
  coordinateStructure,
  type EngineeringOptions,
  type EngineeringReference,
  type EngineeringReport,
} from './engineering.js'
import clip, { type MultiPolygon as Shape } from 'polygon-clipping'
import { moments } from './bearing.js'
import { targets, overlap, type V3 } from './engineering-mesh.js'
import {
  compareSnapshots,
  structuralSnapshot,
  type StructuralSnapshot,
} from './structural-review.js'
import { review, revision, type ChangeRequest } from './review.js'
import type { Result } from './model.js'

type Compiler = (s: string) => Result
export type SupportOption = { id: string; label: string; source: string }
type Face = StructuralSnapshot['support']['bearings'][number]
const path = (s: string) => s.replace('/', '.')
const mm = (n: number) => Math.round(n * 1000)
const round = (n: number) => Number(n.toFixed(9))
type Contact = {
  id: string
  face: Face['face']
  z: number
  support: string
  via: string | null
  shape: Shape
}
type Frame = { id: string; kind: string; min: V3; max: V3 }
export type ImpactReference = { reference: EngineeringReference; options: EngineeringOptions }
type Hit = {
  ifc?: { globalId: string; method: string; deltaMm?: number; analysisIds: string[] }
  target: string
  kind: string
  member: string
  memberKind: string
  centerMm: V3
  boundsOverlapMm?: V3
}
type Opening = {
  id: string
  host: string
  offsetMm: number
  widthMm: number
  heightMm: number
  sillMm: number
  axis: 0 | 1 | null
  fromMm: V3
  toMm: V3
  originMm: number
  sign: number
  lengthMm: number
}
function study(s: StructuralSnapshot, ifc?: EngineeringReport) {
  const frames: Frame[] = s.support.members.map((b) => ({
    id: path(b.id),
    kind: b.kind,
    min: [mm(b.x), mm(b.y), mm(b.z)],
    max: [mm(b.x + b.width), mm(b.y + b.depth), mm(b.z + b.height)],
  }))
  const contacts = new Map<string, Contact>(),
    gaps: string[] = []
  for (const f of s.support.bearings) {
    if (
      f.kind === 'wall' &&
      !f.supports.some((p) => p.kind === 'beam' || p.kind === 'column' || p.kind === 'footing')
    )
      continue
    if (!f.direct.area) gaps.push(path(f.id) + ' · ' + f.face)
    const groups = new Map<string, Shape[]>()
    for (const p of f.supports) {
      if (f.kind === 'wall' && (p.kind === 'slab' || p.kind === 'roof' || p.kind === 'wall'))
        continue
      const id = path(f.id),
        support = path(p.id),
        via = p.via ? path(p.via) : null
      const key = JSON.stringify([id, f.face, support, via])
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(p.shape)
      contacts.set(key, { id, face: f.face, z: f.z, support, via, shape: p.shape })
    }
    for (const [key, pieces] of groups)
      if (pieces.length > 1) contacts.get(key)!.shape = clip.union(pieces[0]!, ...pieces.slice(1))
  }
  const openings = new Map<string, Opening>()
  for (const f of s.model.floors)
    for (const w of f.walls) {
      const dx = w.to[0] - w.from[0],
        dy = w.to[1] - w.from[1]
      const axis = dy === 0 ? 0 : dx === 0 ? 1 : null
      for (const o of w.openings) {
        const id = f.name + '.' + o.id
        openings.set(id, {
          id,
          host: f.name + '.' + w.id,
          offsetMm: mm(o.offset),
          widthMm: mm(o.width),
          heightMm: mm(o.height),
          sillMm: mm(o.sill),
          axis,
          fromMm: [mm(w.from[0]), mm(w.from[1]), mm(f.elevation + (w.baseOffset ?? 0))],
          toMm: [mm(w.to[0]), mm(w.to[1]), mm(f.elevation + (w.baseOffset ?? 0))],
          originMm: mm(w.from[axis ?? 0]),
          sign: Math.sign(axis === 0 ? dx : dy),
          lengthMm: mm(Math.hypot(dx, dy)),
        })
      }
    }
  const { checks } = targets(s.model)
  const hits = new Map<string, Hit>()
  if (frames.length * checks.length > 5000000)
    throw Error('Reduza o âmbito da comparação de interferências.')
  for (const t of checks)
    for (const b of frames) {
      const common = overlap(t, b)
      if (!common) continue
      // Also test the two wall-local axes for oblique openings. World X,Y,Z passed above.
      if (t.cos * t.sin !== 0) {
        const x = (b.min[0] + b.max[0]) / 2 - t.center[0],
          y = (b.min[1] + b.max[1]) / 2 - t.center[1]
        const w = (b.max[0] - b.min[0]) / 2,
          d = (b.max[1] - b.min[1]) / 2
        if (
          Math.abs(x * t.cos + y * t.sin) >=
            t.half[0] + Math.abs(t.cos) * w + Math.abs(t.sin) * d - 1e-6 ||
          Math.abs(-x * t.sin + y * t.cos) >=
            t.half[1] + Math.abs(t.sin) * w + Math.abs(t.cos) * d - 1e-6
        )
          continue
      }
      if (hits.size >= 10000) throw Error('Demasiadas interferências. Reduza o âmbito do estudo.')
      hits.set(JSON.stringify([t.id, b.id]), {
        target: t.id,
        kind: t.kind,
        member: b.id,
        memberKind: b.kind,
        ...common,
      })
    }
  const ifcFrames: Frame[] = []
  if (ifc) {
    const products = new Map(ifc.products.map((p) => [p.globalId, p]))
    for (const p of ifc.products)
      if (['Column', 'Beam', 'Member', 'Pile', 'Footing'].includes(p.kind))
        ifcFrames.push({ id: p.globalId, kind: p.kind, min: p.minMm, max: p.maxMm })
    for (const hit of ifc.findings) {
      const p = products.get(hit.globalId)!
      hits.set(JSON.stringify(['IFC', hit.target, p.globalId]), {
        target: hit.target,
        kind: hit.kind,
        member: 'IFC ' + p.globalId,
        memberKind: 'Ifc' + p.kind,
        centerMm: hit.centerMm,
        ...(hit.boundsOverlapMm ? { boundsOverlapMm: hit.boundsOverlapMm } : {}),
        ifc: {
          globalId: p.globalId,
          method: hit.method,
          ...(hit.deltaMm !== undefined ? { deltaMm: hit.deltaMm } : {}),
          analysisIds: [
            ...new Set([...p.analysis.map((a) => a.member), ...p.table.map((a) => a.analysisId)]),
          ],
        },
      })
    }
  }
  const omitted = [...s.skipped.map(path)]
  if (ifc?.coverage.skippedIFC) omitted.push('IFC sem geometria · ' + ifc.coverage.skippedIFC)
  for (const f of s.model.floors) {
    if (f.stair) omitted.push(f.name + '.' + f.stair.id)
    for (const m of f.members ?? []) if (m.kind === 'deck') omitted.push(f.name + '.' + m.id)
  }
  if (s.model.routingMm?.foundations?.length) omitted.push('Fundações nativas')
  return {
    s,
    contacts,
    gaps,
    frames,
    hits,
    openings,
    checks,
    omitted,
    ifcFrames,
    reference: ifc
      ? {
          ifcSHA256: ifc.ifcSHA256,
          alignmentMm: ifc.alignmentMm,
          tableRevision: ifc.tableRevision,
          analysisModel: ifc.analysisModel,
          analysisRevision: ifc.analysisRevision,
          coverage: ifc.coverage,
        }
      : null,
  }
}
type Study = ReturnType<typeof study>
const allKeys = <T>(a: Map<string, T>, b: Map<string, T>) => new Set([...a.keys(), ...b.keys()])
function changes(base: Study, next: Study) {
  const results = []
  for (const key of allKeys(base.contacts, next.contacts)) {
    const a = base.contacts.get(key),
      b = next.contacts.get(key)
    const { id, face, support, via } = (a ?? b)!
    const beforeM2 = a ? moments(a.shape).area : 0,
      afterM2 = b ? moments(b.shape).area : 0
    const keptM2 =
      a && b && Math.abs(a.z - b.z) < 1e-6 ? moments(clip.intersection(a.shape, b.shape)).area : 0
    const lostM2 = round(Math.max(0, beforeM2 - keptM2)),
      gainedM2 = round(Math.max(0, afterM2 - keptM2))
    if (lostM2 || gainedM2)
      results.push({
        id,
        face,
        support,
        via,
        beforeM2,
        afterM2,
        keptM2,
        lostM2,
        gainedM2,
        beforeZ: a?.z ?? null,
        afterZ: b?.z ?? null,
      })
  }
  return results
}
function analyze(base: Study, next: Study, baseRevision: string, candidateRevision: string) {
  const detail = compareSnapshots(base.s, next.s, baseRevision, candidateRevision)
  const contacts = changes(base, next)
  const affected = new Map<string, Set<string>>()
  function note(id: string, why: string) {
    if (!affected.has(id)) affected.set(id, new Set())
    affected.get(id)!.add(why)
  }
  const frameIds = new Set([...base.frames, ...next.frames].map((b) => b.id))
  const frameChanges = detail.differences.filter(
    (d) => frameIds.has(d.id) && ['Pilar', 'Viga', 'Sapata de estudo'].includes(d.kind),
  )
  for (const d of frameChanges) note(d.id, d.change + ' · ' + d.kind)
  for (const d of detail.differences) {
    if (['Parede', 'Piso, lajes e cobertura', 'Plataforma', 'Vão'].includes(d.kind))
      note(d.id, d.change + ' · ' + d.kind)
  }
  for (const row of contacts) {
    note(row.id, 'Contacto · ' + row.support)
    note(row.support, 'Contacto · ' + row.id)
    if (row.via) note(row.via, 'Projeção · ' + row.id)
  }
  const interferences = []
  for (const key of allKeys(base.hits, next.hits)) {
    const a = base.hits.get(key),
      b = next.hits.get(key)
    const state = !a
      ? 'new'
      : !b
        ? 'resolved'
        : JSON.stringify(a) === JSON.stringify(b)
          ? 'existing'
          : 'changed'
    const hit = (b ?? a)!
    if (state === 'new' || state === 'changed') {
      note(hit.member, 'Interferência · ' + hit.target)
      note(hit.target, 'Interferência · ' + hit.member)
    }
    interferences.push({ ...hit, state })
  }
  const openings = []
  for (const id of allKeys(base.openings, next.openings)) {
    const before = base.openings.get(id) ?? null,
      after = next.openings.get(id) ?? null
    if (JSON.stringify(before) === JSON.stringify(after)) continue
    openings.push({ id, before, after })
    if (!affected.has(id)) note(id, 'Posição da parede alterada')
    for (const o of [before, after]) if (o) note(o.host, 'Vão · ' + id)
  }
  // One contact away in either revision. Do not infer force transmission along a graph.
  const direct = new Set(affected.keys())
  for (const list of [base.contacts, next.contacts])
    for (const c of list.values()) {
      if (direct.has(c.id)) note(c.support, 'Ligação a rever · ' + c.id)
      if (direct.has(c.support)) note(c.id, 'Ligação a rever · ' + c.support)
    }
  const lost = contacts.filter((c) => c.lostM2 > 0)
  const existing = new Set(base.frames.map((b) => b.id))
  const modified = frameChanges.filter((d) => existing.has(d.id))
  const pending = interferences.filter((h) => h.state !== 'resolved')
  const incomplete =
    !base.frames.length ||
    !base.contacts.size ||
    base.omitted.length ||
    next.omitted.length ||
    base.gaps.length ||
    next.gaps.length
  const status =
    modified.length || lost.length
      ? 'changed'
      : pending.length
        ? 'interference'
        : incomplete
          ? 'incomplete'
          : 'retained'
  return {
    status,
    baseRevision,
    candidateRevision,
    summary: {
      membersChanged: modified.length,
      membersAdded: frameChanges.length - modified.length,
      contactsLostOrReduced: lost.length,
      remainingInterferences: pending.length,
      newInterferences: pending.filter((h) => h.state !== 'existing').length,
    },
    openings,
    contacts,
    interferences,
    frameChanges,
    affected: [...affected].map(([id, reasons]) => ({ id, reasons: [...reasons] })),
    coverage: {
      baseMembers: base.frames.length,
      baseContacts: base.contacts.size,
      beforeGaps: base.gaps,
      afterGaps: next.gaps,
      beforeOmitted: base.omitted,
      afterOmitted: next.omitted,
    },
    detail,
  }
}
type Suggestion = { request: ChangeRequest; target: string; offsetMm: number; shiftMm: number }
type Assessment = ReturnType<typeof analyze> & {
  id: string
  label: string
  suggestion: Suggestion | null
}
function obstacles(next: Study, o: Opening) {
  const k = o.axis
  if (k === null) return []
  const other = k === 0 ? 1 : 0
  const t = next.checks.find((t) => t.id === o.id)!
  const spans = []
  for (const m of [...next.frames, ...next.ifcFrames]) {
    if (
      m.max[2] <= t.min[2] ||
      m.min[2] >= t.max[2] ||
      m.max[other] <= t.min[other] ||
      m.min[other] >= t.max[other]
    )
      continue
    const a = o.sign * (m.min[k] - o.originMm),
      b = o.sign * (m.max[k] - o.originMm)
    if (Math.max(a, b) > 0 && Math.min(a, b) < o.lengthMm)
      spans.push({ id: m.id, start: Math.min(a, b), end: Math.max(a, b) })
  }
  return spans
}
function offsets(next: Study, o: Opening, gap: number) {
  if (o.axis === null) return []
  const intervals: Array<[number, number]> = obstacles(next, o).map((v) => [
    v.start - gap,
    v.end + gap,
  ])
  for (const p of next.openings.values())
    if (p.host === o.host && p.id !== o.id)
      intervals.push([p.offsetMm - gap, p.offsetMm + p.widthMm + gap])
  // The nearest free offset on either side is the edge of the merged forbidden interval.
  const ranges = intervals.map(([l, r]) => [l - o.widthMm, r] as const).sort(([a], [b]) => a - b)
  let left = o.offsetMm,
    right = left
  for (const [a, b] of ranges) if (a < right && b > right) right = b
  for (const [a, b] of ranges.reverse()) if (b > left && a < left) left = a
  return [Math.floor(left), Math.ceil(right)].filter(
    (n) => n !== o.offsetMm && n >= 0 && n + o.widthMm <= o.lengthMm,
  )
}

export async function structuralImpact(
  before: string,
  options: SupportOption[],
  compile: Compiler,
  settings: { suggestOffsets?: boolean; gapMm?: number; ifc?: ImpactReference } = {},
) {
  const gap = settings.gapMm ?? 0
  if (!Number.isSafeInteger(gap) || gap < 0 || gap > 1000000)
    throw Error('Indique a folga de estudo em mm inteiros, entre 0 e 1 000 000.')
  if (
    !options.length ||
    options.length > 12 ||
    new Set(options.map((o) => o.id)).size !== options.length ||
    options.some(
      (o) => !/^[a-zA-Z0-9_.-]{1,80}$/.test(o.id) || !o.label.trim() || o.label.length > 256,
    )
  )
    throw Error('Indique 1 a 12 alternativas com nomes e identificadores distintos.')
  async function inspect(source: string) {
    const snapshot = structuralSnapshot(source, compile)
    const info = settings.ifc
    const ifc = info
      ? await coordinateStructure(source, compile, info.reference, info.options)
      : undefined
    return study(snapshot, ifc)
  }
  const base = await inspect(before),
    baseRevision = await revision(before)
  const results: Assessment[] = []
  const notes: string[] = []
  const profiles = []
  for (const [index, option] of options.entries()) {
    const next = await inspect(option.source)
    const result = analyze(base, next, baseRevision, await revision(option.source))
    results.push({ ...result, id: option.id, label: option.label, suggestion: null })
    if (index !== 0 || !settings.suggestOffsets) continue
    const blocked = new Set(
      result.interferences
        .filter(
          (h) =>
            ['new', 'changed'].includes(h.state) &&
            result.openings.some((o) => o.id === h.target && o.after),
        )
        .map((h) => h.target),
    )
    if (!blocked.size) continue
    if (blocked.size > 1 || result.summary.membersChanged) {
      notes.push(
        'Rever manualmente os vários vãos em conflito ou as mudanças dos apoios. Não foram gerados deslocamentos.',
      )
      continue
    }
    const o = next.openings.get([...blocked][0]!)!
    profiles.push({ opening: o, spans: obstacles(next, o) })
    let found = 0
    for (const offsetMm of offsets(next, o, gap)) {
      const request: ChangeRequest = {
        revision: result.candidateRevision,
        operations: [{ kind: 'opening', target: o.id, changes: { offset: offsetMm / 1000 } }],
      }
      let edited
      try {
        edited = await review(option.source, request, compile)
      } catch {
        notes.push(
          'Confirmar se o afastamento do vão é um valor literal declarado diretamente no piso.',
        )
        break
      }
      if (!edited.success) continue
      const candidate = await inspect(edited.source)
      const tested = analyze(base, candidate, baseRevision, await revision(edited.source))
      if (
        tested.summary.contactsLostOrReduced ||
        tested.summary.membersChanged ||
        tested.interferences.some((h) => h.target === o.id && h.state !== 'resolved')
      )
        continue
      results.push({
        ...tested,
        id: 'offset:' + offsetMm,
        label: o.id + ' · ' + offsetMm + ' mm',
        suggestion: { request, target: o.id, offsetMm, shiftMm: offsetMm - o.offsetMm },
      })
      found++
    }
    if (!found)
      notes.push(
        'Sem posição alternativa validada por deslocação lateral. Rever a parede, as dimensões e os restantes obstáculos.',
      )
  }
  return {
    building: base.s.building,
    reference: base.reference,
    baseRevision,
    gapMm: gap,
    options: results,
    profiles,
    notes,
    scope:
      'Triagem geométrica de apoios modelados em .arq. Rever descontinuidades, dados em falta, estrutura IFC, cargas e ligações com o engenheiro. Sem cálculo de estabilidade.',
    professionalReviewRequired: true as const,
  }
}
export type SupportImpact = Awaited<ReturnType<typeof structuralImpact>>
