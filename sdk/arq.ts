import type { Diagnostic, Model, Result } from './model.js'

export interface ArqIds {
  floors: string[]
  rooms: string[]
  walls: string[]
  doors: string[]
  windows: string[]
  members: string[]
  stairs: string[]
}

export interface ArqModule {
  source: string
  stale: boolean
  diagnostics: Diagnostic[]
  model: Model
  ids: ArqIds
}

export function idsFromModel(model: Model): ArqIds {
  const floors: string[] = []
  const rooms: string[] = []
  const walls: string[] = []
  const doors: string[] = []
  const windows: string[] = []
  const members: string[] = []
  const stairs: string[] = []
  for (const floor of model.floors) {
    floors.push(floor.name)
    for (const m of [
      ...(floor.members ?? []),
      ...(floor.ceilings ?? []),
      ...(floor.underfloor ?? []),
      ...(floor.tiling ?? []),
      ...(floor.shutters ?? []),
      ...(floor.sills ?? []),
      ...(floor.slats ?? []),
    ])
      members.push(floor.name + '.' + m.id)
    for (const room of floor.rooms) rooms.push(floor.name + '.' + room.name)
    for (const wall of floor.walls) {
      walls.push(floor.name + '.' + wall.id)
      for (const opening of wall.openings) {
        const id = floor.name + '.' + opening.id
        if (opening.kind === 'door') doors.push(id)
        else windows.push(id)
      }
    }
    if (floor.stair) stairs.push(floor.name + '.' + floor.stair.id)
  }
  return { floors, rooms, walls, doors, windows, stairs, members }
}

function union(ids: string[]) {
  return ids.length ? ids.map((id) => JSON.stringify(id)).join(' | ') : 'never'
}

export function declarationsFor(ids: ArqIds): string {
  return `// Generated from the compiled .arq module. Do not edit by hand.
import type { Diagnostic, Model, Project, Room, Wall } from '@areabranca/arqon/project'

export type FloorId = ${union(ids.floors)}
export type RoomId = ${union(ids.rooms)}
export type WallId = ${union(ids.walls)}
export type DoorId = ${union(ids.doors)}
export type WindowId = ${union(ids.windows)}
export type MemberId = ${union(ids.members)}
export type StairId = ${union(ids.stairs)}

export interface Ids {
  floors: readonly FloorId[]
  rooms: readonly RoomId[]
  walls: readonly WallId[]
  doors: readonly DoorId[]
  windows: readonly WindowId[]
  members: readonly MemberId[]
  stairs: readonly StairId[]
}

declare const module: {
  readonly source: string
  readonly stale: boolean
  readonly diagnostics: readonly Diagnostic[]
  readonly model: Model
  readonly ids: Ids
  readonly project: Project
  getRoom(id: RoomId): Room | undefined
  getWall(id: WallId | (string & {})): Wall | undefined
}
export default module
export type { FloorId, RoomId, WallId, DoorId, WindowId, StairId, MemberId, Ids }
`
}

export function formatDiagnostic(file: string, diagnostic: Diagnostic): string {
  return file + ': ' + diagnostic.code + ' · Line ' + diagnostic.line + ' · ' + diagnostic.message
}

export function moduleSource(
  source: string,
  result: Extract<Result, { success: true }>,
  projectModule: string,
  stale = false,
  diagnostics: Diagnostic[] = [],
): string {
  const ids = idsFromModel(result.model)
  return `import { fromResult } from ${JSON.stringify(projectModule)}
const source = ${JSON.stringify(source)}
const result = ${JSON.stringify(result)}
const project = fromResult(result)
export { source, project }
export const stale = ${stale}
export const diagnostics = ${JSON.stringify(diagnostics)}
export const model = result.model
export const ids = ${JSON.stringify(ids)}
export function getRoom(id) { return project.getRoom(id) }
export function getWall(id) { return project.getWall(id) }
export default { source, stale, diagnostics, model, ids, project, getRoom, getWall }
`
}
