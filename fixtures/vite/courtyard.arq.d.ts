// Generated from the compiled .arq module. Do not edit by hand.
import type { Diagnostic, Model, Project, Room, Wall } from '@areabranca/arqon/project'

export type FloorId = "Ground"
export type RoomId = "Ground.Living" | "Ground.Kitchen" | "Ground.Office" | "Ground.Bath"
export type WallId = "Ground.Living.west:1" | "Ground.Front" | "Ground.Office.west:1" | "Ground.Study" | "Ground.View" | "Ground.Bath.west+Office.east:1" | "Ground.Ensuite" | "Ground.Bath.north:1" | "Ground.Link" | "Ground.Patio" | "Ground.Bath.east:1" | "Ground.Kitchen.north:1" | "Ground.Garden"
export type DoorId = "Ground.Entry" | "Ground.D3" | "Ground.D4" | "Ground.D2"
export type WindowId = "Ground.South" | "Ground.W4" | "Ground.W3" | "Ground.East"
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
