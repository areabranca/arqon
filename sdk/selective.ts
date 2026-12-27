import { declarations } from './source.js'
import type { Model, Result } from './model.js'

export interface IFCWallCandidate {
  guid: string
  level: number
  floorName?: string
  elevationMm?: number
  start: number[]
  end: number[]
  thickness: number
  height: number
  base: number
  volume: number
  cuts: {
    guid: string
    kind: string
    offset: number
    width: number
    height: number
    sill: number
    drift: number
  }[]
}
export function authoredIds(model: Model) {
  const ids = new Set<string>()
  for (const f of model.floors)
    for (const w of f.walls) {
      for (const entity of [w, ...w.openings]) {
        if (entity.ifcId) ids.add(entity.ifcId)
      }
    }
  for(const f of model.floors)for(const g of f.forms??[])if(g.ifcId)ids.add(g.ifcId)
  return ids
}
function length(x: number) {
  if (!Number.isSafeInteger(x)) throw Error('Expected integer millimetres')
  return x + ' mm'
}
function point(p: number[]) {
  if (p.length !== 2) throw Error('Invalid IFC point')
  return '(' + p.map(length).join(',') + ')'
}
function name(id: string) {
  if (!/^[0-3][a-zA-Z0-9_$]{21}$/.test(id)) throw Error('Invalid IFC GlobalId')
  return 'Ifc' + id.replaceAll('_', '_u').replaceAll('$', '_s')
}
// Only shorten generated local wall labels. The IFC identity stays complete.
function compactName(guid: string) {
  return 'IfcW' + name(guid).slice(-12)
}
function compactWall(text: string) {
  return text
    .replace(' { from (', '{from(')
    .replace(') to (', ')to(')
    .replace(') base ', ')base ')
    .replace('" }', '"}')
}
function wallLines(w: IFCWallCandidate, id = name(w.guid)) {
  const lines = [
    'wall ' +
      id +
      ' { from ' +
      point(w.start) +
      ' to ' +
      point(w.end) +
      ' base ' +
      length(w.base) +
      ' height ' +
      length(w.height) +
      ' thickness ' +
      length(w.thickness) +
      ' ifc "' +
      w.guid +
      '" }',
  ]
  for (const o of w.cuts) {
    if (!['door', 'window'].includes(o.kind) || (o.kind === 'door' && o.sill !== 0))
      throw Error('Invalid IFC fill')
    lines.push(
      o.kind +
        ' ' +
        name(o.guid) +
        ' { host ' +
        id +
        ' offset ' +
        length(o.offset) +
        ' width ' +
        length(o.width) +
        ' height ' +
        length(o.height) +
        (o.kind === 'window' ? ' sill ' + length(o.sill) : '') +
        ' ifc "' +
        o.guid +
        '" }',
    )
  }
  return lines
}
/** Compile one measured wall and all its fills as an atomic source insertion. */
export function proposeIFC(
  source: string,
  w: IFCWallCandidate,
  compile: (s: string) => Result,
  compact = false,
) {
  const original = compile(source)
  if (!original.success) throw Error('Fix the current project first')
  const floor = w.floorName ?? 'L' + w.level
  const f = original.model.floors.find((f) => f.name === floor)
  if (
    !Number.isSafeInteger(w.level) ||
    !f?.construction ||
    Math.round(f.elevation * 1000) !== (w.elevationMm ?? w.level * 3000)
  )
    throw Error('Expected a matching explicit storey')
  const taken = authoredIds(original.model)
  const entities = [w, ...w.cuts]
  if (entities.some((e) => taken.has(e.guid))) throw Error('This host or fill is already authored')
  const spans = declarations(source)
  const short = compactName(w.guid)
  const id =
    compact && !spans.some((s) => s.parent?.name === floor && s.name === short)
      ? short
      : name(w.guid)
  const lines = wallLines(w, id)
  if (compact) lines[0] = compactWall(lines[0]!)
  const target = spans.find((s) => s.kind === 'floor' && s.name === floor)!
  const after = spans
    .filter(
      (s) =>
        s.parent === target && ['room', 'pool', 'terrace', 'instance', 'wall'].includes(s.kind),
    )
    .at(-1)
  const anchor =
      after?.end ??
      spans.find(
        (s) =>
          s.parent === target &&
          [
            'form', 'stair',
            'roof',
            'beam',
            'column',
            'deck',
            'pipe',
            'duct',
            'box',
            'point',
            'ceiling',
            'underfloor',
            'tiling',
            'shutter',
            'sill',
          ].includes(s.kind),
      )?.start ??
      target.end - 1,
    start = after ? anchor : source.slice(0, anchor).trimEnd().length,
    text =
      (compact ? '\n  ' : '\n    ') +
      lines.join('\n    ') +
      (!after && !source.slice(start, anchor).includes('\n') ? '\n  ' : '')
  const next = source.slice(0, start) + text + source.slice(start)
  const result = compile(next)
  if (!result.success) throw Error(result.diagnostics[0]!.message)
  const updated = result.model.floors.find((row) => row.name === floor)!
  const wall = updated.walls.find((row) => row.ifcId === w.guid)!
  const actual = wall.netArea * wall.thickness
  if (
    !Number.isFinite(w.volume) ||
    Math.abs(actual - w.volume) > 1e-6 ||
    f.walls.some((old) => {
      const current = updated.walls.find((row) => row.id === old.id)!
      return (
        Math.abs(old.netArea - current.netArea) > 1e-6 ||
        String(old.mitre) !== String(current.mitre)
      )
    })
  )
    throw Error('Wall junction changes measured quantities. Review geometry first.')
  return {
    source,
    next,
    edit: { start, end: start, text },
    key: floor + '.' + id,
    model: result.model,
    volumeM3: actual,
    areaM2: wall.netArea,
  }
}

/** Quantities relative to the millimetre reference, matched by IFC GlobalId. */
export function compareAuthored(model: Model, catalog: IFCWallCandidate[]) {
  const refs = new Map(catalog.map((w) => [w.guid, w]))
  const rows = model.floors.flatMap((f) =>
    f.walls.flatMap((w) => {
      if (!w.ifcId) return []
      const ref = refs.get(w.ifcId)
      const volumeM3 = w.thickness * w.netArea
      const missing =
        ref?.cuts
          .filter((c) => !w.openings.some((o) => o.ifcId === c.guid && o.kind === c.kind))
          .map((c) => c.guid) ?? []
      const openings = w.openings.map((o) => {
        const cut = ref?.cuts.find((c) => c.guid === o.ifcId && c.kind === o.kind)
        const areaM2 = o.width * o.height
        return {
          guid: o.ifcId ?? null,
          kind: o.kind,
          areaM2,
          deltaM2: cut ? Number((areaM2 - (cut.width * cut.height) / 1e6).toFixed(9)) : null,
        }
      })
      return [
        {
          guid: w.ifcId,
          key: f.name + '.' + w.id,
          referenceM3: ref?.volume ?? null,
          volumeM3,
          deltaM3: ref ? Number((volumeM3 - ref.volume).toFixed(9)) : null,
          missing,
          openings,
        },
      ]
    }),
  )
  return { building: model.building, rows, volumeM3: rows.reduce((s, r) => s + r.volumeM3, 0) }
}

type Compiler = (s: string) => Result

/** Replace generated dimensions only. Local assemblies, notes and additional fills require manual review. */
export function resolveIFC(source: string, w: IFCWallCandidate, compile: Compiler) {
  const before = compile(source)
  if (!before.success) throw Error('Fix the current project first')
  const f = before.model.floors[w.level],
    old = f?.walls.find((v) => v.ifcId === w.guid)
  if (
    !f ||
    !old ||
    f.name !== w.floorName ||
    Math.round(f.elevation * 1000) !== w.elevationMm ||
    (old.id !== name(w.guid) && old.id !== compactName(w.guid)) ||
    old.assembly ||
    old.openings.length !== w.cuts.length ||
    old.openings.some(
      (o) =>
        !o.ifcId ||
        o.id !== name(o.ifcId) ||
        o.family ||
        o.frame != null ||
        o.swing ||
        !w.cuts.some((c) => c.guid === o.ifcId && c.kind === o.kind),
    )
  )
    throw Error('Host, fill set or detailing changed. Keep local and review manually.')
  const spans = declarations(source)
  const edits = wallLines(w, old.id)
    .map((text, i) => {
      const guid = i ? w.cuts[i - 1]!.guid : w.guid
      const span = spans.find(
        (s) =>
          s.parent?.kind === 'floor' &&
          s.parent.name === f.name &&
          s.name === (i ? name(guid) : old.id) &&
          s.kind === (i ? w.cuts[i - 1]!.kind : 'wall'),
      )
      if (!span) throw Error('Missing generated declaration')
      if (!i && source.slice(span.start, span.end).includes('{from(')) text = compactWall(text)
      const layout = (s: string) => s.replace(/-?\d+ mm/g, '#').replace(/\s+/g, ' ')
      if (layout(source.slice(span.start, span.end)) !== layout(text))
        throw Error('Custom declaration requires manual review')
      return { start: span.start, end: span.end, text }
    })
    .sort((a, b) => b.start - a.start)
  let next = source
  for (const e of edits) next = next.slice(0, e.start) + e.text + next.slice(e.end)
  const after = compile(next)
  if (!after.success) throw Error(after.diagnostics[0]!.message)
  const walls = after.model.floors[w.level]!.walls,
    updated = walls.find((v) => v.ifcId === w.guid)!
  const volumeM3 = updated.netArea * updated.thickness
  if (
    !Number.isFinite(w.volume) ||
    Math.abs(volumeM3 - w.volume) > 1e-6 ||
    f.walls.some((v, i) => v !== old && JSON.stringify(v) !== JSON.stringify(walls[i]))
  )
    throw Error('Revision changes wall junctions or measured volume')
  return { source, next, volumeM3, model: after.model }
}

/** Reserve clearance only on generated reference storeys with no dependents. */
export function proposeClearance(
  source: string,
  w: IFCWallCandidate,
  compile: Compiler,
  compact = false,
) {
  const before = compile(source)
  if (!before.success) throw Error('Fix the current project first')
  const f = before.model.floors[w.level],
    lower = before.model.floors[w.level - 1]
  if (!f || !lower || w.base >= 0) throw Error('No lower storey to adjust')
  const height = Math.round((f.elevation - lower.elevation) * 1000) + w.base
  const old = Math.round(lower.height * 1000)
  const span = declarations(source).find((s) => s.kind === 'floor' && s.name === lower.name)!
  const text = source.slice(span.start, span.end)
  const token = 'height ' + old + ' mm construction explicit reference'
  if (
    height <= 0 ||
    height >= old ||
    !text.startsWith(
      'floor ' + lower.name + ' { elevation ' + Math.round(lower.elevation * 1000) + ' mm ' + token,
    ) ||
    lower.rooms.length ||
    lower.members?.length ||
    lower.ceilings?.length ||
    lower.underfloor?.length ||
    lower.tiling?.length ||
    lower.shutters?.length ||
    lower.sills?.length ||
    lower.slats?.length ||
    lower.stair ||
    lower.construction?.boundary.length ||
    lower.extraSlabs?.length ||
    lower.roofThickness ||
    f.stair
  )
    throw Error('Review preceding floor manually')
  const offset = span.start + text.indexOf(token) + 7
  const adjusted = source.slice(0, offset) + height + source.slice(offset + String(old).length)
  const result = proposeIFC(adjusted, w, compile, compact)
  if (JSON.stringify(result.model.floors[w.level - 1]!.walls) !== JSON.stringify(lower.walls))
    throw Error('Would alter preceding walls')
  return {
    ...result,
    source,
    wallText: result.edit.text,
    edit: { start: 0, end: source.length, text: result.next },
    lower: lower.name,
    old,
    height,
  }
}

export function proposeBatch(source: string, selection: IFCWallCandidate[], compile: Compiler) {
  if (!selection.length || selection.length > 20) throw Error('Select 1–20 walls')
  let next = source,
    volumeM3 = 0
  const rows = selection.map((w) => {
    const change = proposeIFC(next, w, compile)
    next = change.next
    volumeM3 += change.volumeM3
    return { guid: w.guid, key: change.key, text: change.edit.text, volumeM3: change.volumeM3 }
  })
  return { source, next, rows, volumeM3 }
}
