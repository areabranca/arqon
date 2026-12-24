import type { Model } from '../sdk/model.js'

export interface Span {
  start: number
  end: number
  name: string
  kind: string
  parent?: Span
  template?: string
}
export interface Entry {
  key: string
  kind: string
  name: string
  floor: string
  source?: Span | undefined
  definition?: Span | undefined
  facts: Record<string, string>
}
const number = (n: number, u = 'm') => Number(n.toFixed(3)) + ' ' + u

// Index the validated source only. Keep character offsets (including comments)
// in Monaco's UTF-16 coordinate space. Geometry stays owned by the compiler.
export function declarations(text: string) {
  const tokens = Array.from(
    text.matchAll(/\/\/[^\n]*|"[^"\n]*"|[A-Za-z][A-Za-z0-9_]*|[{}]|[^\s]/g),
  ).filter((t) => !t[0].startsWith('//'))
  const spans: Span[] = []
  const stack: (Span | undefined)[] = []
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!
    if (t[0] === '}') {
      const span = stack.pop()
      if (span) span.end = t.index + 1
    } else if (t[0] === '{') {
      const instance = tokens[i - 4]?.[0] === 'instance' && tokens[i - 2]?.[0] === 'of'
      const first = tokens[i - (instance ? 4 : 2)]
      const kind = first?.[0] ?? ''
      if (
        !first ||
        ![
          'building',
          'floor',
          'component',
          'instance',
          'room',
          'terrace',
          'pool',
          'wall',
          'door',
          'window',
          'stair',
        ].includes(kind)
      ) {
        stack.push(undefined)
        continue
      }
      const parent = stack.at(-1)
      const span: Span = {
        kind,
        name: tokens[i - (instance ? 3 : 1)]![0],
        start: first.index,
        end: text.length,
        ...(parent ? { parent } : {}),
        ...(instance ? { template: tokens[i - 1]![0] } : {}),
      }
      stack.push(span)
      spans.push(span)
    } else if (t[0] === 'roof' && tokens[i + 1]?.[0] === 'flat') {
      const parent = stack.at(-1)
      if (parent?.kind === 'floor')
        spans.push({
          parent,
          kind: 'roof',
          name: '@roof',
          start: t.index,
          end: text.indexOf('}', t.index),
        })
    }
  }
  return spans
}
export function indexProject(text: string, model: Model) {
  const spans = declarations(text)
  const components = spans.filter((s) => s.kind === 'component')
  const entries: Entry[] = []
  for (const floor of model.floors) {
    const local = spans.filter((s) => s.parent?.kind === 'floor' && s.parent.name === floor.name)
    const add = (name: string, kind: string, facts: Entry['facts'], fallback?: string) => {
      const explicit = local.find((s) => s.name === name)
      const source = explicit ?? local.find((s) => s.name === fallback)
      const template = components.find((c) => c.name === source?.template)
      const definition =
        template &&
        (spans.find((s) => s.parent === template && source?.name + '_' + s.name === name) ??
          template)
      entries.push({
        name,
        kind,
        floor: floor.name,
        key: floor.name + '.' + name,
        source,
        definition,
        facts,
      })
    }
    for (const r of floor.rooms)
      add(r.name, r.kind, {
        Width: number(r.width),
        Depth: number(r.depth),
        Area: number(r.area, 'm²'),
        Perimeter: number(r.perimeter),
        Finish: r.finish ?? '—',
        Ceiling: r.ceiling ?? '—',
      })
    for (const w of floor.walls) {
      const owners = w.sides.map((s) => s.split('.')[0]!)
      const owner = owners.find((n) => w.id.startsWith(n + '_')) ?? owners[0]
      add(
        w.id,
        'wall',
        {
          Length: number(w.end - w.start),
          Height: number(w.height),
          Thickness: number(w.thickness * 1000, 'mm'),
          'Net area': number(w.netArea, 'm²'),
          Assembly: w.assembly ?? '—',
        },
        owner,
      )
      for (const o of w.openings)
        add(
          o.id,
          o.kind,
          {
            Host: w.id,
            Width: number(o.width),
            Height: number(o.height),
            Offset: number(o.offset),
            ...(o.kind === 'door' ? { Swing: o.swing ?? '—' } : { Sill: number(o.sill) }),
          },
          owner,
        )
    }
    if (floor.stair)
      add(floor.stair.id, 'stair', {
        Steps: String(floor.stair.steps),
        Rise: number(floor.stair.rise),
        Width: number(floor.stair.width),
      })
    if (floor.roofThickness)
      add('@roof', 'roof', {
        Thickness: number(floor.roofThickness * 1000, 'mm'),
        Area: number(
          floor.rooms.reduce((n, r) => n + (r.kind === 'room' ? r.area : 0), 0),
          'm²',
        ),
      })
  }
  return { entries, components }
}
export function atOffset(entries: Entry[], offset: number, preferred?: string) {
  const contains = (s?: Span) => s && s.start <= offset && offset < s.end
  const matches = entries.filter((e) => contains(e.source) || contains(e.definition))
  const local = matches.filter(
    (e) => e.definition && e.definition.kind !== 'component' && contains(e.definition),
  )
  const choices = local.length ? local : matches
  return (
    choices.find((e) => e.key === preferred) ??
    choices.find((e) => e.source?.kind === 'instance' && e.name === e.source.name) ??
    choices[0]
  )
}

export function placement(text: string, model: Model, component: string, floorName: string) {
  const spans = declarations(text)
  const floor = model.floors.find((f) => f.name === floorName)!
  const target = spans.find((s) => s.kind === 'floor' && s.name === floorName)!
  const rooms = spans.filter(
    (s) => s.parent === target && ['room', 'pool', 'terrace', 'instance'].includes(s.kind),
  )
  const last = rooms.at(-1)
  const first = spans.find((s) => s.parent === target)
  const start = last?.end ?? first?.start ?? target.end - 1
  let i = 1
  while (spans.some((s) => s.name === component + i)) i++
  const x = Math.ceil(Math.max(0, ...floor.rooms.map((r) => r.x + r.width)) + 1)
  const existing = spans.some((s) => s.kind === 'component' && s.name === component)
  const edits = [
    {
      start,
      text:
        '\n    instance ' + component + i + ' of ' + component + ' { at (' + x + ' m, 0 m) }\n    ',
    },
  ]
  if (!existing) {
    const pos = spans.find((s) => s.kind === 'floor')!.start
    edits.push({
      start: pos,
      text:
        'component ' +
        component +
        ' {\n    size (4 m, 3 m)\n    door Entry { side south offset 0.4 m width 900 mm height 2.1 m swing left }\n  }\n\n  ',
    })
  }
  return { key: floorName + '.' + component + i, edits }
}
