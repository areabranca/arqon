// Generated from src/model.rs by npm run generate. Do not edit by hand.

export type Result =
  | {
      /**
       * @maxItems 0
       */
      diagnostics: []
      model: Model
      success: true
    }
  | {
      diagnostics: Diagnostic[]
      success: false
    }
export type Swing = 'left' | 'right'
export type BoxType = 'chamber' | 'junction' | 'panel' | 'meter' | 'equipment'
export type Downhill = 'east' | 'west' | 'north' | 'south'
export type MemberKind = 'beam' | 'column' | 'deck' | 'duct' | 'pipe' | 'box' | 'point'
export type PointType =
  | 'socket'
  | 'switch'
  | 'light'
  | 'sensor'
  | 'actuator'
  | 'toilet'
  | 'basin'
  | 'bidet'
  | 'shower'
  | 'bath'
  | 'kitchen_sink'
  | 'laundry_sink'
  | 'washing_machine'
  | 'dishwasher'
  | 'tap'
  | 'irrigation'
  | 'floor_drain'
  | 'data_socket'
  | 'fibre_socket'
  | 'access_point'
  | 'camera'
  | 'speaker'
  | 'motion_detector'
  | 'opening_contact'
  | 'keypad'
  | 'siren'
  | 'smoke_detector'
  | 'heat_detector'
  | 'call_point'
  | 'flood_detector'
  | 'shutoff_valve'
  | 'solar_panel'
  | 'solar_collector'
  | 'inverter'
  | 'water_heater'
  | 'hot_water_tank'
  | 'heat_pump'
  | 'boiler'
  | 'biomass_boiler'
  | 'stove'
  | 'radiator'
  | 'ac_indoor'
  | 'ac_outdoor'
  | 'fan_coil'
  | 'manifold'
  | 'thermostat'
  | 'oven'
  | 'hob'
  | 'refrigerator'
  | 'hood'
  | 'dryer'
  | 'ev_charger'
  | 'urinal'
  | 'shutter_motor'
export type ServiceSystem =
  | 'cold_water'
  | 'hot_water'
  | 'hot_water_return'
  | 'black_water'
  | 'grey_water'
  | 'rain_water'
  | 'gas'
  | 'electric'
  | 'knx'
  | 'refrigerant'
  | 'condensate'
  | 'supply_air'
  | 'return_air'
  | 'exhaust_air'
  | 'ethernet'
  | 'fibre'
  | 'audio'
  | 'intrusion_alarm'
  | 'fire_alarm'
  | 'flood_alarm'
  | 'solar_electric'
  | 'solar_heating'
  | 'heating_flow'
  | 'heating_return'
  | 'flue'
export type SpaceKind = 'room' | 'terrace' | 'pool'
export type Mount = 'wall' | 'inside' | 'outside'
export type ShutterType = 'roller' | 'venetian' | 'screen' | 'blind'
export type OpeningKind = 'window' | 'door'
export type OpeningFamily = 'single' | 'double'
export type RouteLevel = 'ceiling' | 'floor'
export type Texture = 'plain' | 'wood' | 'stone' | 'tile'
export type Unit = 'm' | 'm2' | 'm3'
export type GateKind = 'pedestrian' | 'swing' | 'sliding'
export type SiteKind = 'masonry' | 'concrete' | 'stone' | 'metal' | 'wood' | 'mesh'
export type Usage = 'wall' | 'finish' | 'ceiling'
export type VentMount = 'direct' | 'embedded' | 'external' | 'passage'
export type VentSide = 'west' | 'east' | 'north' | 'south'
export type OpeningAxis = 'x' | 'y' | 'z'
export type FoundationKind = 'pad' | 'strip' | 'beam' | 'raft' | 'retaining'
export type RainNodeKind = 'bend' | 'chamber' | 'gully' | 'trap' | 'overflow' | 'outfall'
export type RouteMode = 'unspecified' | 'embedded' | 'shaft' | 'external' | 'buried'
export type WallFace = 'inside' | 'outside'
export type AirMount = 'ceiling' | 'embedded' | 'shaft' | 'external' | 'exposed'
export type AirStream = 'supply' | 'extract'
export type AirSystem = 'local' | 'single' | 'double'
export type AirRole = 'intake' | 'supply' | 'extract' | 'discharge' | 'junction' | 'unit'

export interface Model {
  assemblies: Assembly[]
  building: string
  floors: Floor[]
  installations?: Installation[] | null
  materials: Material[]
  physicalMm?: PhysicalMm | null
  quantities: Takeoff[]
  routingMm?: RoutingMm | null
  version: 4
}
export interface Assembly {
  id: string
  layers: Layer[]
}
export interface Layer {
  material: string
  thickness: number
}
export interface Floor {
  ceilings?: Ceiling[] | null
  construction?: Construction | null
  elevation: number
  envelope?: [number, number][] | null
  extraSlabs?: Slab[] | null
  forms?: Form[] | null
  height: number
  members?: Member[] | null
  name: string
  roofThickness?: number | null
  rooms: Room[]
  shutters?: Shutter[] | null
  sills?: Sill[] | null
  slab: number
  slats?: Slats[] | null
  stair: Stair | null
  tiling?: Tiling[] | null
  underfloor?: Underfloor[] | null
  walls: Wall[]
}
export interface Ceiling {
  area: number
  boundary: [number, number][]
  height: number
  id: string
  materialId?: string | null
  room: string
  thickness: number
}
export interface Construction {
  boundary: [number, number][]
  netArea: number
  voids: [number, number][][]
}
export interface Slab {
  geometry: Construction
  thickness: number
}
export interface Form {
  at: number
  boundary: [number, number][]
  cuts: ProfileCut[]
  depth: number
  detailing?: Detailing | null
  id: string
  ifcId?: string | null
  pitch?: Pitch | null
  plane: string
  role: string
  /**
   * @minItems 2
   * @maxItems 2
   */
  shift: [number, number]
  volume: number
}
export interface ProfileCut {
  boundary: [number, number][]
  depth: number
}
export interface Detailing {
  assembly: string
  chainage?: number[] | null
  joins?: Join[] | null
  layers: WallBand[]
  openings: Aperture[]
  trim: string | null
}
export interface Join {
  host: string
  setback: number
  side: string
}
export interface WallBand {
  crown?: [[number, number, number], [number, number, number], [number, number, number]][][] | null
  material: string
  stations: [number, number, number, number, number][]
  thickness: number
  volume: number
}
export interface Aperture {
  end: number
  head: number
  hosted?: Hosted | null
  id: string
  sill: number
  start: number
}
export interface Hosted {
  bearing: number
  depth: number
  frame: number
  innerEnd: number
  innerStart: number
  kind: string
  left: number
  lintel: number
  right: number
  swing?: Swing | null
  width: number
}
export interface Pitch {
  edge?: RoofEdge | null
  kind: string
  rise: number
}
export interface RoofEdge {
  downpipe: number
  gutter: number
  overhang: number
}
export interface Member {
  alongX: boolean
  boxType?: BoxType | null
  circuit?: string | null
  controls?: string[] | null
  depth: number
  diameter?: number | null
  downhill?: Downhill | null
  elevation: number
  endsAt?: string | null
  fall?: number | null
  fedFrom?: string | null
  height: number
  id: string
  insulation?: number | null
  kind: MemberKind
  materialId?: string | null
  pointType?: PointType | null
  startsAt?: string | null
  systems?: ServiceSystem[] | null
  vertical?: boolean | null
  width: number
  x: number
  y: number
}
export interface Room {
  area: number
  boundary: [number, number][]
  ceiling: string | null
  /**
   * @minItems 2
   * @maxItems 2
   */
  centroid: [number, number]
  depth: number
  finish: string | null
  kind: SpaceKind
  name: string
  perimeter: number
  width: number
  x: number
  y: number
}
export interface Shutter {
  boxDepth: number
  boxHeight: number
  boxOffset: number
  closed: number
  height: number
  host: string
  id: string
  indoor: number
  materialId?: string | null
  motor?: string | null
  mount: Mount
  shutterType: ShutterType
  wall: string
  width: number
}
export interface Sill {
  across: number
  depth: number
  embedded: boolean
  host: string
  id: string
  kind: OpeningKind
  materialId?: string | null
  offset: number
  thickness: number
  top: number
  wall: string
  width: number
}
export interface Slats {
  across: number
  alongX: boolean
  base: number
  count: number
  depth: number
  gap: number
  height: number
  id: string
  length: number
  materialId?: string | null
  run: number
  slat: number
  width: number
  x: number
  y: number
}
export interface Stair {
  depth: number
  id: string
  rise: number
  room: string
  steps: number
  width: number
  x: number
  y: number
}
export interface Tiling {
  base: number
  edges: number[]
  height: number
  id: string
  material: string
  offset?: number | null
  room: string
  width?: number | null
}
export interface Underfloor {
  area: number
  elevation: number
  id: string
  length: number
  manifold: string
  materialId?: string | null
  path: [number, number][]
  pipeDiameter: number
  room: string
  spacing: number
}
export interface Wall {
  alongX: boolean
  assembly: string | null
  axis: number
  baseOffset?: number | null
  end: number
  /**
   * @minItems 2
   * @maxItems 2
   */
  from: [number, number]
  height: number
  id: string
  ifcId?: string | null
  joints: Joint[]
  /**
   * @minItems 2
   * @maxItems 2
   */
  mitre?: [number, number] | null
  netArea: number
  openings: Opening[]
  sides: string[]
  solidEnd: number
  solidStart: number
  solids: Solid[]
  start: number
  thickness: number
  /**
   * @minItems 2
   * @maxItems 2
   */
  to: [number, number]
}
export interface Joint {
  offset: number
  wall: string
}
export interface Opening {
  family?: OpeningFamily | null
  frame?: number | null
  height: number
  id: string
  ifcId?: string | null
  kind: OpeningKind
  offset: number
  sill: number
  swing?: Swing | null
  width: number
}
export interface Solid {
  bottom: number
  end: number
  start: number
  top: number
}
export interface Installation {
  breaker?: number | null
  cable?: string | null
  circuits?: string[] | null
  id: string
  networks: ServiceSystem[]
  rcd?: number | null
  route?: RouteLevel | null
  section?: number | null
  tube?: string | null
  tubeDiameter?: number | null
  wires: number
}
export interface Material {
  color: string
  density: number | null
  id: string
  metalness: number
  price: number | null
  roughness: number
  texture: Texture
  /**
   * @minItems 2
   * @maxItems 2
   */
  tileSize?: [number, number] | null
  unit: Unit
  waste?: number | null
}
export interface PhysicalMm {
  catchments: NativeCatchment[]
  siteBoundary: [number, number][]
  siteWalls: NativeSiteWall[]
  skylights: NativeSkylight[]
}
export interface NativeCatchment {
  endLine: number
  line: number
  spec: CatchmentSpec
}
export interface CatchmentSpec {
  faces: [number, number, number][]
  floor: string
  id: string
  mm: number
  outlets: number[]
  points: [number, number, number][]
}
export interface NativeSiteWall {
  endLine: number
  line: number
  spec: SiteWallSpec
}
export interface SiteWallSpec {
  cap: number
  edge?: number | null
  floor: string
  /**
   * @minItems 2
   * @maxItems 2
   */
  footing: [number, number]
  gates?: SiteGate[]
  height: number
  id: string
  inset?: number | null
  kind: SiteKind
  levels: number[]
  /**
   * @minItems 2
   * @maxItems 2
   */
  line?: [[number, number], [number, number]] | null
  post: number
  retained?: number | null
  spacing: number
  trim: number
  width: number
}
export interface SiteGate {
  at: number
  type: GateKind
  width: number
}
export interface NativeSkylight {
  endLine: number
  line: number
  spec: RoofOpeningSpec
}
export interface RoofOpeningSpec {
  curb: number
  flashing: number
  id: string
  insulation: number
  length: number
  open?: boolean | null
  roof: string
  width: number
  x: number
  y: number
}
export interface Takeoff {
  area: number
  cost: number | null
  floor: string
  kind: Usage
  mass: number | null
  material: string
  source: string
  volume: number | null
}
export interface RoutingMm {
  crawlspaces?: Crawlspace[] | null
  drains: RoofDrain[]
  foundations?: Foundation[] | null
  networks: RainNetwork[]
  shafts: ServiceShaft[]
  sheets: RoofSheet[]
  terrain?: TerrainGrid | null
  ventilation?: Ventilation[] | null
}
export interface Crawlspace {
  floor: string
  grade: number
  ground: number
  id: string
  vents: CrawlVent[]
  zones: CrawlZone[]
}
export interface CrawlVent {
  blocked: boolean
  diameter: number
  from: string
  host: string | null
  id: string
  line: number
  localGrade?: number | null
  mode: VentMount
  offset: number
  side: VentSide
  to: string | null
  top: number | null
}
export interface CrawlZone {
  /**
   * @minItems 2
   * @maxItems 2
   */
  at: [number, number]
  id: string
  /**
   * @minItems 2
   * @maxItems 2
   */
  size: [number, number]
}
export interface RoofDrain {
  diameter: number
  discharge: number
  endLine: number
  gutterSlope: number
  line: number
  low: number
  outlet: number | null
  roof: string
  slope: number
  width: number
}
export interface Foundation {
  floor: string
  id: string
  liners?: BaseLiner[] | null
  members: FoundationMember[]
  openings: ServiceOpening[]
  perimeter?: PerimeterDrain[] | null
}
export interface BaseLiner {
  face: string
  host: string
  id: string
  join: string | null
  lap: number
  line: number
  material: string
  thickness: number
}
export interface FoundationMember {
  /**
   * @minItems 3
   * @maxItems 3
   */
  at: [number, number, number]
  axis: OpeningAxis
  id: string
  kind: FoundationKind
  /**
   * @minItems 3
   * @maxItems 3
   */
  size: [number, number, number]
  waterproof: boolean
}
export interface ServiceOpening {
  /**
   * @minItems 2
   * @maxItems 2
   */
  at: [number, number]
  diameter: number
  host: string
  id: string
  line: number
  sealed: boolean
  sleeve: number
}
export interface PerimeterDrain {
  chamber: string
  diameter: number
  fabric: boolean
  gravel: number
  id: string
  line: number
  network: string
  path: [number, number, number][]
}
export interface RainNetwork {
  blocked: string[]
  boxes: RainBox[]
  endLine: number
  line: number
  nodes: RainNode[]
  pipes: ServiceRoute[]
  rain: number | null
  roof: string
}
export interface RainBox {
  basin: SurfaceBasin | null
  bottom: number
  inverts: {
    [k: string]: number
  }
  node: string
  rim: number
  size: number
  wall: number
}
export interface SurfaceBasin {
  areaM2: number
  coefficient: number
  id: string
}
export interface RainNode {
  id: string
  kind: RainNodeKind
  /**
   * @minItems 3
   * @maxItems 3
   */
  point: [number, number, number]
  protects: number | null
}
export interface ServiceRoute {
  clearance: number
  diameter: number
  from: string
  host: string | null
  id: string
  mode: RouteMode
  to: string
}
export interface ServiceShaft {
  access: boolean
  /**
   * @minItems 3
   * @maxItems 3
   */
  at: [number, number, number]
  id: string
  /**
   * @minItems 3
   * @maxItems 3
   */
  size: [number, number, number]
}
export interface RoofSheet {
  endLine: number
  host: string
  id: string
  lap: number
  line: number
  material: string
  mm: number
  path: [number, number][]
  /**
   * @minItems 2
   * @maxItems 2
   */
  range: [number, number] | null
  strips: [number, number][]
}
export interface TerrainGrid {
  buried: BuriedRun[]
  cover: number
  datum: number
  /**
   * @minItems 3
   * @maxItems 3
   */
  excavation?: [number, number, number] | null
  existing: number[]
  floor: string
  id: string
  pads?: BuildingPad[] | null
  proposed: number[]
  separation: number
  tin?: TerrainTin | null
  xs: number[]
  ys: number[]
}
export interface BuriedRun {
  diameter: number
  id: string
  kind: string
  path: [number, number, number][]
}
export interface BuildingPad {
  /**
   * @minItems 2
   * @maxItems 2
   */
  at: [number, number]
  boundary?: [number, number][] | null
  cut: number
  edgeSlopes?: PadSlope[] | null
  endLine: number
  fill: number
  id: string
  level: number
  line: number
  /**
   * @minItems 2
   * @maxItems 2
   */
  size: [number, number]
  /**
   * @minItems 2
   * @maxItems 2
   */
  slope?: [number, number] | null
  vertexLevels?: number[] | null
  walls: PadWall[]
}
export interface PadSlope {
  cut: number
  edge: number
  fill: number
}
export interface PadWall {
  drain?: WallDrain | null
  footing?: WallFooting | null
  /**
   * @minItems 2
   * @maxItems 2
   */
  heights?: [number, number] | null
  membrane?: WallMembrane | null
  side: string
  thickness: number
}
export interface WallDrain {
  diameter: number
  fabric: boolean
  face: WallFace
  fall: number
  gravel: number
}
export interface WallFooting {
  depth: number
  embed: number
  inset: number
  width: number
}
export interface WallMembrane {
  face: WallFace
  thickness: number
}
export interface TerrainTin {
  breaklines: number[][]
  contours: number[][]
  faces: [number, number, number][]
  points: [number, number][]
}
export interface Ventilation {
  ducts: AirDuct[]
  floor: string
  id: string
  kind: AirSystem
  nodes: AirNode[]
  transfers: AirTransfer[]
}
export interface AirDuct {
  clearance: number
  flow: number
  from: string
  height: number | null
  host: string | null
  id: string
  line: number
  mode: AirMount
  stream: AirStream
  to: string
  width: number
}
export interface AirNode {
  access: boolean
  id: string
  /**
   * @minItems 3
   * @maxItems 3
   */
  point: [number, number, number]
  role: AirRole
  room: string | null
}
export interface AirTransfer {
  flow: number
  from: string | null
  to: string
}
export interface Diagnostic {
  code: string
  line: number
  message: string
}
