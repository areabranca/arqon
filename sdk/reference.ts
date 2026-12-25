import type { Model } from './model.js'
import type { IFCWallCandidate } from './selective.js'

export interface ReferenceLevel {
  id: string
  name: string
  elevationMm: number
}
export interface ReferenceProduct {
  id: string
  kind: string
  storey: string
  signature: string
}
export interface ReferenceSnapshot {
  digest: string
  schema: string
  levels: ReferenceLevel[]
  products: ReferenceProduct[]
}
export interface Alignment {
  x: number
  y: number
  z: number
  rotation: 0 | 90 | 180 | 270
}
export const origin: Readonly<Alignment> = Object.freeze({ x: 0, y: 0, z: 0, rotation: 0 })
export function alignment(value: Alignment = origin): Alignment {
  if (
    !value ||
    ![0, 90, 180, 270].includes(value.rotation) ||
    ![value.x, value.y, value.z].every((n) => Number.isSafeInteger(n) && Math.abs(n) <= 1e9)
  )
    throw Error('Expected whole millimetres and a quarter turn')
  const { x, y, z, rotation } = value
  return { x, y, z, rotation }
}
export function alignXY(x: number, y: number, a: Alignment): [number, number] {
  switch (a.rotation) {
    case 0:
      return [x + a.x, y + a.y]
    case 90:
      return [-y + a.x, x + a.y]
    case 180:
      return [-x + a.x, -y + a.y]
    case 270:
      return [y + a.x, -x + a.y]
    default:
      throw Error('Unsupported rotation')
  }
}
export function alignReference<T extends ReferenceSnapshot & { catalog: IFCWallCandidate[] }>(
  ref: T,
  value: Alignment = origin,
) {
  const a = alignment(value)
  if (!a.x && !a.y && !a.z && !a.rotation) return ref
  const point = (p: number[]) => alignXY(p[0]!, p[1]!, a)
  return {
    ...ref,
    levels: ref.levels.map((l) => ({ ...l, elevationMm: l.elevationMm + a.z })),
    catalog: ref.catalog.map((w) => ({ ...w, start: point(w.start), end: point(w.end) })),
    products: ref.products.map((p) => ({ ...p, signature: p.signature + JSON.stringify(a) })),
  }
}
export interface ReferenceLink {
  alignment?: Alignment
  digest: string
  mapping: string[]
}
const marker = /^[ \t]*\/\/[ \t]*@ifcReference[ \t]+([^\r\n]+)$/gm

export function readReference(source: string): ReferenceLink | null {
  const lines = Array.from(source.matchAll(marker))
  if (!lines.length) return null
  if (lines.length !== 1) throw Error('Multiple IFC references')
  const link = JSON.parse(lines[0]![1]!)
  if (
    typeof link?.digest !== 'string' ||
    !/^[a-f0-9]{64}$/.test(link?.digest) ||
    !Array.isArray(link.mapping) ||
    !link.mapping.length ||
    link.mapping.some(
      (n: unknown) => typeof n !== 'string' || !/^[A-Za-z][A-Za-z0-9_]*$/.test(n),
    ) ||
    new Set(link.mapping).size !== link.mapping.length
  )
    throw Error('Invalid IFC reference link')
  return {
    digest: link.digest,
    mapping: link.mapping,
    ...(link.alignment === undefined ? {} : { alignment: alignment(link.alignment) }),
  }
}
export function attachReference(source: string, link: ReferenceLink) {
  const line = '// @ifcReference ' + JSON.stringify(link)
  const next = readReference(source)
    ? source.replace(marker, () => line)
    : source.trimEnd() + '\n' + line + '\n'
  readReference(next)
  return next
}
export function referenceDraft(levels: ReferenceLevel[]) {
  if (!levels.length) throw Error('No IFC levels')
  const floors = levels.map((level, i) => {
    const elevation = level.elevationMm
    const h = i + 1 < levels.length ? levels[i + 1]!.elevationMm - elevation : 3000
    if (!Number.isSafeInteger(h) || h <= 0 || !Number.isSafeInteger(elevation))
      throw Error('Expected distinct increasing storey elevations')
    return (
      '  floor L' +
      i +
      ' { elevation ' +
      elevation +
      ' mm height ' +
      h +
      ' mm construction explicit reference\n  }'
    )
  })
  return '// @arqon 1\nbuilding Imported {\n' + floors.join('\n') + '\n}\n'
}
export function mapReference(model: Model, levels: ReferenceLevel[], mapping: string[]) {
  if (mapping.length !== levels.length || new Set(mapping).size !== levels.length)
    throw Error('Map each storey once')
  return levels.map((level, i) => {
    const index = model.floors.findIndex((f) => f.name === mapping[i])
    const floor = model.floors[index]
    if (!floor?.construction || Math.round(floor.elevation * 1000) !== level.elevationMm)
      throw Error('Storey mapping requires explicit floors at matching elevations')
    return index
  })
}
export function mapCandidates(
  model: Model,
  levels: ReferenceLevel[],
  mapping: string[],
  catalog: IFCWallCandidate[],
) {
  const destinations = mapReference(model, levels, mapping)
  return catalog.map((w) => ({
    ...w,
    level: destinations[w.level]!,
    floorName: mapping[w.level]!,
    elevationMm: levels[w.level]!.elevationMm,
  }))
}
export function compareReferences(
  before: ReferenceSnapshot,
  after: ReferenceSnapshot,
  authored = new Set<string>(),
) {
  const a = new Map(before.products.map((p) => [p.id, p])),
    b = new Map(after.products.map((p) => [p.id, p]))
  if (a.size !== before.products.length || b.size !== after.products.length)
    throw Error('Duplicate IFC GlobalId')
  const added: string[] = [],
    removed: string[] = [],
    changed: string[] = []
  for (const [id, p] of a) {
    const next = b.get(id)
    if (!next) removed.push(id)
    else if (p.kind !== next.kind || p.storey !== next.storey || p.signature !== next.signature)
      changed.push(id)
  }
  for (const id of b.keys()) if (!a.has(id)) added.push(id)
  return {
    before: before.digest,
    after: after.digest,
    added,
    removed,
    changed,
    unchanged: a.size - removed.length - changed.length,
    conflicts: [...changed, ...removed, ...added].filter((id) => authored.has(id)),
  }
}
