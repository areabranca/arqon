// Generated from the compiled .arq module. Do not edit by hand.
import type { Diagnostic, Model, Project, Room, Wall } from '@areabranca/arqon/project'

export type FloorId = "Ground"
export type RoomId = "Ground.West" | "Ground.East"
export type WallId = "Ground.West.west:1" | "Ground.West_south" | "Ground.West_north" | "Ground.West.east:1" | "Ground.East.west:1" | "Ground.East_south" | "Ground.East_north" | "Ground.East.east:1"
export type DoorId = "Ground.West_Entry" | "Ground.East_Entry"
export type WindowId = "Ground.West_View" | "Ground.East_View"
export type MemberId = never
export type StairId = never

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
