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
/** Compile one measured wall and all its fills as an atomic source insertion. */
export function proposeIFC(source: string, w: IFCWallCandidate, compile: (s: string) => Result) {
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
  const id = name(w.guid)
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
  const spans = declarations(source)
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
          ['stair', 'roof', 'beam', 'column', 'deck', 'pipe', 'duct'].includes(s.kind),
      )?.start ??
      target.end - 1,
    start = after ? anchor : source.slice(0, anchor).trimEnd().length,
    text =
      '\n    ' +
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
