export interface Room {
  finish: string | null
  ceiling: string | null
  kind: 'room' | 'terrace' | 'pool'
  boundary: [number, number][]
  perimeter: number
  centroid: [number, number]
  name: string
  x: number
  y: number
  width: number
  depth: number
  area: number
}
export interface Model {
  materials: Material[]
  assemblies: Assembly[]
  quantities: Takeoff[]
  version: 4
  building: string
  floors: Floor[]
}
export interface Floor {
  name: string
  height: number
  elevation: number
  slab: number
  stair: Stair | null
  walls: Wall[]
  rooms: Room[]
}
export interface Stair {
  id: string
  room: string
  x: number
  y: number
  width: number
  depth: number
  rise: number
  steps: number
}
export type Result =
  | { success: true; model: Model; diagnostics: [] }
  | { success: false; diagnostics: { line: number; code: string; message: string }[] }
export interface Opening {
  id: string
  kind: 'door' | 'window'
  offset: number
  width: number
  height: number
  sill: number
}
export interface Wall {
  assembly: string | null
  netArea: number
  from: [number, number]
  to: [number, number]
  height: number
  joints: { wall: string; offset: number }[]
  id: string
  sides: string[]
  alongX: boolean
  axis: number
  start: number
  end: number
  solidStart: number
  solidEnd: number
  thickness: number
  openings: Opening[]
  solids: { start: number; end: number; bottom: number; top: number }[]
}
export interface Material {
  id: string
  color: string
  texture: 'plain' | 'wood' | 'stone' | 'tile'
  roughness: number
  metalness: number
  density: number | null
  price: number | null
  unit: 'm2' | 'm3'
}
export interface Assembly {
  id: string
  layers: { material: string; thickness: number }[]
}
export interface Takeoff {
  floor: string
  source: string
  kind: 'wall' | 'finish' | 'ceiling'
  material: string
  area: number
  volume: number | null
  mass: number | null
  cost: number | null
}
