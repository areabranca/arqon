import type { Result, Wall } from './model.js'
import { authoredIds, proposeIFC, proposeClearance, type IFCWallCandidate } from './selective.js'
import { readReference } from './reference.js'

export interface StoreyRequest {
  floor: string
  /** All displayed IFC walls on this storey, including non-convertible products. */
  wallIds: string[]
  catalog: IFCWallCandidate[]
  exclude?: string[]
  allowClearance?: boolean
}
export interface StoreyRow {
  guid: string
  status: 'proposed' | 'matched' | 'diverged' | 'blocked' | 'excluded' | 'unsupported'
  referenceM3: number | null
  authoredM3: number | null
  reason?: string
  neighbours?: string[]
}
const round = (value: number) => Number(value.toFixed(9))
const mm = (v: number) => Math.round(v * 1000)
const volume = (w: Wall) => round(w.netArea * w.thickness)

function matches(w: Wall, c: IFCWallCandidate) {
  return (
    w.from.every((v, i) => mm(v) === c.start[i]) &&
    w.to.every((v, i) => mm(v) === c.end[i]) &&
    mm(w.baseOffset ?? 0) === c.base &&
    mm(w.height) === c.height &&
    mm(w.thickness) === c.thickness &&
    Math.abs(volume(w) - c.volume) <= 1e-6 &&
    w.openings.length === c.cuts.length &&
    w.openings.every((o) =>
      c.cuts.some(
        (k) =>
          k.guid === o.ifcId &&
          k.kind === o.kind &&
          k.width === mm(o.width) &&
          k.height === mm(o.height) &&
          k.offset === mm(o.offset) &&
          k.sill === mm(o.sill),
      ),
    )
  )
}

// Broad-phase neighbours for diagnosis only. The compiler decides whether a join is valid.
function neighbours(walls: Wall[], c: IFCWallCandidate) {
  return walls
    .filter((w) => {
      const base = mm(w.baseOffset ?? 0)
      if (base >= c.base + c.height || base + mm(w.height) <= c.base) return false
      return [0, 1].every((i) => {
        const a = mm(w.from[i]!),
          b = mm(w.to[i]!),
          p = c.start[i]!,
          q = c.end[i]!
        const gap =
          Math.max(Math.min(a, b), Math.min(p, q)) - Math.min(Math.max(a, b), Math.max(p, q))
        return gap <= (mm(w.thickness) + c.thickness) / 2
      })
    })
    .map((w) => w.ifcId ?? w.id)
}

/** A deterministic proposal for a single explicit storey. Never writes the model. */
export function reconcileStorey(
  source: string,
  request: StoreyRequest,
  compile: (s: string) => Result,
) {
  const initial = compile(source)
  if (!initial.success) throw Error('Fix the current project first')
  const { floor, wallIds, catalog } = request
  const level = initial.model.floors.findIndex((f) => f.name === floor),
    target = initial.model.floors[level]
  if (!target?.construction) throw Error('Choose an explicit floor')
  const ids = new Set(wallIds),
    seen = new Set<string>(),
    excluded = new Set(request.exclude)
  if (
    ids.size !== wallIds.length ||
    !ids.size ||
    wallIds.some((id) => !/^[0-3][a-zA-Z0-9_$]{21}$/.test(id))
  )
    throw Error('Invalid storey inventory')
  if (catalog.length > 500)
    throw Error('Maximum 500 candidates per storey. Split the IFC selection.')
  for (const c of catalog) {
    if (
      !ids.has(c.guid) ||
      c.level !== level ||
      c.floorName !== floor ||
      c.elevationMm !== mm(target.elevation) ||
      !Number.isFinite(c.volume) ||
      c.volume <= 0
    )
      throw Error('Inconsistent candidate mapping')
    for (const e of [c, ...c.cuts]) {
      if (seen.has(e.guid) || (e !== c && ids.has(e.guid)))
        throw Error('Duplicate candidate identity')
      seen.add(e.guid)
    }
  }
  const candidates = new Set(catalog.map((c) => c.guid))
  if ([...excluded].some((id) => !candidates.has(id))) throw Error('Unknown exclusion')
  const rows: StoreyRow[] = wallIds
    .filter((guid) => !candidates.has(guid))
    .sort()
    .map((guid) => ({ guid, status: 'unsupported', referenceM3: null, authoredM3: null }))
  const existing = authoredIds(initial.model)
  let next = source,
    current = initial.model
  const ordered = [...catalog].sort((a, b) => b.volume - a.volume || (a.guid < b.guid ? -1 : 1))
  for (const c of ordered) {
    const row: StoreyRow = {
      guid: c.guid,
      status: 'blocked',
      referenceM3: round(c.volume),
      authoredM3: null,
    }
    rows.push(row)
    const old = target.walls.find((w) => w.ifcId === c.guid)
    if (old) {
      row.authoredM3 = volume(old)
      row.status = matches(old, c) ? 'matched' : 'diverged'
      if (row.status === 'diverged') row.reason = 'Local geometry differs from reference'
      continue
    }
    if (excluded.has(c.guid)) {
      row.status = 'excluded'
      continue
    }
    if ([c, ...c.cuts].some((e) => existing.has(e.guid))) {
      row.reason = 'Identity already authored elsewhere'
      continue
    }
    try {
      const lower = current.floors[level - 1]
      const crosses = lower && mm(lower.elevation + lower.height) > mm(target.elevation) + c.base
      const proposal =
        crosses && request.allowClearance
          ? proposeClearance(next, c, compile)
          : proposeIFC(next, c, compile)
      const wall = proposal.model.floors[level]!.walls.find((w) => w.ifcId === c.guid)!
      if (!matches(wall, c)) throw Error('Converted geometry differs from reference')
      row.authoredM3 = volume(wall)
      row.status = 'proposed'
      next = proposal.next
      current = proposal.model
    } catch (e) {
      row.reason = e instanceof Error ? e.message : String(e)
      if (
        c.base < 0 &&
        request.allowClearance &&
        current.floors[level - 1] &&
        mm(current.floors[level - 1]!.height + current.floors[level - 1]!.elevation) >
          mm(target.elevation) + c.base
      )
        row.reason = 'Lower floor clearance · ' + row.reason
      row.neighbours = neighbours(current.floors[level]!.walls, c)
    }
  }
  const final = compile(next)
  if (!final.success) throw Error('Combined source failed validation')
  const after = final.model.floors[level]!
  const byId = new Map(catalog.map((c) => [c.guid, c]))
  const covered = rows.filter((r) => r.status === 'proposed' || r.status === 'matched')
  for (const r of covered) {
    const w = after.walls.find((w) => w.ifcId === r.guid)
    if (!w || !matches(w, byId.get(r.guid)!)) throw Error('Combined geometry changed ' + r.guid)
  }
  const sum = (list: StoreyRow[], key: 'referenceM3' | 'authoredM3') =>
    round(list.reduce((n, r) => n + (r[key] ?? 0), 0))
  const referenceM3 = sum(covered, 'referenceM3'),
    authoredM3 = sum(covered, 'authoredM3')
  const prior = initial.model.floors[level - 1],
    lower = final.model.floors[level - 1]
  const clearance =
    prior && lower && prior.height !== lower.height
      ? { floor: prior.name, fromMm: mm(prior.height), toMm: mm(lower.height) }
      : null
  const proposed = covered.filter((r) => r.status === 'proposed').length
  const link = readReference(source)
  const report = {
    floor,
    elevationMm: mm(target.elevation),
    link,
    clearance,
    inventory: ids.size,
    candidates: catalog.length,
    proposed,
    matched: covered.length - proposed,
    unresolved: rows.length - covered.length,
    candidateM3: sum(rows, 'referenceM3'),
    referenceM3,
    authoredM3,
    deltaM3: round(authoredM3 - referenceM3),
    rows,
  }
  return { source, next, report }
}
export type StoreyProposal = ReturnType<typeof reconcileStorey>
