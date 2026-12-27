import type { Form, Model, Result } from './model.js'
import { declarations } from './source.js'

export interface DimensionField {
  name: string
  mm: number
  start: number
  end: number
}
export type ParametricEdit =
  | { endpoint: 'start' | 'end'; x: number; y: number }
  | { field: string; mm: number }
  | {
      kind: 'door' | 'window'
      id: string
      center: number
      width: number
      height: number
      sill: number
      swing?: 'left' | 'right'
    }

function target(source: string, key: string) {
  const span = declarations(source).find(
    (s) => s.kind === 'form' && s.parent?.name + '.' + s.name === key,
  )
  if (!span) throw Error('Select a local form')
  return span
}
// Only expose literal dimensions. Never replace part of an expression.
export function editableDimensions(source: string, key: string) {
  const s = target(source, key),
    fields: DimensionField[] = []
  const text = source.slice(s.start, s.end).replace(/\/\/[^\n]*/g, (v) => ' '.repeat(v.length))
  const tokens = Array.from(text.matchAll(/[A-Za-z][A-Za-z0-9_]*|\d+(?:\.\d+)?|\S/g))
  let prefix = ''
  for (let i = 3; i < tokens.length; i++) {
    const name = tokens[i]![0]
    if (
      name === 'size' &&
      tokens[i + 1]?.[0] === '(' &&
      tokens[i + 4]?.[0] === ',' &&
      tokens[i + 7]?.[0] === ')'
    ) {
      for (const [offset, label] of [
        [2, 'size.x'],
        [5, 'size.y'],
      ] as const) {
        const n = tokens[i + offset]!,
          unit = tokens[i + offset + 1]!
        const start = s.start + n.index,
          end = s.start + unit.index + unit[0].length
        if (
          /^\d/.test(n[0]) &&
          ['m', 'mm', 'cm'].includes(unit[0]) &&
          !source.slice(start, end).includes('//')
        )
          fields.push({
            name: label,
            start,
            end,
            mm: Math.round(Number(n[0]) * (unit[0] === 'm' ? 1000 : unit[0] === 'cm' ? 10 : 1)),
          })
      }
    }
    if (name === 'opening') {
      prefix = tokens[++i]![0] + '.'
      continue
    }
    if (['join', 'trim', 'assembly'].includes(name)) {
      i += name === 'join' ? 2 : 1
      continue
    }
    if (
      ![
        'height',
        'rise',
        'eaves',
        'depth',
        'overhang',
        'gutter',
        'downpipe',
        'width',
        'sill',
        'frame',
        'bearing',
        'lintel',
        'radius',
        'thickness',
        ...(prefix ? ['at'] : []),
      ].includes(name)
    )
      continue
    const n = tokens[i + 1],
      unit = tokens[i + 2]
    if (
      !n ||
      !unit ||
      !/^\d/.test(n[0]) ||
      !['mm', 'cm', 'm'].includes(unit[0]) ||
      /^[+*/^-]$/.test(tokens[i + 3]?.[0] ?? '')
    )
      continue
    const start = s.start + n.index,
      end = s.start + unit.index + unit[0].length
    if (source.slice(start, end).includes('//')) continue
    fields.push({
      name: prefix + name,
      mm: Math.round(Number(n[0]) * (unit[0] === 'm' ? 1000 : unit[0] === 'cm' ? 10 : 1)),
      start,
      end,
    })
  }
  return fields
}

// Project the picked point onto the nearest segment of the compiled run.
export function openingCenter(form: Form, point: [number, number]) {
  const d = form.detailing
  if (!d?.chainage) throw Error('Choose a layered wall')
  const first = d.layers[0]!.stations,
    last = d.layers.at(-1)!.stations
  let best = Infinity,
    at = 0
  const mid = (i: number) =>
    [(first[i]![0] + last[i]![2]) / 2, (first[i]![1] + last[i]![3]) / 2] as const
  for (let i = 1; i < first.length; i++) {
    const [x, y] = mid(i - 1),
      [u, v] = mid(i),
      dx = u - x,
      dy = v - y
    const t = Math.max(
      0,
      Math.min(1, ((point[0] - x) * dx + (point[1] - y) * dy) / (dx * dx + dy * dy)),
    )
    const dist = Math.hypot(point[0] - x - t * dx, point[1] - y - t * dy)
    if (dist < best) {
      best = dist
      at = d.chainage[i - 1]! * (1 - t) + d.chainage[i]! * t
    }
  }
  return Math.round((at + (d.joins?.find((j) => j.side === 'start')?.setback ?? 0)) * 1000)
}
export function previewAuthoring(
  source: string,
  key: string,
  input: ParametricEdit,
  compile: (s: string) => Result,
) {
  const before = compile(source)
  if (!before.success) throw Error('Fix the source first')
  const form = (m: Model) =>
    m.floors.flatMap((f) => (f.forms ?? []).filter((g) => f.name + '.' + g.id === key))[0]
  const original = form(before.model)
  if (!original) throw Error('Missing form')
  let edit: { start: number; end: number; text: string }
  if ('endpoint' in input) {
    const point = wallEndpoints(source, key).find((p) => p.endpoint === input.endpoint)
    if (!original.detailing || !point || ![input.x, input.y].every(Number.isSafeInteger))
      throw Error('Expected a literal endpoint in whole millimetres')
    edit = { start: point.start, end: point.end, text: '(' + input.x + ' mm, ' + input.y + ' mm)' }
  } else if ('field' in input) {
    const field = editableDimensions(source, key).find((v) => v.name === input.field)
    if (!field || !Number.isSafeInteger(input.mm) || input.mm < 0)
      throw Error('Expected a literal dimension in whole millimetres')
    edit = { start: field.start, end: field.end, text: input.mm + ' mm' }
  } else {
    const { id, kind, width, height, sill, center, swing } = input
    if (
      !original.detailing ||
      !['door', 'window'].includes(kind) ||
      !/^[A-Za-z][A-Za-z0-9_]*$/.test(id) ||
      ![width, height, sill, center].every(Number.isSafeInteger) ||
      (swing !== undefined && (!['left', 'right'].includes(swing) || kind !== 'door'))
    )
      throw Error('Check opening type, name and dimensions')
    const end = target(source, key).end - 1
    const thickness = original.detailing.layers.reduce((n, l) => n + l.thickness, 0)
    const spec =
      'opening ' +
      id +
      ' at ' +
      (center - Math.round(width / 2)) +
      ' mm width ' +
      width +
      ' mm sill ' +
      sill +
      ' mm height ' +
      height +
      ' mm fill ' +
      kind +
      ' frame 60 mm depth ' +
      Math.min(80, Math.round(thickness * 1000)) +
      ' mm' +
      (swing ? ' swing ' + swing : '')
    edit = { start: end, end, text: '  ' + spec + '\n    ' }
  }
  const next = source.slice(0, edit.start) + edit.text + source.slice(edit.end)
  const r = compile(next)
  if (!r.success) throw Error(r.diagnostics[0]!.message)
  return { source, next, edit, model: r.model, deltaM3: form(r.model)!.volume - original.volume }
}

// Capture only complete literal pairs. Comments outside the pair and expressions
// on other vertices stay untouched when replacing one endpoint.
export function wallEndpoints(source: string, key: string) {
  const s = target(source, key)
  const text = source.slice(s.start, s.end).replace(/\/\/[^\n]*/g, (v) => ' '.repeat(v.length))
  const path = /\bwall\s+path\s*\[([^\]]+)\]/.exec(text)
  if (!path) return []
  const body = path[1]!,
    base = s.start + path.index + path[0].indexOf('[') + 1
  const number = '(-?\\s*\\d+(?:\\.\\d+)?)\\s*(mm|cm|m)'
  const pair = '\\(\\s*' + number + '\\s*,\\s*' + number + '\\s*\\)'
  return (['start', 'end'] as const).flatMap((endpoint) => {
    const m = new RegExp(endpoint === 'start' ? '^\\s*' + pair + '(?=\\s*,)' : pair + '\\s*$').exec(
      body,
    )
    if (!m) return []
    const start = base + m.index + m[0].indexOf('('),
      end = base + m.index + m[0].lastIndexOf(')') + 1
    if (source.slice(start, end).includes('//')) return []
    const mm = (i: number) =>
      Math.round(
        Number(m[i]!.replace(/\s/g, '')) * (m[i + 1] === 'm' ? 1000 : m[i + 1] === 'cm' ? 10 : 1),
      )
    return [{ endpoint, x: mm(1), y: mm(3), start, end }]
  })
}
