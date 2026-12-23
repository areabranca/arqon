import {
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
