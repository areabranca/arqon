import type { Floor, Room, Tiling } from '../sdk/model.js'
import { declarations } from '../sdk/source.js'
import type { TextEdit } from '../sdk/room-edit.js'
import { roomSurfaces, reversedElevation } from '../sdk/surfaces.js'
import { defaultPattern, surfaceKey, type TilePattern } from '../sdk/tile-layout.js'
import { nameEdits } from './element-names.js'
import { patternEdits, tilePatterns } from './tile-patterns.js'

export interface Zone {
  original?: Tiling
  id: string
  material: string
  left: number
  base: number
  width: number
  height: number
}
const mm = (v: number) => Math.round(v * 1000)
export function elevation(floor: Floor, room: Room, index: number) {
  const edge = roomSurfaces(floor, room).edges[index]!
  const width = mm(edge.length)
  const reverse = reversedElevation(room)
  const holes = edge.openings.map((o) => ({
    left: mm(reverse ? edge.length - o.end : o.start),
    right: mm(reverse ? edge.length - o.start : o.end),
    bottom: mm(o.bottom),
    top: mm(o.top),
  }))
  const zones: Zone[] = (floor.tiling ?? [])
    .filter((t) => t.room === room.name && t.edges.includes(index))
    .map((t) => ({
      original: t,
      id: t.id,
      material: t.material,
      left: mm(t.offset ?? 0),
      width: t.width == null ? width - mm(t.offset ?? 0) : mm(t.width),
      base: mm(t.base),
      height: mm(t.height),
    }))
  return { floor, room, index, width, height: mm(floor.height), holes, zones }
}
export type Elevation = ReturnType<typeof elevation>

/** Move a complete shared edge, keeping the outer rectangle unchanged. */
export function zoneDividers(zones: Zone[], current: number) {
  const result = []
  for (let k = 0; k < zones.length; k++)
    for (const [i, j] of [
      [current, k],
      [k, current],
    ] as const) {
      if (i === j) continue
      const a = zones[i]!,
        b = zones[j]!
      const across = a.left + a.width === b.left && a.base === b.base && a.height === b.height
      const above = a.base + a.height === b.base && a.left === b.left && a.width === b.width
      if (!across && !above) continue
      const start = across ? 'left' : 'base'
      const span = across ? 'width' : 'height'
      const min = a[start] + 1
      const max = b[start] + b[span] - 1
      const move = (position: number) => {
        const value = Math.min(max, Math.max(min, Math.round(position)))
        const next = zones.slice()
        next[i] = { ...a, [span]: value - a[start] }
        next[j] = { ...b, [start]: value, [span]: max + 1 - value }
        return next
      }
      result.push({ key: i + '-' + j, across, min, max, position: b[start], move })
    }
  return result
}

export function zoneConflict(wall: Elevation, zones: Zone[]) {
  for (const [i, z] of zones.entries()) {
    if (
      ![z.left, z.base, z.width, z.height].every(Number.isSafeInteger) ||
      z.left < 0 ||
      z.base < 0 ||
      z.width <= 0 ||
      z.height <= 0 ||
      z.left + z.width > wall.width ||
      z.base + z.height > wall.height
    )
      return 'bounds'
    if (
      zones
        .slice(0, i)
        .some(
          (q) =>
            q.left < z.left + z.width &&
            z.left < q.left + q.width &&
            q.base < z.base + z.height &&
            z.base < q.base + q.height,
        )
    )
      return 'overlap'
  }
}

export function sameZone(a: Zone, b: Zone) {
  return (
    a.id === b.id &&
    a.material === b.material &&
    a.left === b.left &&
    a.base === b.base &&
    a.width === b.width &&
    a.height === b.height
  )
}

// Only the selected side is edited. Shared declarations keep their ID and
// dimensions on the other sides. All new identifiers come from the author.
export function zoneEdits(source: string, wall: Elevation, zones: Zone[]): TextEdit[] {
  const { floor, room, index } = wall
  const spans = declarations(source)
  const owner = spans.find((s) => s.kind === 'floor' && s.name === floor.name)
  const children = spans.filter((s) => s.parent === owner)
  const host = children.find((s) => s.kind === 'room' && s.name === room.name)
  if (!owner || !host) throw Error('source')
  const polygon = /\{\s*boundary\b/.test(
    source.slice(host.start, host.end).replace(/\/\/[^\n]*/g, ''),
  )
  const side = (i: number) => (polygon ? 'edge' + (i + 1) : ['south', 'east', 'north', 'west'][i]!)
  if (zoneConflict(wall, zones)) throw Error('geometry')
  const edits: TextEdit[] = []
  const patterns = tilePatterns(source)
  const changes = new Map<string, TilePattern>()
  const key = (id: string) => surfaceKey(floor.name + '.' + id, index)
  const fresh: string[] = []
  const ids = new Set<string>()
  const range = (z: Zone) =>
    [
      z.left ? 'offset ' + z.left + ' mm' : '',
      z.left + z.width === wall.width ? '' : 'width ' + z.width + ' mm',
      z.base ? 'base ' + z.base + ' mm' : '',
      z.base + z.height === wall.height ? '' : 'height ' + z.height + ' mm',
    ]
      .filter(Boolean)
      .join(' ')
  for (const z of zones) {
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(z.id) || ids.has(z.id)) throw Error('id')
    ids.add(z.id)
    const old = wall.zones.find((q) => q.original === z.original)
    if (old && sameZone(old, z)) continue
    if (z.original?.edges.length === 1) {
      if (z.id !== z.original.id) throw Error('id')
    } else {
      if (floor.tiling?.some((t) => t.id === z.id)) throw Error('id')
      fresh.push(
        [
          'tiling',
          z.id,
          '{ room',
          room.name,
          'side',
          side(index),
          range(z),
          'material',
          z.material,
          '}',
        ]
          .filter(Boolean)
          .join(' '),
      )
    }
    const p = z.original && patterns.get(key(z.original.id))
    if (p)
      changes.set(key(z.id), {
        ...p,
        xMm: p.xMm > z.width ? 0 : p.xMm,
        yMm: p.yMm > z.height ? 0 : p.yMm,
      })
  }
  for (const old of wall.zones) {
    const t = old.original!
    const z = zones.find((q) => q.original === t)
    if (z && sameZone(old, z)) continue
    const span = children.find((s) => s.kind === 'tiling' && s.name === t.id)
    if (!span) throw Error('source')
    const body = source.slice(span.start, span.end)
    const tokens = Array.from(
      body.matchAll(/\/\/[^\n]*|[A-Za-z][A-Za-z0-9_]*|[{}\[\],]|[^\s]/g),
    ).filter((m) => !m[0].startsWith('//'))
    const replace = (start: number, end: number, text: string) => {
      if (body.slice(start, end).includes('//')) throw Error('source')
      edits.push({ start: span.start + start, end: span.start + end, text })
    }
    // tiling ID { room ID [side ...] [offset ...] ... material ID }
    let field = 5
    if (tokens[field]?.[0] === 'side') {
      field = tokens[field + 1]?.[0] === '[' ? tokens.findIndex((t) => t[0] === ']') + 1 : field + 2
    }
    if (t.edges.length > 1) {
      const remaining = t.edges.filter((i) => i !== index).map(side)
      const list = remaining.length === 1 ? remaining[0] : '[' + remaining.join(', ') + ']'
      replace(tokens[5]!.index, tokens[field]!.index, 'side ' + list + ' ')
    } else if (z) {
      if (
        z.left !== old.left ||
        z.width !== old.width ||
        z.base !== old.base ||
        z.height !== old.height
      ) {
        const original = body.slice(tokens[field]!.index, tokens.at(-3)!.index)
        // Do not silently flatten dimensional expressions or comments.
        if (
          original.replace(/\b(offset|width|base|height)\s+\d+(?:\.\d+)?\s*(mm|cm|m)\b/g, '').trim()
        )
          throw Error('source')
        replace(tokens[field]!.index, tokens.at(-3)!.index, range(z) ? range(z) + ' ' : '')
      }
      if (z.material !== old.material)
        replace(tokens.at(-2)!.index, tokens.at(-2)!.index + t.material.length, z.material)
    } else {
      replace(0, body.length, '')
      edits.push(...nameEdits(source, floor.name + '.' + old.id, ''))
    }
    if (!z || z.id !== old.id) changes.set(key(old.id), defaultPattern)
  }
  if (fresh.length) {
    const at = children.find((s) => s.kind === 'roof' || s.kind === 'form')?.start ?? owner.end - 1
    const nl = source.includes('\r\n') ? '\r\n' : '\n'
    const line = source.lastIndexOf('\n', at - 1) + 1
    const indent = source.slice(line, at).match(/^[ \t]*/)?.[0] ?? ''
    const tab = indent + (at === owner.end - 1 ? '  ' : '')
    const start = line + indent.length === at ? line : at
    const text = tab + fresh.join(nl + tab) + nl
    edits.push({ start, end: start, text: start === line ? text : nl + text + indent })
  }
  return [...edits, ...patternEdits(source, changes)].sort((a, b) => a.start - b.start)
}
