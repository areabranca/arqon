import { declarations } from './source.js'
import type { Model, Result } from './model.js'

export const dimensions = ['width', 'depth', 'x', 'y'] as const
export type Dimension = (typeof dimensions)[number]
export type RoomValues = Record<Dimension, number>
export interface TextEdit {
  start: number
  end: number
  text: string
}
type Slot = { start: number; end: number; scale: number }
const scales = { m: 1, cm: 100, mm: 1000 }
const literal = /^(-?\s*(?:\d+(?:\.\d*)?|\.\d+))\s+(m|cm|mm)$/

// Only direct numeric literals are writable. A comment within a literal
// or an expression belongs to the author and is never replaced.
export function roomTarget(source: string, model: Model, key: string) {
  const floor = model.floors.find((f) => key.startsWith(f.name + '.'))
  const room = floor?.rooms.find((r) => key === floor.name + '.' + r.name)
  if (!floor || !room || room.kind !== 'room') return
  const span = declarations(source).find(
    (s) =>
      s.parent?.kind === 'floor' &&
      s.parent.name === floor.name &&
      s.name === room.name &&
      ['room', 'instance'].includes(s.kind),
  )
  if (!span) return
  const body = source.slice(span.start, span.end)
  const tokens = Array.from(
    body.matchAll(/\/\/[^\n]*|[(){}\[\],=+*/-]|[^\s(){}\[\],=+*/-]+/g),
  ).filter((t) => !t[0].startsWith('//'))
  const value = (i: number) => tokens[i]?.[0]
  let pos = tokens.findIndex((t) => t[0] === '{') + 1
  if (value(pos++) !== 'at') return
  const slots: Partial<Record<Dimension, Slot | 'inherit'>> = {}
  function capture(k: Dimension, from: number, to: number) {
    const first = tokens[from],
      last = tokens[to - 1]
    if (!first || !last || from >= to) return
    const end = last.index + last[0].length
    const m = literal.exec(body.slice(first.index, end))
    if (m)
      slots[k] = {
        start: span!.start + first.index,
        end: span!.start + end,
        scale: scales[m[2] as keyof typeof scales],
      }
  }
  function pair(a: Dimension, b: Dimension) {
    if (value(pos++) !== '(') return false
    let start = pos,
      depth = 0,
      second = false
    for (; pos < tokens.length; pos++) {
      const t = value(pos)
      if (t === '(') depth++
      if (t === ',' && !depth) {
        capture(a, start, pos)
        start = pos + 1
        second = true
      }
      if (t === ')' && depth-- === 0) {
        capture(b, start, pos)
        pos++
        return second
      }
    }
    return false
  }
  let anchor = '',
    anchorRoom = ''
  if (value(pos) === '(') {
    if (!pair('x', 'y')) return
  } else {
    anchor = value(pos) ?? ''
    anchorRoom = value(pos + 1) ?? ''
    pos += 2
  }
  if (span.kind === 'room') {
    if (value(pos++) !== 'size' || !pair('width', 'depth')) return
  } else {
    slots.width = 'inherit'
    slots.depth = 'inherit'
    while (pos < tokens.length - 1) {
      const field = value(pos++)
      if (field !== 'width' && field !== 'depth') return
      delete slots[field]
      const start = pos
      // An override can itself reference a binding named width or depth.
      while (pos < tokens.length - 1) {
        const t = value(pos)
        if (
          pos > start &&
          (t === 'width' || t === 'depth') &&
          !['+', '-', '*', '/', '('].includes(value(pos - 1)!)
        )
          break
        pos++
      }
      capture(field, start, pos)
    }
  }
  const { x, y, width, depth } = room
  return {
    source,
    key,
    floor: floor.name,
    values: { x, y, width, depth },
    slots,
    anchor,
    anchorRoom,
    insert: span.end - 1,
  }
}
export type RoomTarget = NonNullable<ReturnType<typeof roomTarget>>

export function roomEdits(target: RoomTarget, changes: Partial<RoomValues>) {
  const edits: TextEdit[] = []
  const additions: string[] = []
  const fields = Object.keys(changes)
  if (fields.some((k) => !dimensions.some((d) => d === k))) throw Error('Unknown room property')
  for (const field of dimensions) {
    if (!Object.hasOwn(changes, field)) continue
    const n = changes[field]!
    if (
      !Number.isFinite(n) ||
      Math.abs(n) > 100000 ||
      Math.abs(n * 1000 - Math.round(n * 1000)) > 1e-7
    )
      throw Error('Use whole millimetres within 100 km.')
    if ((field === 'width' || field === 'depth') && n <= 0)
      throw Error('Width and depth must be positive.')
    if (target.values[field] === n) continue
    const slot = target.slots[field]
    if (!slot) throw Error(field + ' is linked. Edit its expression in the source.')
    const mm = Math.round(n * 1000)
    if (slot === 'inherit') additions.push(field + ' ' + mm / 1000 + ' m')
    else {
      const old = target.source.slice(slot.start, slot.end)
      const suffix = old.match(/\s+(m|cm|mm)$/)![0]
      edits.push({
        start: slot.start,
        end: slot.end,
        text: String(mm / (1000 / slot.scale)) + suffix,
      })
    }
  }
  if (additions.length) {
    const pos = target.insert
    const prefix = target.source.slice(0, pos)
    const indent = prefix.match(/(\r?\n[ \t]*)$/)
    const text = indent
      ? '  ' + additions.join(' ') + indent[1]
      : (/\s$/.test(prefix) ? '' : ' ') + additions.join(' ') + ' '
    edits.push({ start: pos, end: pos, text })
  }
  return edits
}
export function proposeEdit(
  target: RoomTarget,
  changes: Partial<RoomValues>,
  compile: (s: string) => Result,
) {
  const edits = roomEdits(target, changes)
  let source = target.source
  for (const e of edits.sort((a, b) => b.start - a.start))
    source = source.slice(0, e.start) + e.text + source.slice(e.end)
  const result = compile(source)
  if (!result.success) {
    const d = result.diagnostics[0]!
    throw Error(d.code + ' · Line ' + d.line + ' · ' + d.message)
  }
  const room = result.model.floors
    .find((f) => f.name === target.floor)
    ?.rooms.find((r) => target.floor + '.' + r.name === target.key)
  if (
    !room ||
    dimensions.some((k) => Object.hasOwn(changes, k) && Math.abs(room[k] - changes[k]!) > 1e-7)
  )
    throw Error('The requested dimensions could not be verified.')
  return { source, edits, model: result.model }
}
