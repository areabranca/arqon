import { findClashes, isService, suggestElevation } from './coordination.js'
import type { Model, Result } from './model.js'
import { roomTarget, roomEdits, dimensions, type RoomValues, type TextEdit } from './room-edit.js'
import { declarations } from './source.js'

const openingFields = ['width', 'height', 'offset', 'sill', 'frame'] as const
export type EditOperation = { target: string } & (
  | { kind: 'service'; changes: { elevation: number } }
  | { kind: 'room'; changes: Partial<RoomValues> }
  | { kind: 'opening'; changes: Partial<Record<(typeof openingFields)[number], number>> }
)
export type ChangeRequest = { revision: string; operations: EditOperation[] }
type Compiler = (s: string) => Result

export async function revision(source: string) {
  const bytes = new TextEncoder().encode(source.replace(/\r\n?/g, '\n'))
  if (!globalThis.crypto?.subtle)
    throw Error('Use HTTPS, localhost or the offline file for revision checks.')
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('')
}
function exact(value: unknown, keys: readonly string[]) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((k) => !keys.includes(k))
  )
    throw Error('Unexpected proposal format or field.')
}
function elements(m: Model) {
  return m.floors.flatMap((f) => {
    const id = (name: string) => f.name + '.' + name
    return [
      ...(f.members ?? [])
        .filter(isService)
        .map((m) => ({ target: id(m.id), kind: 'service', values: m })),
      ...f.rooms.map((r) => ({ target: id(r.name), kind: r.kind, values: r })),
      ...f.walls.flatMap((w) =>
        w.openings.map((o) => ({
          target: id(o.id),
          kind: 'opening',
          values: { ...o, host: w.id, from: w.from, alongX: w.alongX },
        })),
      ),
      ...f.walls.map((w) => ({
        target: id(w.id),
        kind: 'wall',
        values: {
          from: w.from,
          to: w.to,
          netArea: w.netArea,
          sides: w.sides,
          openings: w.openings.map((o) => o.id),
        },
      })),
      ...(f.stair ? [{ target: id(f.stair.id), kind: 'stair', values: f.stair }] : []),
    ]
  })
}
function index(m: Model) {
  return new Map(elements(m).map((e) => [e.kind + ':' + e.target, e]))
}
function totals(m: Model) {
  const area = m.floors
    .flatMap((f) => f.rooms)
    .reduce((a, r) => a + (r.kind === 'room' ? r.area : 0), 0)
  const q = m.quantities
  return {
    'Room area (m²)': area,
    'Wall area (m²)': m.floors.flatMap((f) => f.walls).reduce((a, w) => a + w.netArea, 0),
    'Listed volume (m³)': q.reduce((a, t) => a + (t.volume ?? 0), 0),
    'Priced items (EUR)': q.reduce((a, t) => a + (t.cost ?? 0), 0),
    'Structural clashes': findClashes(m).length,
  }
}
function compare(before: Model, after: Model) {
  const a = index(before),
    b = index(after)
  const changed = Array.from(new Set([...a.keys(), ...b.keys()])).flatMap((k) => {
    const old = a.get(k),
      next = b.get(k)
    if (JSON.stringify(old) === JSON.stringify(next)) return []
    const { target, kind } = (old ?? next)!
    return [{ target, kind, before: old?.values ?? null, after: next?.values ?? null }]
  })
  const x = totals(before),
    y = totals(after)
  const quantities = (Object.keys(x) as (keyof typeof x)[]).map((label) => ({
    label,
    before: x[label],
    after: y[label],
    delta: Number((y[label] - x[label]).toFixed(6)),
  }))
  return { changed, quantities }
}
function openingEdits(source: string, target: string, values: Record<string, number>) {
  const span = declarations(source).find(
    (s) =>
      s.parent?.kind === 'floor' &&
      s.parent.name + '.' + s.name === target &&
      ['door', 'window'].includes(s.kind),
  )
  if (!span)
    throw Error(
      'Only explicit floor openings can be edited. Component openings follow their definition.',
    )
  const body = source.slice(span.start, span.end)
  const masked = body.replace(/\/\/[^\n]*/g, (s) => ' '.repeat(s.length))
  return Object.entries(values).map(([field, n]) => {
    // Require an isolated literal followed by another field or the closing brace.
    const matches = Array.from(
      masked.matchAll(
        new RegExp(
          '\\b' +
            field +
            '\\s+(-?\\d+(?:\\.\\d+)?)(\\s+)(mm|cm|m)(?=\\s*(?:width\\b|height\\b|sill\\b|swing\\b|frame\\b|offset\\b|}))',
          'g',
        ),
      ),
    )
    if (matches.length !== 1) throw Error(field + ' must be an explicit opening literal.')
    const match = matches[0]!,
      i = match.index + match[0].indexOf(match[1]!)
    const start = span.start + i,
      end = start + match[1]!.length
    if (body.slice(match.index, match.index + match[0].length) !== match[0])
      throw Error('Cannot replace a commented literal.')
    return {
      start,
      end,
      text: String(Math.round(n * 1000) / (match[3] === 'mm' ? 1 : match[3] === 'cm' ? 10 : 1000)),
    }
  })
}
export async function review(source: string, input: ChangeRequest, compile: Compiler) {
  const request: ChangeRequest = structuredClone(input)
  exact(request, ['revision', 'operations'])
  const ops = request.operations
  if (!Array.isArray(ops) || !ops.length || ops.length > 32) throw Error('Supply 1–32 operations.')
  if (request.revision !== (await revision(source)))
    throw Error('Stale proposal. Read the current project again.')
  const original = compile(source)
  if (!original.success) throw Error(original.diagnostics[0]?.message)
  const base = index(original.model),
    seen = new Set<string>(),
    edits: TextEdit[] = []
  for (const op of ops) {
    exact(op, ['kind', 'target', 'changes'])
    if (typeof op.target !== 'string' || !['room', 'opening', 'service'].includes(op.kind))
      throw Error('Expected room, opening or service target.')
    const key = op.kind + ':' + op.target
    if (seen.has(key) || !base.has(key)) throw Error('Unknown or repeated target ' + op.target)
    seen.add(key)
    exact(
      op.changes,
      op.kind === 'room' ? dimensions : op.kind === 'service' ? ['elevation'] : openingFields,
    )
    if (
      !Object.keys(op.changes).length ||
      Object.values(op.changes).some(
        (n) =>
          !Number.isFinite(n) ||
          Math.abs(n) > 100000 ||
          Math.abs(n * 1000 - Math.round(n * 1000)) > 1e-7,
      )
    )
      throw Error('Supply dimensions in metres with millimetre precision.')
    if (op.kind === 'room') {
      const target = roomTarget(source, original.model, op.target)
      if (!target) throw Error('Expected a rectangular room.')
      edits.push(...roomEdits(target, op.changes))
    } else if (op.kind === 'service') {
      const span = declarations(source).find(
        (s) =>
          s.parent?.kind === 'floor' &&
          s.parent.name + '.' + s.name === op.target &&
          ['pipe', 'duct'].includes(s.kind),
      )
      if (!span) throw Error('Expected a service declaration.')
      const body = source.slice(span.start, span.end)
      const literal = /\belevation\s+(\d+(?:\.\d+)?)\s+(mm|cm|m)\s*}$/.exec(
        body.replace(/\/\/[^\n]*/g, (c) => ' '.repeat(c.length)),
      )
      if (!literal)
        throw Error('Service elevation must be a literal. Edit linked expressions in source.')
      const start = span.start + literal.index + literal[0].indexOf(literal[1]!)
      const scale = literal[2] === 'mm' ? 1 : literal[2] === 'cm' ? 10 : 1000
      edits.push({
        start,
        end: start + literal[1]!.length,
        text: String(Math.round(op.changes.elevation * 1000) / scale),
      })
    } else edits.push(...openingEdits(source, op.target, op.changes))
  }
  let candidate = source,
    limit = source.length
  for (const e of edits.sort((a, b) => b.start - a.start)) {
    if (e.end > limit) throw Error('Conflicting edits.')
    candidate = candidate.slice(0, e.start) + e.text + candidate.slice(e.end)
    limit = e.start
  }
  const result = compile(candidate)
  if (!result.success) return { success: false as const, diagnostics: result.diagnostics }
  const next = index(result.model)
  for (const op of ops) {
    const item = next.get(op.kind + ':' + op.target)
    if (
      !item ||
      Object.entries(op.changes).some(
        ([k, n]) =>
          Math.abs(Reflect.get(item.values, k) - n) > 1e-7 || !Object.hasOwn(item.values, k),
      )
    )
      throw Error('Cannot verify ' + op.target)
  }
  const clashes = findClashes(result.model)
  for (const op of ops)
    if (op.kind === 'service' && clashes.some((c) => c.service === op.target))
      throw Error('Proposed elevation still intersects structure.')
  for (const op of ops)
    if (
      op.kind === 'service' &&
      suggestElevation(result.model, op.target, 0) !== op.changes.elevation
    )
      throw Error('Proposed elevation conflicts with another element envelope.')
  const diff = compare(original.model, result.model)
  if (!diff.changed.length) throw Error('No model changes.')
  return {
    success: true as const,
    request,
    source: candidate,
    edits,
    model: result.model,
    diagnostics: result.diagnostics,
    ...diff,
  }
}

// A narrow offline command grammar makes the review flow testable without a provider.
export function localOperations(source: string, text: string, compile: Compiler): EditOperation[] {
  const resolve = /^resolve\s+(\w+\.\w+)$/i.exec(text)
  if (resolve) {
    const r = compile(source)
    if (!r.success) throw Error('Fix the source before resolving clashes.')
    const target = resolve[1]!
    const elevation = suggestElevation(r.model, target)
    if (elevation === null)
      throw Error('No clear elevation for this run. Revise the route in source.')
    return [{ kind: 'service', target, changes: { elevation } }]
  }
  const widen = /^widen\s+(\w+\.\w+)\s+to\s+(\d+(?:\.\d+)?)\s*m\.?$/i.exec(text)
  if (widen) return [{ kind: 'room', target: widen[1]!, changes: { width: Number(widen[2]) } }]
  const transfer =
    /^transfer\s+(\d+(?:\.\d+)?)\s*m[²2]\s+from\s+(\w+\.\w+)\s+to\s+(\w+\.\w+)\.?$/i.exec(text)
  if (!transfer)
    throw Error(
      'Use Widen or Transfer, paste a JSON request, or copy your request to an external AI.',
    )
  const r = compile(source)
  if (!r.success) throw Error('Fix the source before transferring area.')
  const [, amount, east, west] = transfer
  const a = roomTarget(source, r.model, west!),
    b = roomTarget(source, r.model, east!)
  if (
    !a ||
    !b ||
    a.floor !== b.floor ||
    a.values.y !== b.values.y ||
    a.values.depth !== b.values.depth ||
    Math.abs(a.values.x + a.values.width - b.values.x) > 1e-7
  )
    throw Error('Transfer requires two equal-depth rooms sharing a full edge, from east to west.')
  const step = Number(amount) / a.values.depth
  if (!Number.isFinite(step) || step <= 0 || Math.abs(step * 1000 - Math.round(step * 1000)) > 1e-7)
    throw Error('Choose a positive area giving a whole millimetre shift.')
  const ops: EditOperation[] = [
    { target: a.key, kind: 'room', changes: { width: a.values.width + step } },
    {
      target: b.key,
      kind: 'room',
      changes: { width: b.values.width - step, ...(b.slots.x ? { x: b.values.x + step } : {}) },
    },
  ]
  // A linked neighbour must move with the shared edge, without creating a gap.
  if (!b.slots.x && (b.anchor !== 'east' || b.floor + '.' + b.anchorRoom !== a.key))
    throw Error('The east room needs a writable origin or east anchor.')
  return ops
}
