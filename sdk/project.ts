import type {
  Result,
  Diagnostic,
  Model,
  Floor,
  Room,
  Wall,
  Opening,
  Stair,
  Member,
  Form,
  Ceiling,
  Underfloor,
  Tiling,
  Shutter,
  Sill,
  Slats,
  SpaceKind,
  OpeningKind,
} from './model.js'
import { squareMeters, type Area } from './units.js'

interface Elements {
  floor: Floor
  room: Room
  terrace: Room
  pool: Room
  wall: Wall
  form: Form
  door: Opening
  window: Opening
  beam: Member
  column: Member
  deck: Member
  duct: Member
  pipe: Member
  box: Member
  point: Member
  ceiling: Ceiling
  underfloor: Underfloor
  tiling: Tiling
  shutter: Shutter
  sill: Sill
  slats: Slats
  stair: Stair
}
export type ElementKind = keyof Elements
export type Dependency =
  | { relation: 'boundary'; kind: 'wall'; id: string }
  | { relation: 'adjacent'; kind: SpaceKind; id: string }
  | { relation: 'hosts'; kind: OpeningKind | 'stair'; id: string }
  | { relation: 'assembly'; kind: 'assembly'; id: string }
  | { relation: 'finish' | 'ceiling'; kind: 'material'; id: string }

export class ProjectError extends Error {
  constructor(readonly diagnostics: Diagnostic[]) {
    super(diagnostics[0]?.message ?? 'Invalid Arqon project')
    this.name = 'ProjectError'
  }
}

function collect(floors: Floor[], kind: ElementKind): Elements[ElementKind][] {
  switch (kind) {
    case 'beam':
    case 'column':
    case 'deck':
    case 'duct':
    case 'pipe':
    case 'box':
    case 'point':
      return floors.flatMap((f) => (f.members ?? []).filter((m) => m.kind === kind))
    case 'ceiling':
      return floors.flatMap((f) => f.ceilings ?? [])
    case 'underfloor':
      return floors.flatMap((f) => f.underfloor ?? [])
    case 'sill':
      return floors.flatMap((f) => f.sills ?? [])
    case 'slats':
      return floors.flatMap((f) => f.slats ?? [])
    case 'shutter':
      return floors.flatMap((f) => f.shutters ?? [])
    case 'tiling':
      return floors.flatMap((f) => f.tiling ?? [])
    case 'floor':
      return floors
    case 'form': return floors.flatMap(f=>f.forms??[])
    case 'wall':
      return floors.flatMap((f) => f.walls)
    case 'stair':
      return floors.flatMap((f) => (f.stair ? [f.stair] : []))
    case 'door':
    case 'window':
      return floors.flatMap((f) =>
        f.walls.flatMap((w) => w.openings.filter((o) => o.kind === kind)),
      )
    case 'room':
    case 'terrace':
    case 'pool':
      return floors.flatMap((f) => f.rooms.filter((r) => r.kind === kind))
    default:
      throw new RangeError('Unknown element kind')
  }
}

// Keep the compiled snapshot private. Callers may edit their returned IR copies.
export class Project {
  readonly #result: Result
  constructor(result: Result) {
    this.#result = result
  }
  validate(): Result {
    return structuredClone(this.#result)
  }
  #model(): Model {
    if (!this.#result.success) throw new ProjectError(structuredClone(this.#result.diagnostics))
    return this.#result.model
  }
  #floors(name?: string) {
    const floors = this.#model().floors
    if (name === undefined) return floors
    const floor = floors.find((f) => f.name === name)
    if (!floor) throw new RangeError('Unknown floor ' + name)
    return [floor]
  }
  #resolve(id: string) {
    // Generated wall IDs can contain dots after the floor separator.
    const dot = id.indexOf('.')
    const floor = this.#model().floors.find((f) => f.name === id.slice(0, dot) && dot > 0)
    const local = id.slice(dot + 1)
    return {
      floor,
      room: floor?.rooms.find((r) => r.name === local),
      wall: floor?.walls.find((w) => w.id === local),
    }
  }
  getRoom(id: string): Room | undefined {
    return structuredClone(this.#resolve(id).room)
  }
  getWall(id: string): Wall | undefined {
    return structuredClone(this.#resolve(id).wall)
  }
  query<K extends ElementKind>(kind: K, floor?: string): Elements[K][]
  query(kind: ElementKind, floor?: string) {
    return structuredClone(collect(this.#floors(floor), kind))
  }
  measure(metric: 'floorArea', floor?: string): Area {
    if (metric !== 'floorArea') throw new RangeError('Unknown measurement')
    return squareMeters(
      this.#floors(floor).reduce(
        (sum, f) => sum + f.rooms.reduce((n, r) => (r.kind === 'room' ? n + r.area : n), 0),
        0,
      ),
    )
  }
  dependencies(id: string): Dependency[] {
    const { floor, room, wall } = this.#resolve(id)
    if (!floor || (!room && !wall)) throw new RangeError('Unknown room or wall ' + id)
    const qualify = (name: string) => floor.name + '.' + name
    const links: Dependency[] = []
    if (room) {
      for (const w of floor.walls) {
        if (w.sides.some((side) => side.startsWith(room.name + '.')))
          links.push({ relation: 'boundary', kind: 'wall', id: qualify(w.id) })
      }
      if (floor.stair?.room === room.name)
        links.push({ relation: 'hosts', kind: 'stair', id: qualify(floor.stair.id) })
      for (const relation of ['finish', 'ceiling'] as const) {
        const material = room[relation]
        if (material) links.push({ relation, kind: 'material', id: material })
      }
    } else if (wall) {
      for (const r of floor.rooms) {
        if (wall.sides.some((side) => side.startsWith(r.name + '.')))
          links.push({ relation: 'adjacent', kind: r.kind, id: qualify(r.name) })
      }
      for (const o of wall.openings)
        links.push({ relation: 'hosts', kind: o.kind, id: qualify(o.id) })
      if (wall.assembly) links.push({ relation: 'assembly', kind: 'assembly', id: wall.assembly })
    }
    return links
  }
}
