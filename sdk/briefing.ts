import { quality, type Study } from './quality.js'
import { revision } from './review.js'
import type { Model, Result } from './model.js'

type Compiler = (s: string) => Result
type Rule = {
  id: string
  label: string
  priority: 'required' | 'preference'
  metric: 'roomArea' | 'exists' | 'openingWidth' | 'totalArea' | 'manual'
  target?: string
  min?: number
  max?: number
}
type Option = { id: string; label: string; version: string; sha256: string }
type Archive =
  | {
      project: { code: string; currentRevision: string }
      versions: { id: string; document: { arq: string; sha256: string } }[]
    }
  | {
      format: 'arqon.legup.v1'
      project: string
      latest: string
      revisions: { id: string; source: string; sha256: string }[]
    }
export type Action = {
  type: 'present' | 'approve' | 'reject'
  option: string
  actor: string
  reference: string
  at: string
  previous: string
  subject: string
  presentation?: string
}
type Event = Action & { id: string }
export type Briefing = {
  format: 'arqon.briefing.v1'
  project: string
  base: string
  goalM2: number
  requirements: Rule[]
  options: Option[]
  legup: Archive
  history: Event[]
  quality?: Study
}
function check(v: unknown, msg: string): asserts v {
  if (!v) throw Error(msg)
}
const code = (x: unknown): x is string =>
  typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/.test(x)
const label = (s: unknown): s is string =>
  typeof s === 'string' && s.trim().length > 0 && s.length <= 200
const round = (v: number) => Number(v.toFixed(6))
function unique(list: { id: string }[], min: number, max: number) {
  return (
    Array.isArray(list) &&
    list.length >= min &&
    list.length <= max &&
    list.every((v) => code(v?.id)) &&
    new Set(list.map((v) => v.id)).size === list.length
  )
}
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical)
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.entries(v)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, x]) => [k, canonical(x)]),
    )
  return v
}
const digest = (v: unknown) => revision(JSON.stringify(canonical(v)))
export async function checksum(s: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
}
export function measureBrief(m: Model, rules: Rule[]) {
  const rooms = m.floors.flatMap((f) =>
    f.rooms
      .filter((r) => r.kind === 'room')
      .map((r) => ({ target: f.name + '.' + r.name, area: r.area })),
  )
  const openings = m.floors.flatMap((f) =>
    f.walls.flatMap((w) =>
      w.openings.map((o) => ({ target: f.name + '.' + o.id, width: o.width })),
    ),
  )
  const area = round(rooms.reduce((v, r) => v + r.area, 0))
  const checks = rules.map((r) => {
    const room = rooms.find((x) => x.target === r.target)
    const value =
      r.metric === 'manual'
        ? null
        : r.metric === 'exists'
          ? Number(!!room)
          : r.metric === 'roomArea'
            ? (room?.area ?? null)
            : r.metric === 'totalArea'
              ? area
              : (openings.find((o) => o.target === r.target)?.width ?? null)
    const status =
      value === null
        ? 'unknown'
        : r.metric === 'exists'
          ? value
            ? 'pass'
            : 'fail'
          : (r.min !== undefined && value < r.min) || (r.max !== undefined && value > r.max)
            ? 'fail'
            : 'pass'
    return { ...r, value, status }
  })
  const priced = m.quantities.filter((q) => q.cost !== null)
  const wall = m.quantities.filter((q) => q.kind === 'wall' && q.volume !== null)
  return {
    rooms,
    area,
    checks,
    pricedEUR: priced.length ? round(priced.reduce((s, q) => s + q.cost!, 0)) : null,
    unpricedRows: m.quantities.length - priced.length,
    listedWallM3: wall.length ? round(wall.reduce((s, q) => s + q.volume!, 0)) : null,
    blockers: checks
      .filter((c) => c.priority === 'required' && c.status !== 'pass')
      .map((c) => c.id),
    pending: checks.filter((c) => c.status === 'unknown').map((c) => c.id),
    preferencesMet: checks.filter((c) => c.priority === 'preference' && c.status === 'pass').length,
  }
}
function validate(b: Briefing) {
  check(
    b?.format === 'arqon.briefing.v1' &&
      code(b.project) &&
      unique(b.options, 2, 12) &&
      unique(b.requirements, 1, 100) &&
      b.options.some((o) => o.id === b.base) &&
      new Set(b.options.map((o) => o.version)).size === b.options.length &&
      b.options.every((o) => label(o.label) && code(o.version)) &&
      Number.isFinite(b.goalM2) &&
      b.goalM2 >= 0 &&
      Array.isArray(b.history) &&
      b.history.length <= 256,
    'Invalid project, options or briefing',
  )
  validateRequirements(b.requirements)
}
export function validateRequirements(requirements: Rule[]) {
  check(unique(requirements, 1, 100), 'Invalid requirements')
  for (const r of requirements) {
    const bounds = [r.min, r.max].filter((v): v is number => v !== undefined)
    check(
      label(r.label) &&
        ['required', 'preference'].includes(r.priority) &&
        ['exists', 'totalArea', 'roomArea', 'openingWidth', 'manual'].includes(r.metric) &&
        (r.metric === 'totalArea'
          ? r.target === undefined
          : (r.metric === 'manual' && r.target === undefined) ||
            (typeof r.target === 'string' && /^[A-Za-z]\w*\.[A-Za-z]\w*$/.test(r.target))) &&
        (['exists', 'manual'].includes(r.metric)
          ? !bounds.length
          : bounds.length > 0 &&
            bounds.every((n) => Number.isFinite(n) && n >= 0) &&
            bounds[0]! <= bounds.at(-1)!) &&
        Object.keys(r).every((k) =>
          ['id', 'label', 'target', 'metric', 'priority', 'min', 'max'].includes(k),
        ),
      'Invalid requirement ' + r.id,
    )
  }
}
export function archive(b: Briefing) {
  const a = b.legup,
    normal = 'format' in a && a.format === 'arqon.legup.v1'
  if ('revisions' in a) {
    check(normal && a.project === b.project, 'Wrong LegUp project')
    return { latest: String(a.latest), rows: a.revisions.map((r) => ({ ...r, id: String(r.id) })) }
  }
  check(a.project.code === b.project, 'Wrong LegUp project')
  return {
    latest: String(a.project.currentRevision),
    rows: a.versions.map((v) => ({
      id: String(v.id),
      source: v.document.arq,
      sha256: v.document.sha256,
    })),
  }
}
const delta = (a: number | null, b: number | null) =>
  a === null || b === null ? null : round(a - b)
export async function assess(b: Briefing, compile: Compiler, bound?: string) {
  check(JSON.stringify(b).length <= 4194304, 'Briefing exceeds limit')
  validate(b)
  const { rows, latest } = archive(b)
  check(
    unique(rows, 1, 100) && rows.some((r) => r.id === latest),
    'Duplicate or missing LegUp version',
  )
  for (const row of rows)
    check(
      typeof row.source === 'string' && (await checksum(row.source)) === row.sha256,
      'Version checksum mismatch ' + row.id,
    )
  const brief = await digest({
    project: b.project,
    base: b.options.find((o) => o.id === b.base),
    goalM2: b.goalM2,
    requirements: b.requirements,
  })
  const models = new Map<string, Model>()
  const results = []
  let building: string | undefined
  for (const o of b.options) {
    const row = rows.find((v) => v.id === o.version)
    check(row && row.sha256 === o.sha256, 'Unpinned or changed version ' + o.version)
    const tags = Array.from(row.source.matchAll(/^[ \t]*\/\/[ \t]*@legup\b([^\r\n]*)/gm))
    check(
      !tags.length || (tags.length === 1 && JSON.parse(tags[0]![1]!).project === b.project),
      'Source belongs to another project',
    )
    const r = compile(row.source)
    check(r.success, 'Invalid .arq in ' + o.version)
    building ??= r.model.building
    check(building === r.model.building, 'Different building')
    models.set(o.id, r.model)
    results.push({
      ...o,
      revision: await revision(row.source),
      subject: await digest({ brief, option: o }),
      ...measureBrief(r.model, b.requirements),
      qualityRevision: await digest({ source: o.sha256, study: b.quality ?? {} }),
      quality: quality(r.model, b.quality),
    })
  }
  if (bound !== undefined) {
    const pin = await revision(bound)
    check(
      results.some((o) => o.revision === pin),
      'Bound .arq is outside this comparison',
    )
  }
  const base = results.find((o) => o.id === b.base)!
  const options = results.map((o) => {
    const targets = new Set([...base.rooms, ...o.rooms].map((r) => r.target))
    const roomChanges = Array.from(targets, (target) => {
      const before = base.rooms.find((r) => r.target === target)?.area ?? null,
        after = o.rooms.find((r) => r.target === target)?.area ?? null
      return { target, before, after, delta: round((after ?? 0) - (before ?? 0)) }
    }).filter((r) => r.before !== r.after)
    const reductionM2 = round(base.area - o.area)
    return {
      ...o,
      roomChanges,
      reductionM2,
      pricedDeltaEUR: delta(o.pricedEUR, base.pricedEUR),
      wallDeltaM3: delta(o.listedWallM3, base.listedWallM3),
      meetsGoal: reductionM2 >= b.goalM2,
      eligible: !o.blockers.length,
    }
  })
  let approved: string | null = null,
    head = brief,
    time = 0
  const outstanding = new Map<string, string>()
  for (const event of b.history) {
    const { id, ...action } = event
    const option = options.find((o) => o.id === action.option)
    check(
      option &&
        option.subject === event.subject &&
        event.previous === head &&
        id === (await digest(action)),
      'Stale or modified decision',
    )
    check(
      label(event.actor) &&
        label(event.reference) &&
        typeof event.at === 'string' &&
        /^\d{4}-\d\d-\d\dT.*Z$/.test(event.at) &&
        Date.parse(event.at) >= time,
      'Invalid reviewer, reference or time',
    )
    time = Date.parse(event.at)
    if (event.type === 'present') {
      check(!event.presentation, 'A presentation cannot answer another presentation')
      outstanding.set(option.id, id)
    } else {
      check(
        ['approve', 'reject'].includes(event.type) &&
          event.presentation &&
          outstanding.get(option.id) === event.presentation,
        'Select an open presentation for the same option',
      )
      if (event.type === 'approve') {
        check(option.eligible, 'Resolve mandatory failures and unknowns before approval')
        approved = option.id
      }
      outstanding.delete(option.id)
    }
    head = id
  }
  return {
    models,
    report: {
      format: 'arqon.comparison.v1',
      project: b.project,
      building,
      latest,
      brief,
      head,
      base: b.base,
      approved,
      goalM2: b.goalM2,
      candidates: options.filter((o) => o.eligible && o.meetsGoal).map((o) => o.id),
      options,
      presentations: Object.fromEntries(outstanding),
      history: b.history,
    },
  }
}
export async function record(b: Briefing, action: Action, compile: Compiler) {
  const next = { ...b, history: [...b.history, { ...action, id: await digest(action) }] }
  await assess(next, compile)
  return next
}
