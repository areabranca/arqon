import {
  Arqon,
  meters,
  millimeters,
  multiply,
  type Area,
  type Volume,
  compile,
  type Floor,
  type Room,
  type Wall,
  type Model,
  type Takeoff,
  type Result,
} from '../sdk/index.js'

// Type-only contract fixtures, checked by tsc but never invoked.
export function checkContract(source: string, room: Room, wall: Wall, entry: Takeoff) {
  const result: Result = compile(source)
  if (result.success) {
    const model: Model = result.model
    const storeys: Floor[] = model.floors
    const names: string[] = storeys.flatMap((f) => f.rooms.map((r) => r.name))
    // @ts-expect-error Flat v2 models are no longer supported
    model.rooms
    // @ts-expect-error A room is not a wall
    const invalid: Wall = room
    void invalid
    // @ts-expect-error The schema uses two-dimensional endpoints
    wall.from = [1, 2, 3]
    return names
  }
  // @ts-expect-error Diagnostics must be checked before accessing the model
  result.model
  // @ts-expect-error An unpriced entry has null cost
  const price: number = entry.cost
  void price
  // @ts-expect-error Compiler accepts Arqon source text
  compile({ source })
  return result.diagnostics.map((d) => d.code)
}

export function projectContract(source: string) {
  const p = Arqon.project(source)
  const walls: Wall[] = p.query('wall')
  const area: Area = multiply(meters(5), millimeters(4000))
  const volume: Volume = multiply(p.measure('floorArea'), meters(3))
  // @ts-expect-error A room has no wall solids
  p.query('room')[0]?.solids
  // @ts-expect-error Unsupported element
  p.query('roof')
  // @ts-expect-error Dimensions must match
  const bad: Area = volume
  // @ts-expect-error No fourth powers
  multiply(area, area)
  return { walls, area, volume, bad }
}

import { isChangeRequest, parseChangeRequest, versions, checkSource } from '../sdk/index.js'
export async function languageContract(input: unknown, text: string) {
  const edition: 1 = versions.language
  const wire: 4 = versions.model
  if (isChangeRequest(input)) {
    const request = parseChangeRequest(input)
    for (const op of request.operations) {
      if (op.kind === 'service') {
        const z: number | undefined = op.changes.elevation
        // @ts-expect-error Service edits cannot set room widths.
        op.changes.width = 1
        void z
      }
    }
  }
  const valid: boolean = (await checkSource(text)).valid
  return { edition, wire, valid }
}
