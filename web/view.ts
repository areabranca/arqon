import {foundationEarthworks} from '../sdk/excavation.js'
import {padRing,padZ,padDiagonals} from '../sdk/pad-geometry.js'
import {foundations} from '../sdk/foundations.js'
import {foundationMesh} from '../sdk/foundation-geometry.js'
import {crawlspaces,crawlDucts} from '../sdk/crawlspace.js'
import {airGeometry,ventilation} from '../sdk/ventilation.js'
import {siteWalls} from '../sdk/site-walls.js'
import {sillSolids} from '../sdk/sill-drain.js'
import {skylights} from '../sdk/skylights.js'
import {placement} from '../sdk/placement.js'
import {frameJunctions} from '../sdk/frame-junctions.js'
import {infill,masonry} from '../sdk/masonry.js'
import {rainfall} from '../sdk/rainfall.js'
import {terrainMesh,gridContours,grading} from '../sdk/terrain-grid.js'
import {terrainReview} from '../sdk/terrain.js'
import {perimeterReview} from '../sdk/perimeter.js'
import {stormwater,pipe as drainMesh} from '../sdk/stormwater.js'
import {stormMeshes} from './storm-view.js'
import {catchments} from '../sdk/catchments.js'
import {roofMeshes} from './catchment-view.js'
import {drainage} from '../sdk/drainage.js'
import {runs} from '../sdk/membranes.js'
import {components,shown,standardView,type BuildView} from './construction-view.js'
import {furnitureLayer,type Placement} from './furniture.js'
import {formMesh,hostedParts,roofDrainage} from '../sdk/forms.js'
import type {Form} from '../sdk/model.js'
import {sectionSVG, planSection} from './section.js'
import {studyView,type ViewStudy} from './study-view.js'
import type { Planning, XY } from '../sdk/planning.js'
import { findClashes, isService } from '../sdk/coordination.js'
import {
  axisRise,
  isCable,
  loopRuns,
  pipeDiameter,
  runLength,
  serviceDisciplines,
  systemDiscipline,
  type Discipline,
} from '../sdk/services.js'
import {
  installationSchedule,
  type InstallationRow,
  type InstallationSchedule,
} from '../sdk/installation.js'
import { materialLabel, systemLabel } from './labels.js'
import { roomSurfaces, tiledSurfaces } from '../sdk/surfaces.js'
import { floorPattern } from '../sdk/tile-angle.js'
import { tileGrid } from './tile-material.js'
import type { TilePatterns } from '../sdk/tile-layout.js'
import { CURTAIN, curtainOffset, slabs, detailSchedule, openingDetail } from '../sdk/details.js'
import {authored} from '../sdk/return-data.js'
import {renderFrame} from '../sdk/junctions.js'
import { slatPieces } from '../sdk/slats.js'
import { applyLocale, localizeReport, t } from './locale.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type {
  Member,
  Result,
  Room,
  Wall,
  Opening,
  Stair,
  Floor,
  Model,
  Material,
  Assembly,
  Takeoff,
  PointType,
  Ceiling,
  Underfloor,
  Tiling,
  Shutter,
  Sill,
  Slats,
  ServiceSystem,
} from '../sdk/model.js'

type Roof =
  | { kind: 'roof'; area: number; thickness: number }
  | { kind: 'slab'; area: number; thickness: number }
type Entity = {nativeKey:string} | Form | Member | Sill | Slats | Shutter | Ceiling | Tiling | Underfloor | Roof | Room | Wall | Opening | Stair
type Mesh = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
type Label = HTMLDivElement & { point: T.Vector3; span: number }
interface Elements {
  textarea: HTMLTextAreaElement
  canvas: HTMLCanvasElement
  output: HTMLOutputElement
  '#level': HTMLSelectElement
  '#scope': HTMLSelectElement
  '#report': HTMLDialogElement
  '#roof': HTMLInputElement
  '#details': HTMLTableSectionElement
  '#cut': HTMLInputElement
  '#ceiling': HTMLInputElement
  '#file': HTMLInputElement
  '#items': HTMLTableSectionElement
  '#info': HTMLElement
  '#coverage': HTMLElement
  '#sum': HTMLElement
  b: HTMLElement
  footer: HTMLElement
}
type Button =
  | '#detailsCsv'
  | '#csv'
  | '#takeoff'
  | '#site'
  | '#explode'
  | '#ghost'
  | '#fit'
  | '#plan'
  | '#save'
  | '#open'
  | '#reset'
type UI = Elements & Record<Button, HTMLButtonElement>
export type Point2 = { x: number; y: number }
export type Projection = { origin: Point2; east: Point2; north: Point2 }
export const systemColors: Record<ServiceSystem, number> = {
  cold_water: 0x2f7fd1,
  hot_water: 0xd8442f,
  hot_water_return: 0xe79a8a,
  black_water: 0x6b4a34,
  grey_water: 0x8a8f94,
  rain_water: 0x3aa6a0,
  gas: 0xe3b71b,
  electric: 0xe07b1a,
  knx: 0x3d9140,
  refrigerant: 0x7b56c2,
  condensate: 0x9fc7d9,
  supply_air: 0x038fa1,
  return_air: 0x6aa84f,
  exhaust_air: 0xa0527c,
  ethernet: 0x5a6fd8,
  fibre: 0xd955a8,
  audio: 0x8f7a12,
  intrusion_alarm: 0x7a1f3d,
  fire_alarm: 0xff2d2d,
  flood_alarm: 0x14b8b8,
  solar_electric: 0x1f3a6e,
  solar_heating: 0xb5651d,
  heating_flow: 0xc2185b,
  heating_return: 0x8c7bc6,
  flue: 0x4a4a4a,
}
/** Short plan marks for points, in English and Portuguese. */
const pointMarks: Record<PointType, [string, string]> = {
  socket: ['S', 'T'],
  switch: ['SW', 'I'],
  light: ['L', 'L'],
  sensor: ['SE', 'SE'],
  actuator: ['AC', 'AT'],
  toilet: ['WC', 'SN'],
  basin: ['WB', 'LV'],
  bidet: ['BD', 'BD'],
  shower: ['SH', 'DU'],
  bath: ['BA', 'BN'],
  kitchen_sink: ['KS', 'LL'],
  laundry_sink: ['LS', 'TQ'],
  washing_machine: ['WM', 'MR'],
  dishwasher: ['DW', 'ML'],
  tap: ['TP', 'TN'],
  irrigation: ['IR', 'RG'],
  floor_drain: ['FD', 'RL'],
  data_socket: ['DS', 'DD'],
  fibre_socket: ['FO', 'FO'],
  access_point: ['AP', 'AP'],
  camera: ['CM', 'CM'],
  speaker: ['SP', 'CS'],
  motion_detector: ['MD', 'DM'],
  opening_contact: ['OC', 'CT'],
  keypad: ['KP', 'TC'],
  siren: ['SR', 'SR'],
  smoke_detector: ['SD', 'DF'],
  heat_detector: ['HD', 'TV'],
  call_point: ['CP', 'BA'],
  flood_detector: ['WD', 'DI'],
  shutoff_valve: ['SV', 'VC'],
  solar_panel: ['PV', 'PV'],
  solar_collector: ['SC', 'CO'],
  inverter: ['IN', 'IV'],
  water_heater: ['WH', 'ES'],
  hot_water_tank: ['TK', 'DP'],
  heat_pump: ['HP', 'BC'],
  boiler: ['BO', 'CD'],
  biomass_boiler: ['BB', 'CB'],
  stove: ['ST', 'SL'],
  radiator: ['RD', 'RD'],
  ac_indoor: ['AI', 'UI'],
  ac_outdoor: ['AO', 'UE'],
  fan_coil: ['FC', 'VT'],
  manifold: ['MF', 'CL'],
  thermostat: ['TH', 'TM'],
  oven: ['OV', 'FN'],
  hob: ['HB', 'PL'],
  refrigerator: ['RF', 'FR'],
  hood: ['HO', 'EX'],
  dryer: ['DR', 'MS'],
  ev_charger: ['EV', 'VE'],
  urinal: ['UR', 'UR'],
  shutter_motor: ['SM', 'MO'],
}
export const pointMark = (type: PointType) => t(...pointMarks[type])
export type Layers = {
  architecture: boolean
  structure: boolean
  services: boolean
  /** Show the services of one discipline. */
  discipline?: Discipline | undefined
  hidden?: Discipline[]
  fade?: ('architecture'|'structure'|Discipline)[]
  section?: {axis:'X'|'Y'|'Z'; percent:number; reverse:boolean}
  pointsOnly?: boolean
  /** Show pipes, conduits and estimated runs. They count in the quantities either way. */
  tubes?: boolean | undefined
  /** Explorer keys omitted from the view, such as Ground.@slab. */
  hiddenKeys?: string[]
}
export interface ReferenceGroup {
  level: number
  kind: string
  ids: string[]
  ends: number[]
  xyz: number[]
  indices: number[]
}
export interface AnnotationLayer {
  update(canvas:HTMLCanvasElement,camera:T.Camera,meshes:Mesh[],key:(m:Mesh)=>string|null,blocked:boolean):void
  frame():void
  pick(e:MouseEvent):boolean
  dispose():void
}
export interface Snapshot {
  eye:number[];direction:number[];up:number[];height:number;png:string
}
export interface ViewerHandle {
  construction?(view:BuildView):void
  furniture?(items:Placement[],level:string):void
  sectionDrawing():string
  focusIssue(keys:string[],guids:string[]):Snapshot|null
  annotate(layer:AnnotationLayer|null):void
  study(data:ViewStudy):void
  reference(groups: ReferenceGroup[]): void
  parcel(report: Planning | null): void
  layers(next: Layers): void
  observeFloor(name: string, listener: (plane: Projection | null) => void, height?: number): () => void
  show(result: Result, source?: string): void
  highlight(id: string | null, reveal?: boolean): void
  camera(): { x: number; y: number; z: number }
  snapshot(): Snapshot
  dispose(): void
}
export function mount(
  compile: (source: string) => Result,
  sample: string,
  options: {
    preserveView?: boolean
    embedded?: boolean
    quinta?: string
    root?: HTMLElement
    clipRooms?: (a: XY[][], b: XY[][]) => XY[][][]
    tilePatterns?: (source: string) => TilePatterns
    onReferencePick?: (guid: string) => void
    onSurface?:(key:string|null,xy:[number,number])=>void
    onPick?: (id: string | null) => void
  } = {},
): ViewerHandle {
  const root = options.root ?? document
  if (!options.embedded) applyLocale()
  localizeReport(root)
  function $<K extends keyof UI>(selector: K): UI[K] {
    const el = root.querySelector<UI[K]>(selector)
    if (!el) throw new Error('Missing playground element ' + selector)
    return el
  }
  const input = $('textarea'),
    canvas = $('canvas'),
    status = $('output')
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 1000)
  const controls = new OrbitControls(camera, canvas)
  controls.maxPolarAngle = Math.PI / 2
  const light = new T.DirectionalLight(0xfffaf0, 2.1)
  light.position.set(-5, 9, 4)
  const sky=new T.HemisphereLight(0xffffff,0xc0cfdd,1.8)
  scene.add(light,sky)
  const visual=options.root?studyView(canvas,camera,scene,renderer,light,sky):null
  let viewStudy:ViewStudy={north:0,dimensions:'off'}
  let annotations:AnnotationLayer|null=null
  function refreshAnnotations(){
    annotations?.update(canvas,camera,meshes,m=>keyOf(owners.get(m)),plan||!!layers.section||$('#cut').checked||$('#ceiling').checked||(!$('#explode').disabled&&$('#explode').ariaPressed==='true'))
  }
  function updateVisual(){
    visual?.configure(excavationBounds.isEmpty()?viewStudy:{...viewStudy,dimensions:'off'},meshes,o=>keyOf(owners.get(o)),selected)
  }
  const furniture=furnitureLayer(scene)
  let staging:{items:Placement[];level:string}={items:[],level:''}
  function refreshFurniture(){
    if(!model)return
    const target=staging.level
    const index=model.floors.findIndex(f=>f.name===target)
    const shown=$('#level').value
    const active=construction.mode==="architecture"&&layers.architecture&&!plan&&!layers.section&& !$('#ceiling').checked && (!target||index>=0&&(shown==='*'||shown===target))
    const dz=target?(model.floors[index]?.elevation??0):0
    const exploded=shown==='*'&&$('#explode').ariaPressed==='true'
    furniture.update(active&&!exploded?staging.items:[],dz)
  }
  const group = new T.Group()
  let requested: Layers = { architecture: true, structure: true, services: true }
  let layers=requested, construction=standardView, remaining=3000, fallback=0
  let insulationIds=new Set<string>()
  let reference: ReferenceGroup[] = []
  const references = new WeakMap<T.Object3D, ReferenceGroup>()
  const meshes: Mesh[] = []
  const owners = new WeakMap<T.Object3D, Entity>()
  const nativeOwners=new Map<string,{nativeKey:string}>()
  function native(mesh:Mesh,key:string){
    let owner=nativeOwners.get(key)
    if(!owner){owner={nativeKey:key};nativeOwners.set(key,owner)}
    mesh.userData.buildWall=true
    register(mesh,owner)
  }
  function register(mesh: Mesh, item: Entity) {
    owners.set(mesh, item)
    meshes.push(mesh)
    group.add(mesh)
  }
  scene.add(group)
  const labels = document.createElement('div')
  canvas.after(labels)
  const planes = new Map<string, number>()
  const listeners = new Set<() => void>()
  function observeFloor(name: string, listener: (plane: Projection | null) => void, height = 0) {
    const update = () => {
      const base = planes.get(name)
      if (base === undefined) {
        listener(null)
        return
      }
      const elevation = base + height
      function point(x: number, y: number) {
        const p = new T.Vector3(x, elevation, -y).project(camera)
        return { x: ((1 + p.x) * canvas.clientWidth) / 2, y: ((1 - p.y) * canvas.clientHeight) / 2 }
      }
      const origin = point(0, 0)
      function axis(p: Point2) {
        return { x: p.x - origin.x, y: p.y - origin.y }
      }
      listener({ origin, east: axis(point(1, 0)), north: axis(point(0, 1)) })
    }
    listeners.add(update)
    update()
    return () => {
      listeners.delete(update)
    }
  }
  function render() {
    renderer.render(scene, camera)
    visual?.frame()
    annotations?.frame()
    listeners.forEach((fn) => fn())
    for (const label of Array.from(labels.children) as Label[]) {
      const v = label.point.clone().project(camera)
      label.style.left = (v.x + 1) * 50 + '%'
      label.style.top = (1 - v.y) * 50 + '%'
      label.hidden = renderer.clippingPlanes.some(p=>p.distanceToPoint(label.point)<0) ||
        (label.span * canvas.clientWidth * camera.zoom) / (camera.right - camera.left) < 85
    }
  }
  controls.addEventListener('change', render)
  let model: Model,
    plan = false
  const heightField = root.querySelector<HTMLInputElement>('#plan-height')
  const heights = new Map<string, number>()
  const joints = root.querySelector<HTMLInputElement>('#tile-joints')
  let patterns:TilePatterns = new Map()
  const showTiles = () => !plan && !$('#ceiling').checked && !!joints?.checked
  if(joints)joints.onchange=()=>draw()
  const planHeight = (f: Floor) => Math.min(f.height, heights.get(f.name) ?? Math.min(1.2, f.height * 0.7))
  if (heightField) heightField.onchange = () => {
    const floor = model.floors.find((f) => f.name === $('#level').value)
    if (!plan || !floor) return
    const n = heightField.valueAsNumber
    if (Number.isFinite(n)) heights.set(floor.name, Math.max(0.001, Math.min(floor.height, Math.round(n * 1000) / 1000)))
    else heights.delete(floor.name)
    draw()
  }
  const colors = ['#d8b588', '#a0c4bb', '#abc2d7', '#dac7af']
  // Planning geometry is outside the picking and quantity collections.
  const siteLayer = new T.Group()
  scene.add(siteLayer)
  let site: Planning | null = null
  function clearSite() {
    for (const obj of siteLayer.children) {
      if (obj instanceof T.Line || obj instanceof T.Mesh) {
        obj.geometry.dispose()
        obj.material.dispose()
      }
    }
    siteLayer.clear()
  }
  function drawSite(spread: boolean) {
    clearSite()
    if (!site || spread) return
    const { parcel, edges } = site
    const point = ([x, y]: XY, h: number) => new T.Vector3(x, h, -y)
    function stroke(points: T.Vector3[], color: number, dashed = false) {
      const line = new T.Line(
        new T.BufferGeometry().setFromPoints(points),
        dashed
          ? new T.LineDashedMaterial({ color, dashSize: 0.42, gapSize: 0.22 })
          : new T.LineBasicMaterial({ color }),
      )
      line.computeLineDistances()
      siteLayer.add(line)
    }
    function surface(p: XY[], h: number, color: number, opacity: number) {
      const shape = new T.Shape(p.map(([x, y]) => new T.Vector2(x, y)))
      const plane = new T.Mesh(
        new T.ShapeGeometry(shape),
        new T.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          side: T.DoubleSide,
          depthWrite: false,
        }),
      )
      plane.rotation.x = -Math.PI / 2
      plane.position.y = h
      siteLayer.add(plane)
    }
    for (const f of model.floors) {
      if (!f.envelope?.length || f.elevation < 0) continue
      stroke(
        [...f.envelope, f.envelope[0]!].map((p) => point(p, f.elevation + 0.02)),
        0x00746a,
        true,
      )
    }
    surface(parcel.boundary, -0.04, 0x829e77, 0.16)
    parcel.boundary.forEach((v, i) => {
      const next = parcel.boundary[(i + 1) % parcel.boundary.length]!
      stroke([point(v, 0), point(next, 0)], edges[i]!.within ? 0x344c51 : 0xdb3c25)
    })
    for (const overlap of site.geography?.intersections ?? []) {
      for (const polygon of overlap.local) {
        surface(polygon[0]!, 0.015, 0xea731e, 0.48)
        stroke(
          polygon[0]!.map((p) => point(p, 0.025)),
          0xb65012,
        )
      }
    }
    if (site.survey) {
      const s = site.survey.local
      stroke(
        [...s, s[0]!].map((p) => point(p, 0.05)),
        0xab1877,
        true,
      )
    }
    for (const envelope of site.envelopes) {
      const teal = 0x007c73,
        h = parcel.heightM
      const ring = [...envelope, envelope[0]!]
      surface(envelope, -0.02, teal, 0.13)
      stroke(
        ring.map((q) => point(q, 0.01)),
        teal,
        true,
      )
      if (!plan && h > 0) {
        surface(envelope, h, teal, 0.07)
        stroke(
          ring.map((q) => point(q, h)),
          teal,
        )
        for (const q of envelope) stroke([point(q, 0), point(q, h)], teal, true)
      }
    }
  }
  const excavationBounds=new T.Box3()
  function fit() {
    frameBounds(excavationBounds.isEmpty()
      ? new T.Box3().setFromObject(group).expandByObject(siteLayer)
      : excavationBounds.clone().expandByScalar(.35))
  }
  function frameBounds(bounds:T.Box3) {
    if (bounds.isEmpty()) return
    const center = bounds.getCenter(new T.Vector3())
    const span = bounds.getSize(new T.Vector3()).length()
    const aspect = canvas.clientWidth / canvas.clientHeight
    const half = (span * (plan ? 0.49 : 0.63)) / Math.min(1, aspect)
    Object.assign(camera, {
      top: half,
      bottom: -half,
      left: -half * aspect,
      right: half * aspect,
      zoom: 1,
      near: span / 1000,
      far: span * 10,
    })
    camera.updateProjectionMatrix()
    ;(plan
      ? camera.position.set(0, 1, 0.000001)
      : camera.position.set(-6, options.root ? 14 : 10, 12)
    )
      .normalize()
      .multiplyScalar(span * 2)
      .add(center)
    controls.target.copy(center)
    controls.enableRotate = !plan
    controls.update()
    render()
  }
  const resize = new ResizeObserver(() => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    fit()
  })
  resize.observe(canvas)
  const textures = new Map<string, T.CanvasTexture>()
  function paint(mesh: Mesh, id: string | null, formatted = false) {
    if (!mesh || !id) return
    const spec = materials.get(id)!
    const mat = mesh.material
    mat.color.set(spec.color)
    mat.roughness = spec.roughness
    mat.metalness = spec.metalness
    if (spec.texture === 'plain' || (formatted && (spec.texture === 'tile' || spec.texture === 'wood'))) return
    if (!textures.has(spec.texture)) {
      const tile = document.createElement('canvas')
      tile.width = tile.height = 256
      const ctx = tile.getContext('2d')!
      let seed = 73
      const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
      ctx.fillStyle = '#fafafa'
      ctx.fillRect(0, 0, 256, 256)
      if (spec.texture === 'wood') {
        for (let y = 0; y < 256; y += 32) {
          ctx.fillStyle = 'rgba(50,27,6,' + (0.03 + random() * 0.18) + ')'
          ctx.fillRect(0, y, 256, 32)
          ctx.fillStyle = '#958879'
          ctx.fillRect(0, y, 256, 1)
          ctx.fillRect(Math.floor(random() * 256), y, 1, 32)
          for (let i = 0; i < 38; i++) {
            ctx.fillStyle = 'rgba(78,56,30,0.07)'
            ctx.fillRect(random() * 256, y + random() * 31, random() * 124, 0.8)
          }
        }
      } else {
        for (let i = 0; i < 24000; i++) {
          ctx.fillStyle = 'rgba(60,55,48,' + random() * 0.24 + ')'
          ctx.fillRect(random() * 256, random() * 256, 1.8, 1.8)
        }
        if (spec.texture === 'tile') {
          ctx.fillStyle = '#aaa69e'
          for (let i = 0; i < 256; i += 128) {
            ctx.fillRect(i, 0, 2, 256)
            ctx.fillRect(0, i, 256, 2)
          }
        }
      }
      const map = new T.CanvasTexture(tile)
      map.wrapS = map.wrapT = T.RepeatWrapping
      map.colorSpace = T.SRGBColorSpace
      map.repeat.set(0.6, 0.6)
      textures.set(spec.texture, map)
    }
    mat.map = textures.get(spec.texture)!
    mat.bumpMap = mat.map
    mat.bumpScale = 0.002
  }
  const euro = new Intl.NumberFormat(
    document.documentElement.lang.startsWith('pt') ? 'pt-PT' : 'en-IE',
    {
      style: 'currency',
      currency: 'EUR',
    },
  )
  const fmt = (n: number | null) =>
    n === null ? '—' : Number(n.toFixed(3)).toLocaleString('en-IE')
  let materials: Map<string, Material>, assemblies: Map<string, Assembly>
  const report = $('#report')
  function rowsForScope() {
    const scope = $('#scope').value
    return model.quantities.filter((r) => scope === '*' || scope === r.floor)
  }
  /** Tubes and cables for the selected floors, with equal items added together. */
  function installationRows() {
    const scope = $('#scope').value
    const merged = new Map<string, InstallationRow>()
    for (const r of installation().rows) {
      if (scope !== '*' && scope !== r.floor) continue
      const key = [r.kind, r.system, r.material, r.diameterMm].join('/')
      const row = merged.get(key)
      if (!row) merged.set(key, { ...r })
      else {
        row.lengthM += r.lengthM
        row.estimatedM += r.estimatedM
        row.costEUR = row.costEUR === null ? null : row.costEUR + (r.costEUR ?? 0)
      }
    }
    return [...merged.values()].sort((a, b) => b.kind.localeCompare(a.kind))
  }
  function reportInstallation(rows: InstallationRow[], euro: Intl.NumberFormat) {
    let box = report.querySelector<HTMLElement>('#installation')
    if (!box) {
      box = document.createElement('section')
      box.id = 'installation'
      report.querySelector('#items')!.closest('div')!.after(box)
    }
    box.replaceChildren()
    box.hidden = !rows.length
    if (!rows.length) return
    const tools = document.createElement('div')
    tools.className = 'tools'
    tools.style.marginTop = '24px'
    const title = document.createElement('h3')
    title.textContent = t('Tubes and cables', 'Tubos e cabos')
    const csv = document.createElement('button')
    csv.textContent = t('Tubes and cables CSV', 'CSV de tubos e cabos')
    csv.onclick = () => {
      const scope = $('#scope').value
      const lines = [
        'Floor,Kind,System,Material,Diameter_mm,Length_m,Estimated_m,Rate_EUR_m,Cost_EUR,Elements',
      ]
      for (const r of installation().rows)
        if (scope === '*' || scope === r.floor)
          lines.push(
            [
              r.floor,
              r.kind,
              r.system,
              r.material ?? '',
              r.diameterMm ?? '',
              r.lengthM,
              r.estimatedM,
              r.rateEUR ?? '',
              r.costEUR ?? '',
              r.elements.join(' '),
            ].join(','),
          )
      download(lines, 'tubes-cables')
    }
    tools.append(title, csv)
    const wrap = document.createElement('div')
    wrap.style.overflow = 'auto'
    const table = document.createElement('table')
    const line = (values: string[], cell: 'td' | 'th', color?: number) => {
      const tr = document.createElement('tr')
      for (const [i, value] of values.entries()) {
        const td = document.createElement(cell)
        td.textContent = value
        if (i < 3) td.style.textAlign = 'left'
        tr.append(td)
      }
      if (color !== undefined)
        (tr.firstElementChild as HTMLElement).style.borderLeft =
          '6px solid #' + color.toString(16).padStart(6, '0')
      table.append(tr)
    }
    line(
      [
        t('System', 'Sistema'),
        t('Item', 'Artigo'),
        'Material',
        'Ø mm',
        'm',
        t('Estimated m', 'm estimados'),
        t('Rate', 'Preço'),
        t('Subtotal', 'Subtotal'),
      ],
      'th',
    )
    for (const r of rows)
      line(
        [
          systemLabel(r.system),
          r.kind === 'tube' ? t('Tube', 'Tubo') : t('Cable', 'Cabo'),
          r.material ?? '—',
          r.diameterMm === null ? '—' : String(r.diameterMm),
          r.lengthM.toFixed(1),
          r.estimatedM ? r.estimatedM.toFixed(1) : '—',
          r.rateEUR === null ? '—' : euro.format(r.rateEUR) + '/m',
          r.costEUR === null ? t('Unpriced', 'Sem preço') : euro.format(r.costEUR),
        ],
        'td',
        systemColors[r.system],
      )
    wrap.append(table)
    const note = document.createElement('p')
    note.textContent = t(
      'Estimated runs follow the ceiling or floor in straight lines, around no obstacles. Hidden tubes are counted. Waste, bends and fittings are not included.',
      'Os troços estimados seguem o teto ou o pavimento em linhas retas, sem desvios de obstáculos. Os tubos ocultos também contam. Não inclui desperdícios, curvas nem acessórios.',
    )
    const open = installation().unrouted
    if (open.length)
      note.textContent +=
        ' ' +
        t('No source on the floor for: ', 'Sem origem no piso para: ') +
        open.map((u) => u.element + ' (' + systemLabel(u.system) + ')').join(', ') +
        '.'
    box.append(tools, wrap, note)
  }
  const plates = new Map<string, Roof>()
  const slabOf = new WeakMap<T.Object3D, Roof>()
  const roofs = new Map<Floor, Roof>()
  const details = () =>
    detailSchedule(model).filter((r) => $('#scope').value === '*' || r.floor === $('#scope').value)
  type Detail = ReturnType<typeof details>[number]
  function columns(r: Detail) {
    return r.kind === 'roof'
      ? [r.floor, r.id, '', 'roof', '', '', '', r.grossArea, '', r.volume]
      : [
          r.floor,
          r.id,
          r.host,
          r.kind,
          r.swing ?? '',
          r.frame * 1000,
          r.frameLength,
          r.grossArea,
          r.netArea,
          '',
        ]
  }
  function locate(r: Detail) {
    const floor = model.floors.find((f) => f.name === r.floor)!
    $('#level').value = r.floor
    $('#roof').checked = r.kind === 'roof'
    $('#cut').checked = false
    report.close()
    draw()
    fit()
    select(
      r.kind === 'roof'
        ? roofs.get(floor)
        : floor.walls.flatMap((w) => w.openings).find((o) => o.id === r.id),
    )
  }
  $('#detailsCsv').onclick = () => {
    const lines = ['Floor,ID,Host,Kind,Swing,Frame_mm,Stock_m,Gross_m2,Glass_or_leaf_m2,Roof_m3']
    for (const r of details())
      lines.push(
        columns(r)
          .map((x) => (typeof x === 'number' ? Number(x.toFixed(8)) : x))
          .join(','),
      )
    download(lines, 'details')
  }
  function reportData() {
    const schedule = details()
    $('#detailsCsv').disabled = !schedule.length
    $('#details').replaceChildren()
    for (const row of schedule) {
      const tr = $('#details').insertRow()
      columns(row).forEach((value, i) => {
        const cell = tr.insertCell()
        if (i === 1) {
          const button = document.createElement('button')
          button.textContent = row.id
          button.onclick = () => locate(row)
          cell.append(button)
        } else
          cell.textContent = typeof value === 'number' ? String(+value.toFixed(3)) : value || '—'
      })
    }
    const rows = rowsForScope()
    const groups = new Map<string, Takeoff>()
    let subtotal = 0,
      unpriced = 0
    for (const row of rows) {
      const key = row.material + '/' + row.kind
      if (!groups.has(key)) groups.set(key, { ...row, area: 0, volume: 0, mass: 0, cost: 0 })
      const g = groups.get(key)!
      g.area += row.area
      for (const field of ['volume', 'mass', 'cost'] as const)
        g[field] = row[field] === null || g[field] === null ? null : g[field] + row[field]
      if (row.cost === null) unpriced++
      else subtotal += row.cost
    }
    const body = $('#items')
    body.replaceChildren()
    for (const g of groups.values()) {
      const m = materials.get(g.material)!
      const tr = document.createElement('tr')
      const values = [
        materialLabel(g.material),
        g.kind,
        fmt(g.area),
        fmt(g.volume),
        fmt(g.mass),
        m.price === null ? '—' : euro.format(m.price) + '/' + (m.unit === 'm2' ? 'm²' : 'm³'),
        g.cost === null ? t('Unpriced', 'Sem preço') : euro.format(g.cost),
      ]
      for (const value of values) {
        const td = document.createElement('td')
        td.textContent = value
        tr.append(td)
      }
      tr.cells[0]!.style.borderLeft = '6px solid ' + m.color
      body.append(tr)
    }
    const installed = installationRows()
    subtotal += installed.reduce((n, r) => n + (r.costEUR ?? 0), 0)
    reportInstallation(installed, euro)
    $('#sum').textContent = rows.length || installed.some((r) => r.costEUR !== null)
      ? euro.format(subtotal)
      : t('No assignments', 'Sem atribuições')
    const floors = model.floors.filter(
      (f) => $('#scope').value === '*' || f.name === $('#scope').value,
    )
    const bare = floors.flatMap((f) => f.walls).filter((w) => !w.assembly).length
    // A priced suspended ceiling over the whole room stands in for its ceiling finish.
    const hung = new Set(
      floors.flatMap((f) =>
        f.rooms.filter((r) => {
          const area = (f.ceilings ?? [])
            .filter((c) => c.room === r.name && c.materialId)
            .reduce((n, c) => n + c.area, 0)
          return area >= r.area - 1e-6
        }),
      ),
    )
    const finishes = floors
      .flatMap((f) => f.rooms)
      .filter((r) => r.kind === 'room')
      .reduce(
        (n, r) => n + Number(!r.finish) + Number(!r.ceiling && !hung.has(r)),
        0,
      )
    $('#coverage').textContent =
      rows.length +
      t(' entries · ', ' entradas · ') +
      unpriced +
      t(' unpriced · ', ' sem preço · ') +
      bare +
      t(' unassigned walls · ', ' paredes sem atribuição · ') +
      finishes +
      t(' unassigned room finishes', ' acabamentos de compartimento sem atribuição')
    $('#csv').disabled = !rows.length
  }
  $('#scope').onchange = reportData
  $('#takeoff').onclick = () => {
    $('#scope').replaceChildren(
      new Option(t('Whole building', 'Todo o edifício'), '*'),
      ...model.floors.map((f) => new Option(f.name, f.name)),
    )
    $('#scope').value = $('#level').value
    reportData()
    report.showModal()
  }
  $('#csv').onclick = () => {
    const lines = ['Floor,Source,Kind,Material,Area_m2,Volume_m3,Mass_kg,Rate_EUR,Unit,Cost_EUR']
    for (const r of rowsForScope()) {
      const m = materials.get(r.material)!
      lines.push(
        [r.floor, r.source, r.kind, r.material, r.area, r.volume, r.mass, m.price, m.unit, r.cost]
          .map((x) => (typeof x === 'number' ? Number(x.toFixed(8)) : x))
          .join(','),
      )
    }
    download(lines, 'materials')
  }
  function download(lines: string[], suffix: string) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv' }))
    a.download = model.building + '-' + suffix + '.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  let selected: string | null = null
  function keyOf(item: Entity | undefined | null) {
    if(item&&"nativeKey" in item)return item.nativeKey
    if (item)
      for (const f of model.floors) {
        for (const [key, p] of plates) if (p === item) return key
        if (roofs.get(f) === item) return f.name + '.@roof'
        if ('name' in item && f.rooms.includes(item)) return f.name + '.' + item.name
        if (
          'id' in item &&
          (f.members?.some((m) => m === item) ||
            f.ceilings?.some((c) => c === item) ||
            f.underfloor?.some((u) => u === item) ||
            f.tiling?.some((t) => t === item) ||
            f.forms?.some(g=>g===item)||f.shutters?.some((s) => s === item) ||
            f.sills?.some((s) => s === item) ||
            f.slats?.some((s) => s === item) ||
            f.stair === item ||
            f.walls.some((w) => w === item || w.openings.some((o) => o === item)))
        )
          return f.name + '.' + item.id
      }
    return null
  }
  function highlight(id: string | null, reveal = false) {
    selected = id
    const floor = model?.floors.find((f) => id?.startsWith(f.name + '.'))
    if (!floor || !id) {
      select(null, false)
      return
    }
    const local = id.slice(floor.name.length + 1)
    if (reveal) {
      const level = $('#level')
      const switchFloor =
        level.value !== floor.name &&
        (level.value !== '*' || (floor.elevation < 0 && $('#site').ariaPressed === 'true'))
      if (switchFloor) level.value = floor.name
      const roof = local === '@roof'||!!floor.forms?.some(g=>g.id===local&&g.role==='roof')
      // Suspended ceilings are drawn in the ceiling view only.
      const hung = !!floor.ceilings?.some((c) => c.id === local) && !$('#ceiling').checked
      if (switchFloor || hung || $('#roof').checked !== roof) {
        $('#roof').checked = roof
        if (hung) $('#ceiling').checked = true
        draw()
        if (switchFloor) fit()
      }
    }
    const item = nativeOwners.get(id) ?? (local.startsWith('@slab')
      ? plates.get(floor.name + '.' + local)
      : local === '@roof'
        ? roofs.get(floor)
        : (floor.rooms.find((r) => r.name === local) ??
          floor.walls.find((w) => w.id === local) ??
          floor.walls.flatMap((w) => w.openings).find((o) => o.id === local) ??
          floor.members?.find((m) => m.id === local) ??
          floor.ceilings?.find((c) => c.id === local) ??
          floor.underfloor?.find((u) => u.id === local) ??
          floor.tiling?.find((t) => t.id === local) ??
          floor.forms?.find(g=>g.id===local)??floor.shutters?.find((s) => s.id === local) ??
          floor.sills?.find((s) => s.id === local) ??
          floor.slats?.find((s) => s.id === local) ??
          (floor.stair?.id === local ? floor.stair : null)))
    select(item, false)
  }
  function select(item: Entity | null | undefined, notify = true) {
    if (notify && options.onPick && !valid) return
    if (notify && options.onPick && valid) {
      selected = keyOf(item)
      options.onPick(selected)
    }
    for (const obj of meshes)
      obj.material.emissive.setHex(
        item && (owners.get(obj) === item || slabOf.get(obj) === item) ? 0x22584c : 0,
      )
    updateVisual()
    const fmt = (n: number) => +n.toFixed(3)
    $('#info').textContent = !item
      ? ''
      : 'nativeKey' in item ? item.nativeKey.split('/').at(-1)! : 'role' in item?item.id+' · '+fmt(item.volume)+' m³': 'kind' in item && (item.kind === 'roof' || item.kind === 'slab')
        ? (item.kind === 'slab' ? t('Slab', 'Laje') : t('Flat roof', 'Cobertura plana')) +
          ' · ' +
          fmt(item.area) +
          ' m² · ' +
          fmt(item.thickness * 1000) +
          ' mm · ' +
          fmt(item.thickness * item.area) +
          ' m³'
        : 'manifold' in item
          ? item.id +
            ' · ' +
            fmt(item.length) +
            t(' m of pipe · ', ' m de tubo · ') +
            fmt(item.spacing * 1000) +
            t(' mm spacing', ' mm de espaçamento')
          : 'embedded' in item
            ? item.id +
              ' · ' +
              item.host +
              ' · ' +
              fmt(item.width * 1000) +
              ' × ' +
              fmt(item.depth * 1000) +
              ' × ' +
              fmt(item.thickness * 1000) +
              ' mm'
          : 'gap' in item
            ? item.id +
              ' · ' +
              item.count +
              t(' slats · ', ' ripas · ') +
              fmt(item.slat * 1000) +
              ' / ' +
              fmt(item.gap * 1000) +
              ' mm'
          : 'mount' in item
            ? item.id + ' · ' + item.host + ' · ' + fmt(item.width * 1000) + ' × ' + fmt(item.height * 1000) + ' mm'
          : 'edges' in item
            ? item.id + ' · ' + item.material + ' · ' + fmt(item.height) + t(' m high', ' m de altura')
          : 'room' in item && 'boundary' in item
            ? item.id +
              ' · ' +
              fmt(item.area) +
              ' m² · ' +
              fmt(item.height) +
              t(' m above floor', ' m acima do piso')
            : 'alongX' in item && 'elevation' in item
          ? item.kind +
            ' ' +
            item.id +
            ' · ' +
            item.elevation +
            t(' m above floor', ' m acima do piso')
          : 'steps' in item
            ? item.id +
              ' · ' +
              item.steps +
              t(' steps · ', ' degraus · ') +
              item.rise +
              t(' m rise', ' m de altura')
            : 'name' in item
              ? item.name +
                ' · ' +
                item.area +
                ' m² · ' +
                fmt(item.perimeter) +
                t(' m perimeter', ' m de perímetro')
              : 'sides' in item
                ? item.id +
                  ' · ' +
                  (item.sides.join(' ↔ ') || t('Independent', 'Independente')) +
                  ' · ' +
                  fmt(item.end - item.start) +
                  ' m × ' +
                  fmt(item.thickness * 1000) +
                  ' mm'
                : item.kind +
                  ' ' +
                  item.id +
                  ' · ' +
                  item.width +
                  ' × ' +
                  item.height +
                  t(' m · sill ', ' m · peitoril ') +
                  item.sill +
                  ' m'
    if (item && 'sill' in item) {
      const d = openingDetail(item)
      $('#info').textContent +=
        ' · ' +
        fmt(d.frame * 1000) +
        t(' mm frame · ', ' mm de aro · ') +
        fmt(d.netArea) +
        ' m² ' +
        (item.kind === 'window' ? t('glass', 'vidro') : t('leaf', 'folha')) +
        (item.swing ? t(' · swing ', ' · abertura ') + item.swing : '')
    }
    if (item && 'assembly' in item && item.assembly) {
      $('#info').textContent +=
        ' · ' + item.assembly + ' · ' + fmt(item.netArea) + t(' m² net', ' m² líquidos')
      const bar = document.createElement('div')
      bar.className = 'layers'
      const legend = []
      for (const layer of assemblies.get(item.assembly)!.layers) {
        const band = document.createElement('div')
        band.style.flex = String(layer.thickness)
        band.style.background = materials.get(layer.material)!.color
        bar.append(band)
        legend.push(materialLabel(layer.material) + ' ' + fmt(layer.thickness * 1000) + ' mm')
      }
      $('#info').append(bar, legend.join(' / '))
    }
    if (item && 'name' in item)
      $('#info').textContent +=
        t(' · Floor ', ' · Pavimento ') +
        (item.finish || '—') +
        t(' · Ceiling ', ' · Teto ') +
        (item.ceiling || '—')
    render()
  }
  function box(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    color: T.ColorRepresentation,
    item: Entity,
    glass = false,
  ) {
    if (Math.min(w, h, d) <= 1e-8) return
    const obj = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshStandardMaterial({ color, transparent: glass, opacity: glass ? 0.52 : 1 }),
    )
    obj.position.set(x, y, z)
    register(obj, item)
    return obj
  }
  const reviewMembers=new Set<string>()
  let activeHost='', activeLeaf=0, leafStart=0
  function drawWall(w: Wall, floor: Floor) {
    if(construction.mode==='terrain'||construction.mode==='perimeter'||construction.mode==='foundation'||construction.mode==='crawlspace'||construction.mode==='ventilation'||construction.mode==='siteWalls'||construction.mode==='rainfall'||construction.mode==='stormwater'||construction.mode==='catchments')return
    const limit =
      (plan
        ? planHeight(floor)
        : $('#cut').checked
          ? floor.height * 0.4
          : floor.height) - (w.baseOffset ?? 0)
    if (limit <= 0) return
    const [x, y] = w.from
    const angle = Math.atan2(w.to[1] - y, w.to[0] - x)
    const dx = Math.cos(angle),
      dy = Math.sin(angle)
    const ink = plan ? 0x253941 : 0xf6f1e7
    const frame = 0x344c51
    let openingShift=0
    function part(
      a: number,
      b: number,
      base: number,
      top: number,
      color: T.ColorRepresentation,
      item: Entity = w,
      depth = w.thickness,
      glass = false,
      centre = 0,
    ) {
      const high = Math.min(top, limit)
      if (base >= high || (plan && top < limit)) return
      const p = (a + b) / 2,
        y = (base + high) / 2
      const u = p - w.start
      const mesh = box(
        b - a,
        high - base,
        depth,
        w.from[0] + u * dx,
        y,
        -w.from[1] - u * dy,
        color,
        item,
        glass,
      )
      if (mesh && item === w && w.mitre) {
        const p = mesh.geometry.getAttribute('position')
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i)
          const k =
            x < 0 ? (a === w.solidStart ? w.mitre[0] : 0) : b === w.solidEnd ? w.mitre[1] : 0
          p.setX(i, x + k * (centre - p.getZ(i)))
        }
        mesh.geometry.computeVertexNormals()
      }
      if (mesh){mesh.rotation.y = angle;if(item!==w)mesh.translateZ(openingShift)}
      return mesh
    }
    const additions=(authored.get(model)??[]).filter(p=>p.floor===floor.name&&(p.wall===w.id||
      (construction.mode==='junctions'&&[w.from,w.to].some(([x,y])=>p.target===floor.name+'/L/'+Number(x.toFixed(6))+','+Number(y.toFixed(6))))))
    const layers = assemblies.get(w.assembly ?? '')?.layers
    // Round end caps close arbitrary-angle joins without projecting square corners.
    const mode=construction.mode
    const sign=w.sides.length===1&&/\.(north|south|east|west)$/.test(w.sides[0]!)?(/\.(north|west)$/.test(w.sides[0]!)?1:-1):(floor.construction?-1:1)
    const mapped=infill(w)
    if(mode==='masonry'&&!mapped)return
    if(mode==='junctions'&&(!mapped||mapped.report.spec.host!==activeHost))return
    let pieces
    if(mapped){
      const parts=['architecture','insulation'].includes(mode)?mapped.net:mapped.units
      pieces=parts.filter(p=>mode==='junctions'?p.phase<=1&&(!activeLeaf||p.y===leafStart):
        mode==='masonry'?p.phase<=1:
        mode==='sequence'?p.phase<=construction.phase:mode==='structure'?p.phase===0:
        mode==='insulation'?p.phase===2:mode!=='drainage'&&mode!=='waterproofing')
    }else try { pieces=components(model,w,construction,remaining) }catch {fallback++}
    if(pieces){
      remaining-=pieces.length
      for(const p of pieces){
        const gap=!mapped&&/^(Bloco|Cofragem)/.test(p.kind)?0.004:0
        const a=w.start+p.x/1000,b=a+p.width/1000,base=p.z/1000
        const mesh=part(a,b-Math.min(gap,(b-a)/2),base,base+p.height/1000-Math.min(gap,p.height/2000),p.color,w,p.depth/1000)
        const spread=mode==='exploded'&&mapped?
          (mapped.report.layers.findIndex((_,i,ls)=>ls.slice(0,i+1).reduce((n,r)=>n+r.mm,0)>p.y)-(mapped.report.layers.length-1)/2)*construction.gap/1000:0
        mesh?.translateZ(sign*((p.y+p.depth/2)/1000-w.thickness/2+spread))
      }
    }
    if(mode==='masonry')return
    if (!mapped && mode==='architecture' && !floor.construction && (!plan || w.height >= limit)) {
      const high = Math.min(limit, w.height)
      for (const [a, b] of [w.from, w.to]) {
        if((authored.get(model)??[]).some(p=>p.floor===floor.name&&p.target===floor.name+'/L/'+Number(a.toFixed(6))+','+Number(b.toFixed(6))))continue
        const cap = new T.Mesh(
          new T.CylinderGeometry(w.thickness / 2, w.thickness / 2, high, 24),
          new T.MeshStandardMaterial({ color: ink }),
        )
        cap.position.set(a, high / 2, -b)
        if (layers?.length === 1) paint(cap, layers[0]!.material)
        register(cap, w)
      }
    }
    if(!pieces)for (const s of w.solids) {
      if (!layers) {
        if(!shown('',insulationIds,construction))continue
        part(s.start, s.end, s.bottom, s.top, ink)
        continue
      }
      let offset = -w.thickness / 2
      for (const [i,layer] of layers.entries()) {
        if(!shown(layer.material,insulationIds,construction)){offset+=layer.thickness;continue}
        const mesh = part(
          s.start,
          s.end,
          s.bottom,
          s.top,
          ink,
          w,
          layer.thickness,
          false,
          offset + layer.thickness / 2,
        )
        if (mesh) {
          const gap=mode==='exploded'?(i-(layers.length-1)/2)*construction.gap/1000:0
          mesh.translateZ(sign * (offset + layer.thickness / 2+gap))
          paint(mesh, layer.material)
        }
        offset += layer.thickness
      }
    }
    if(mode!=='structure'&&mode!=='insulation'&&(mode!=='sequence'||construction.phase>=2))
      for(const r of runs(model))if(r.floor===floor.name&&r.wall===w.id)for(const p of r.pieces){
        if(p.mesh||mode==='drainage')continue
        const bottom=p.z-floor.elevation-(w.baseOffset??0)
        const top=plan||$('#cut').checked?Math.min(limit,bottom+p.height):bottom+p.height
        if(top<=bottom||(plan&&top<limit))continue
        const colour=r.role==='vapour'?0x923aca:r.role==='drip'||r.role==='flashing'?0xc88027:0x1767bb
        const mesh=box(p.width,top-bottom,p.depth,p.x+p.width/2,(bottom+top)/2,-p.y-p.depth/2,colour,w)
        if(mesh&&mode!=='waterproofing')paint(mesh,r.material)
      }
    if(mode==='drainage'||mode==='structure'||(mode==='sequence'&&construction.phase<2))return
    if(mode!=='waterproofing')for(const p of additions){
      const base=p.z-floor.elevation-(w.baseOffset??0),top=Math.min(base+p.height,limit)
      if(top<=base||(plan&&top<limit))continue
      const mesh=box(p.width,top-base,p.depth,p.x+p.width/2,(base+top)/2,-p.y-p.depth/2,0x219e85,w)
      if(mesh&&mode!=='junctions')paint(mesh,p.material)
    }
    if(mode==='sequence'&&construction.phase<3)return
    for (const o of w.openings) {
      const a = w.start + o.offset,
        b = a + o.width,
        lo = o.sill,
        hi = lo + o.height
      const set=placement(o)
      for(const p of set?.pieces??[]){
        if(mode==='waterproofing'&&p.kind!=='headSheet')continue
        if(mode==='insulation'&&p.kind!=='boxFront'&&p.kind!=='boxRear')continue
        openingShift=sign*((p.y+p.depth/2)/1000-w.thickness/2)
        part(a+p.x/1000,a+(p.x+p.width)/1000,lo+p.z/1000,lo+(p.z+p.height)/1000,{boxFront:0xf5c354,boxRear:0xf5c354,boxFinish:0xeee9dd,rail:0x415766,hatch:0x708796,headSheet:0x378994,subframe:0xb98b5f,seal:0x1b3433,flashing:0x8e9da8,drip:0x637b87}[p.kind],o,p.depth/1000)
      }
      if(mode==='insulation'||mode==='waterproofing')continue
      openingShift=sign*(set?.centreMm??0)/1000
      const { frame: f, clearWidth, clearHeight } = openingDetail(o)
      const depth = mapped||additions.some(p=>p.target.startsWith(floor.name+'/'+w.id+'/'+o.id+'/'))?renderFrame(w,o).depth:w.thickness * 0.85
      part(a, a + f, lo, hi, frame, o, depth)
      part(b - f, b, lo, hi, frame, o, depth)
      part(a + f, b - f, hi - f, hi, frame, o, depth)
      if (o.kind === 'window') {
        part(a + f, b - f, lo, lo + f, frame, o, depth)
        if (o.family === 'single') {
          part(a + f, b - f, lo + f, hi - f, 0x68bbcf, o, depth * 0.23, !plan)
          continue
        }
        part((a + b - f) / 2, (a + b + f) / 2, lo + f, hi - f, frame, o, depth)
        const mid = (a + b) / 2
        for (const start of [a + f, mid + f / 2])
          part(start, start + clearWidth / 2, lo + f, hi - f, 0x68bbcf, o, depth * 0.23, !plan)
      } else if (o.family && !o.swing) {
        const mid = (a + b) / 2
        const cuts = o.family === 'double' ? [a + f, mid, b - f] : [a + f, b - f]
        for (let j = 1; j < cuts.length; j++)
          part(
            cuts[j - 1]!,
            cuts[j]!,
            lo,
            hi - f,
            j === 1 ? 0xb58252 : 0xa87647,
            o,
            Math.min(0.04, depth),
          )
      } else if (o.swing && (!plan || limit < hi)) {
        const sign = o.swing === 'left' ? 1 : -1
        const hinge = o.offset + f
        const hx = x + dx * hinge+dy*openingShift,
          hz = -y - dy * hinge+dx*openingShift
        const leafHeight = plan ? 0.035 : Math.min(clearHeight, limit)
        const leaf = box(
          clearWidth,
          leafHeight,
          Math.min(0.04, depth),
          hx - (sign * dy * clearWidth) / 2,
          leafHeight / 2,
          hz - (sign * dx * clearWidth) / 2,
          plan ? ink : 0xb58252,
          o,
        )
        if (leaf) leaf.rotation.y = angle + (sign * Math.PI) / 2
        if (plan) {
          const arc = new T.Mesh(
            new T.RingGeometry(
              Math.max(0, clearWidth - 0.018),
              clearWidth,
              40,
              1,
              angle + Math.min(0, (sign * Math.PI) / 2),
              Math.PI / 2,
            ),
            new T.MeshStandardMaterial({ color: ink }),
          )
          arc.rotation.x = -Math.PI / 2
          arc.position.set(hx, 0.012, hz)
          register(arc, o)
        }
      }
    }
  }
  function outline(outer: XY[], holes: XY[][]) {
    const vectors = (ring: XY[]) => ring.map(([x, y]) => new T.Vector2(x, y))
    const shape = new T.Shape(vectors(outer))
    for (const ring of holes) shape.holes.push(new T.Path(vectors(ring)))
    return shape
  }
  function slab(
    room: Room,
    floor: Floor,
    color: string,
    ceilingView: boolean,
    above: Floor | undefined,
  ) {
    const c = floor.construction
    if (c) {
      // Spatial overlays are pickable surfaces only. A void stays open even when
      // it cuts across a room perimeter. The standalone viewer can omit overlays.
      const regions = c.boundary.length
        ? slabs(floor).flatMap(
            ({ geometry: g }) =>
              options.clipRooms?.([room.boundary], [g.boundary, ...g.voids]) ?? [],
          )
        : [[room.boundary]]
      for (const [outer, ...holes] of regions) {
        if (!outer) continue
        const mesh = new T.Mesh(
          new T.ShapeGeometry(outline(outer, holes)),
          new T.MeshStandardMaterial({
            color,
            side: T.DoubleSide,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          }),
        )
        mesh.rotation.x = -Math.PI / 2
        if (reference.length) mesh.position.y = 0.012
        register(mesh, room)
      }
      return
    }
    const s = ceilingView ? above?.stair : floor.stair
    const { x, y, width: w, depth: d } = room
    if (!s || room.name !== s.room) {
      const shape = new T.Shape(room.boundary.map(([a, b]) => new T.Vector2(a, b)))
      const mesh = new T.Mesh(
        new T.ExtrudeGeometry(shape, { depth: floor.slab, bevelEnabled: false }),
        new T.MeshStandardMaterial({ color, roughness: room.kind === 'pool' ? 0.18 : 0.87 }),
      )
      mesh.rotation.x = -Math.PI / 2
      mesh.position.y = -floor.slab - (room.kind === 'pool' ? 0.06 : 0)
      register(mesh, room)
      return
    }
    const patch = (a: number, b: number, c: number, e: number) =>
      box(c - a, floor.slab, e - b, (a + c) / 2, -floor.slab / 2, -(b + e) / 2, color, room)

    patch(x, y, s.x, y + d)
    patch(s.x + s.width, y, x + w, y + d)
    patch(s.x, y, s.x + s.width, s.y)
    patch(s.x, s.y + s.depth, s.x + s.width, y + d)
  }
  function flight(s: Stair, offset = 0) {
    const run = s.depth / s.steps,
      rise = s.rise / s.steps
    for (let i = 0; i < s.steps; i++) {
      box(
        s.width,
        rise,
        run,
        s.x + s.width / 2,
        offset + (i + 0.5) * rise,
        -s.y - (i + 0.5) * run,
        i % 2 ? 0xb67c53 : 0xd19a6c,
        s,
      )
    }
  }
  // Place a label inside a concave shape even if its area centroid falls outside.
  function labelPoint(room: Room): [number, number] {
    const [cx, cy] = room.centroid
    const p = room.boundary
    let best = 0,
      point: [number, number] = [cx, cy]
    for (const y of [cy, ...p.map((a, i) => (a[1] + p[(i + 1) % p.length]![1]) / 2)]) {
      const cuts: number[] = []
      p.forEach(([ax, ay], i) => {
        const [bx, by] = p[(i + 1) % p.length]!
        if (ay > y !== by > y) cuts.push(ax + ((y - ay) * (bx - ax)) / (by - ay))
      })
      cuts.sort((a, b) => a - b)
      for (let i = 1; i < cuts.length; i += 2) {
        const a = cuts[i - 1]!,
          b = cuts[i]!
        if (y === cy && cx > a && cx < b) return [cx, cy]
        if (b - a > best) {
          best = b - a
          point = [(a + b) / 2, y]
        }
      }
    }
    return point
  }
  const enabled = (d: Discipline) => (!layers.discipline || layers.discipline === d) && !layers.hidden?.includes(d)
  const inDiscipline = (m: Member) => serviceDisciplines(m).some(enabled)
  const visibleService = (m: Member) => layers.services && inDiscipline(m) &&
    (layers.pointsOnly ? m.kind === 'point' : layers.tubes !== false || m.kind !== 'pipe')
  function memberMesh(m: Member) {
    const x = m.x + m.width / 2,
      y = m.elevation + m.height / 2,
      z = -m.y - m.depth / 2
    const system = m.systems?.find(s=>enabled(systemDiscipline(s)))
    const color = system ? systemColors[system] : undefined
    if (m.kind !== 'pipe') {
      const plain = m.kind === 'duct' ? 0x038fa1 : 0x56658a
      if (m.pointType && !m.systems?.some(isCable)) {
        box(m.width, m.height, m.depth, x, y, z, 0xf1f3f1, m)
        return
      }
      box(m.width, m.height, m.depth, x, y, z, reviewMembers.has(m.id)?0xc9542e:(color ?? plain), m)
      return
    }
    const radius = pipeDiameter(m) / 2 + (m.insulation ?? 0),
      length = runLength(m),
      slope = axisRise(m) / length
    const geometry = new T.CylinderGeometry(radius, radius, length, 24)
    if (!m.vertical) {
      if (m.alongX) geometry.rotateZ(Math.PI / 2)
      else geometry.rotateX(Math.PI / 2)
      // Shear the run so its ends stay vertical, as in the IFC solid. North is -z.
      if (slope)
        geometry.applyMatrix4(
          new T.Matrix4().set(
            ...([1, 0, 0, 0] as const),
            ...([m.alongX ? slope : 0, 1, m.alongX ? 0 : -slope, 0] as const),
            ...([0, 0, 1, 0] as const),
            ...([0, 0, 0, 1] as const),
          ),
        )
      geometry.computeVertexNormals()
    }
    const pipe = new T.Mesh(geometry, new T.MeshStandardMaterial({ color: color ?? 0xc07931 }))
    pipe.position.set(x, y, z)
    register(pipe, m)
  }
  const sections: (T.LineLoop<T.BufferGeometry, T.LineBasicMaterial> | T.LineSegments<T.BufferGeometry, T.LineBasicMaterial> | T.InstancedMesh)[] = []
  function clearSections() {
    for (const line of sections) {
      line.geometry.dispose()
      for (const material of [line.material].flat()) material.dispose()
      if (line instanceof T.InstancedMesh) line.dispose()
      group.remove(line)
    }
    sections.length = 0
  }
  let installed: { model: Model; schedule: InstallationSchedule } | null = null
  function installation() {
    if (installed?.model !== model) installed = { model, schedule: installationSchedule(model) }
    return installed.schedule
  }
  /** Estimated tubes from each point to its panel or network. They cannot be selected. */
  function runMeshes(floor: Floor, base: number) {
    const groups = new Map<ServiceSystem, { a: T.Vector3; b: T.Vector3; radius: number }[]>()
    for (const run of installation().runs) {
      if (run.floor !== floor.name) continue
      if (!enabled(systemDiscipline(run.system))) continue
      if ($('#ceiling').checked && !run.path.some((p) => p[2] >= floor.height * 0.7)) continue
      const list = groups.get(run.system) ?? []
      run.path.slice(1).forEach(([x, y, z], i) => {
        const [u, v, w] = run.path[i]!
        list.push({
          a: new T.Vector3(u, base + w, -v),
          b: new T.Vector3(x, base + z, -y),
          // Thin tubes stay visible in plan.
          radius: Math.max(run.diameterMm / 2000, plan ? 0.013 : 0),
        })
      })
      groups.set(run.system, list)
    }
    const up = new T.Vector3(0, 1, 0)
    for (const [system, segments] of groups) {
      const mesh = new T.InstancedMesh(
        new T.CylinderGeometry(1, 1, 1, 10),
        new T.MeshStandardMaterial({
          color: systemColors[system],
          transparent: true,
          opacity: 0.75,
          depthTest: !plan,
        }),
        segments.length,
      )
      segments.forEach(({ a, b, radius }, i) => {
        const along = b.clone().sub(a)
        const length = along.length()
        mesh.setMatrixAt(
          i,
          new T.Matrix4().compose(
            a.clone().add(b).multiplyScalar(0.5),
            new T.Quaternion().setFromUnitVectors(up, along.normalize()),
            new T.Vector3(radius, length, radius),
          ),
        )
      })
      if(layers.fade?.includes(systemDiscipline(system)))mesh.material.opacity=0.15
      mesh.frustumCulled = false
      mesh.renderOrder = 4
      sections.push(mesh)
      group.add(mesh)
    }
  }
  /** The ceiling plan keeps only what hangs near the ceiling. */
  const overhead = (m: Member, floor: Floor) => m.elevation >= floor.height * 0.7
  function ceilingMesh(c: Ceiling) {
    const panel = new T.Mesh(
      new T.ExtrudeGeometry(outline(c.boundary, []), { depth: c.thickness, bevelEnabled: false }),
      new T.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.9 }),
    )
    if (c.materialId) paint(panel, c.materialId)
    panel.rotation.x = -Math.PI / 2
    // Outlines may follow wall axes. In plan, keep the panel below the wall cut.
    panel.position.y = plan ? 0.03 : c.height
    register(panel, c)
  }
  function slatsMesh(floor: Floor, s: Slats) {
    const cut = plan
      ? planHeight(floor)
      : $('#cut').checked
        ? floor.height * 0.4
        : Infinity
    const top = s.base + s.height
    if (s.base >= cut) return
    const drawn = Math.min(top, cut) - s.base
    if (drawn <= 1e-6) return
    for (const p of slatPieces(s)) {
      const mesh = box(
        p.width,
        drawn,
        p.depth,
        p.x + p.width / 2,
        s.base + drawn / 2,
        -(p.y + p.depth / 2),
        0xc4a574,
        s,
      )
      if (mesh && s.materialId) paint(mesh, s.materialId)
    }
  }
  function sillMesh(floor: Floor, s: Sill) {
    const w = floor.walls.find((w) => w.id === s.wall)
    if (!w) return
    const cut = plan
      ? planHeight(floor)
      : $('#cut').checked
        ? floor.height * 0.4
        : Infinity
    // A hair above the finished floor keeps a flush door sill visible.
    const top = (w.baseOffset ?? 0) + s.top + (s.embedded ? 0 : 0.004)
    if (top > cut) return
    const solids=sillSolids(w,s)
    if(solids.length){
      for(const {mesh,kind} of solids){
        const shape=new T.BufferGeometry()
        shape.setAttribute('position',new T.Float32BufferAttribute(mesh.vertices.flatMap(([x,y,z])=>[x,z,-y]),3))
        shape.setIndex(mesh.faces.flat())
        const geometry=shape.toNonIndexed()
        shape.dispose()
        geometry.computeVertexNormals()
        const part=new T.Mesh(geometry,new T.MeshStandardMaterial({color:kind==='stone'?0xbeb9ac:0x417b83,side:T.DoubleSide}))
        if(construction.mode==='junctions'&&floor.name+'/'+w.id===activeHost)part.userData.buildWall=true
        register(part,s)
        if(s.materialId&&kind==='stone')paint(part,s.materialId)
      }
      return
    }
    const angle = Math.atan2(w.to[1] - w.from[1], w.to[0] - w.from[0])
    const along = s.offset + s.width / 2
    const x = w.from[0] + Math.cos(angle) * along - Math.sin(angle) * s.across,
      y = w.from[1] + Math.sin(angle) * along + Math.cos(angle) * s.across
    // The stone is a hair deeper than a wall that it only fills.
    const depth = s.depth + 0.004
    const mesh = box(s.width, s.thickness, depth, x, top - s.thickness / 2, -y, 0xc9c4b8, s)
    if (!mesh) return
    mesh.rotation.y = angle
    if(construction.mode==='junctions'&&floor.name+'/'+w.id===activeHost)mesh.userData.buildWall=true
    if (s.materialId) paint(mesh, s.materialId)
  }
  /** The box above an opening and the lowered part of its curtain. */
  function shutterMesh(floor: Floor, s: Shutter) {
    const w = floor.walls.find((w) => w.id === s.wall)
    const o = w?.openings.find((o) => o.id === s.host)
    if (!w || !o) return
    const base = w.baseOffset ?? 0,
      head = base + o.sill + o.height
    const cut = plan
      ? planHeight(floor)
      : $('#cut').checked
        ? floor.height * 0.4
        : Infinity
    const angle = Math.atan2(w.to[1] - w.from[1], w.to[0] - w.from[0])
    const along = o.offset + o.width / 2
    const set=placement(o),travel=set?.shutters.find(q=>q.id===s.id)
    const active=construction.mode==='junctions'&&floor.name+'/'+w.id===activeHost
    const piece = (low: number, high: number, depth: number, offset: number, color: number,width=s.width) => {
      if (high - low < 1e-6) return
      const x = w.from[0] + Math.cos(angle) * along - Math.sin(angle) * offset,
        y = w.from[1] + Math.sin(angle) * along + Math.cos(angle) * offset
      const mesh = box(width, high - low, depth, x, (low + high) / 2, -y, color, s)
      if(active&&mesh)mesh.userData.buildWall=true
      if (mesh) mesh.rotation.y = angle
      return mesh
    }
    if (plan) {
      // Project the box onto the plan. It hangs above the cut.
      const mesh = piece(cut, cut + 0.01, s.boxDepth, s.boxOffset, 0x8fa3a8)
      if (mesh) {
        mesh.material.transparent = true
        mesh.material.opacity = 0.55
      }
      return
    }
    // A flush box is a hair wider than the wall, so its faces stay visible.
    if (head < cut)
      piece(head+(travel?.lining?.hatch??0)/1000, Math.min(head + s.boxHeight, cut), travel?travel.coreDepthMm/1000:s.boxDepth+0.004, travel?.coreOffset??s.boxOffset, travel?.review?0xc9542e:0xd9dfe0)
    const percent=active&&construction.travel&&construction.travel.target===set?.spec.target?construction.travel.percent:s.closed
    const drop = (travel?travel.travelMm/1000:o.height)*percent/100
    const curtain = piece(
      head - drop,
      Math.min(head, cut),
      CURTAIN,
      travel?.laneOffset??curtainOffset(s, w.thickness),
      travel?.review?0xc9542e:0x73999e,travel?travel.widthMm/1000:s.width,
    )
    if (curtain && s.materialId) paint(curtain, s.materialId)
  }
  /** Thin tiled faces, with the door and window openings cut out. */
  function tilingMesh(floor: Floor, tiling: Tiling) {
    const cut = plan ? planHeight(floor) : $('#cut').checked ? floor.height * 0.4 : floor.height
    const top = Math.min(tiling.base + tiling.height, cut)
    if (top <= tiling.base) return
    for (const { edge, holes, index } of tiledSurfaces(floor, tiling)) {
      if (edge.length < 1e-6) continue
      // Build the face from strips between openings. Openings may touch its border.
      const marks = [0, edge.length, ...holes.flatMap((h) => [h.start, h.end])].sort((a, b) => a - b)
      const shapes: T.Shape[] = []
      const strip = (a: number, b: number, low: number, high: number) => {
        if (b - a < 1e-6 || high - low < 1e-6) return
        shapes.push(
          new T.Shape([
            new T.Vector2(a, low),
            new T.Vector2(b, low),
            new T.Vector2(b, high),
            new T.Vector2(a, high),
          ]),
        )
      }
      marks.slice(1).forEach((b, i) => {
        const a = marks[i]!
        let low = tiling.base
        for (const h of holes
          .filter((h) => h.start < b - 1e-6 && h.end > a + 1e-6)
          .sort((p, q) => p.bottom - q.bottom)) {
          strip(a, b, low, Math.min(h.bottom, top))
          low = Math.max(low, h.top)
        }
        strip(a, b, low, top)
      })
      if (!shapes.length) continue
      const mesh = new T.Mesh(
        new T.ExtrudeGeometry(shapes, { depth: 0.008, bevelEnabled: false }),
        new T.MeshStandardMaterial({ color: 0xe8eef0, roughness: 0.4 }),
      )
      const tile = materials.get(tiling.material)?.tileSize
      paint(mesh, tiling.material, !!tile && !!joints)
      const [dx, dy] = [edge.to[0] - edge.from[0], edge.to[1] - edge.from[1]]
      // Local x follows the wall and local z points out of it, into the room.
      mesh.rotation.y = Math.atan2(dy, dx)
      const inward = [-dy / edge.length, dx / edge.length] as const
      const room = floor.rooms.find((r) => r.name === tiling.room)!
      const turn = Math.sign(
        room.boundary.reduce((n, [x, y], i) => {
          const [u, v] = room.boundary[(i + 1) % room.boundary.length]!
          return n + x * v - u * y
        }, 0),
      )
      const offset = turn > 0 ? 0.008 : 0
      mesh.position.set(
        edge.from[0] + inward[0] * offset,
        0,
        -(edge.from[1] + inward[1] * offset),
      )
      if (tile && showTiles()) {
        const key = floor.name + '.' + tiling.id + '/' + (index + 1)
        tileGrid(mesh, [tile[0]*1000,tile[1]*1000], patterns.get(key),
          {kind:'wall',base:tiling.base,width:edge.length,reverse:turn>0})
      }
      register(mesh, tiling)
    }
  }
  /** Flat ribbon just above the finish, from the flow colour to the return colour. */
  function loopMesh(u: Underfloor) {
    const line: [number, number][] = []
    const runs = loopRuns(u.path)
    runs.forEach(({ from, to, turn }, i) => {
      line.push(from, to)
      const next = runs[i + 1]?.from
      if (!turn || !next) return
      const c = [(to[0] + next[0]) / 2, (to[1] + next[1]) / 2] as const
      for (let k = 1; k < 8; k++) {
        const a = (k / 8) * Math.PI
        line.push([
          c[0] + (to[0] - c[0]) * Math.cos(a) + (turn[0] - c[0]) * Math.sin(a),
          c[1] + (to[1] - c[1]) * Math.cos(a) + (turn[1] - c[1]) * Math.sin(a),
        ])
      }
    })
    const half = Math.max(u.pipeDiameter, 0.024) / 2
    const xyz: number[] = [],
      rgb: number[] = [],
      indices: number[] = []
    const flow = new T.Color(systemColors.heating_flow),
      back = new T.Color(systemColors.heating_return)
    line.forEach(([x, y], i) => {
      const [px, py] = line[i - 1] ?? [x, y],
        [qx, qy] = line[i + 1] ?? [x, y]
      const length = Math.hypot(qx - px, qy - py) || 1
      const nx = (-(qy - py) / length) * half,
        ny = ((qx - px) / length) * half
      const color = flow.clone().lerp(back, i / (line.length - 1))
      for (const side of [1, -1]) {
        xyz.push(x + side * nx, 0, -(y + side * ny))
        rgb.push(color.r, color.g, color.b)
      }
      if (i) indices.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1)
    })
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const mesh = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }),
    )
    mesh.position.y = 0.02
    register(mesh, u)
  }
  /** Plan marks, circuits from their panel and commands. The lines are logical, not routes.
   * The ceiling plan leaves the links out. */
  function pointMap(floor: Floor, base: number) {
    const ceiling = $('#ceiling').checked
    const members = new Map((floor.members ?? []).map((m) => [floor.name + '.' + m.id, m]))
    const centre = (m: Member) =>
      new T.Vector3(m.x + m.width / 2, base + floor.height, -m.y - m.depth / 2)
    // The colour of the cable system that a point shares with its panel.
    const wire = (a: Member, b: Member) => {
      const shared = a.systems?.filter((s) => isCable(s) && b.systems?.includes(s)) ?? []
      return systemColors[shared.includes('electric') ? 'electric' : (shared[0] ?? 'electric')]
    }
    const join = (a: Member, b: Member | undefined, dashed: boolean) => {
      if (!b || layers.pointsOnly || !visibleService(b)) return
      const geometry = new T.BufferGeometry().setFromPoints([centre(a), centre(b)])
      const material = dashed
        ? new T.LineDashedMaterial({ color: 0x2c5f8a, dashSize: 0.12, gapSize: 0.08 })
        : new T.LineBasicMaterial({ color: wire(a, b), opacity: 0.45 })
      material.transparent = true
      material.depthTest = false
      const line = new T.LineSegments(geometry, material)
      if (dashed) line.computeLineDistances()
      line.renderOrder = 5
      sections.push(line)
      group.add(line)
    }
    for (const m of members.values()) {
      if (!m.pointType || !inDiscipline(m)) continue
      if (ceiling && !overhead(m, floor)) continue
      // The estimated tubes replace the straight links to the panel.
      if (m.fedFrom && !ceiling && layers.tubes === false) join(m, members.get(m.fedFrom), false)
      if (!ceiling) for (const to of m.controls ?? []) join(m, members.get(to), true)
      const label = document.createElement('div') as Label
      label.className = 'tag point'
      label.point = centre(m)
      label.span = 9
      label.textContent = pointMark(m.pointType)
      label.title = m.id
      const color = systemColors[m.systems?.find(s=>enabled(systemDiscipline(s))) ?? 'electric'].toString(16).padStart(6, '0')
      label.style.borderColor = '#' + color
      labels.append(label)
    }
  }
  // Intersect triangles with the view plane. Half-open intervals avoid duplicate
  // hits at vertices. These strokes are presentation only, never wall solids.
  function sectionOutline(g: ReferenceGroup, base: number, cutMm: number) {
    const points: number[] = []
    const { indices, xyz } = g
    for (let i = 0; i < indices.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = 3 * indices[i + j]!,
          b = 3 * indices[i + ((j + 1) % 3)]!
        const y = xyz[a + 1]!,
          end = xyz[b + 1]!
        if (y < cutMm === end < cutMm) continue
        const t = (cutMm - y) / (end - y)
        const coordinate = (n: number) => (xyz[a + n]! + t * (xyz[b + n]! - xyz[a + n]!)) * 0.001
        points.push(coordinate(0), cutMm * 0.001 + 0.001, coordinate(2))
      }
    }
    if (!points.length) return
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    const line = new T.LineSegments(geometry, new T.LineBasicMaterial({ color: 0x263e43 }))
    line.position.y = base
    sections.push(line)
    group.add(line)
  }
  // IFC context is display-only. Keep its meshes out of authoring and picking.
  function context(index: number, base: number) {
    const colors: Record<string, number> = {
      Wall: 0xeee9db,
      Slab: 0xbab9b2,
      Door: 0xa9704a,
      Window: 0x4d909e,
      Engineering: 0x078a83,
      Beam: 0x777e84,
      Column: 0x767e83,
      Stair: 0xa3a59f,
      FlowSegment: 0x3679ad,
      Railing: 0x435760,
    }
    let count = 0
    for (const g of reference) {
      const visible =
        g.kind === 'FlowSegment'
          ? layers.services && !layers.pointsOnly && layers.tubes !== false && !layers.hidden?.length && !layers.discipline
          : ['Beam', 'Column', 'Member', 'Engineering'].includes(g.kind)
            ? layers.structure
            : layers.architecture
      if (!visible || g.level !== index) continue
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.Float32BufferAttribute(g.xyz, 3))
      geometry.scale(0.001, 0.001, 0.001)
      geometry.setIndex(g.indices)
      const glass = g.kind === 'Window'
      const material = new T.MeshStandardMaterial({
        color: g.kind==='ReviewWall'?0xff6026:colors[g.kind] ?? 0xb0a899,
        emissive:g.kind==='ReviewWall'?0x661900:0,
        side: T.DoubleSide,
        flatShading: true,
        transparent: glass || g.kind==='Engineering',
        opacity: g.kind==='Engineering' ? 0.68 : glass ? 0.62 : 1,
      })
      if (plan || $('#cut').checked) {
        renderer.localClippingEnabled = true
        const cutMm = 1200
        material.clippingPlanes = [new T.Plane(new T.Vector3(0, -1, 0), base + cutMm / 1000)]
        if (['Wall', 'Column', 'Door', 'Window'].includes(g.kind)) sectionOutline(g, base, cutMm)
      }
      const mesh = new T.Mesh(geometry, material)
      mesh.userData.layer=['Beam','Column','Member','Engineering'].includes(g.kind)?'structure':g.kind==='FlowSegment'?'flow':'architecture'
      if (g.kind==='Engineering') {
        references.set(mesh,g)
        mesh.raycast=()=>{}
      } else if (options.onReferencePick && ['Wall', 'ReviewWall','Door', 'Window'].includes(g.kind))
        references.set(mesh, g)
      else mesh.raycast = () => {}
      meshes.push(mesh)
      group.add(mesh)
      count += g.ids.length
    }
    return count
  }
  function draw() {
    excavationBounds.makeEmpty()
    remaining=3000
    fallback=0
    const mode=construction.mode
    const isolated=mode==='terrain'||mode==='perimeter'||mode==='foundation'||mode==='crawlspace'||mode==='ventilation'||mode==='siteWalls'||mode==='rainfall'||mode==='stormwater'||mode==='catchments'||mode==='drainage'||mode==='insulation'||mode==='waterproofing'
    const mappedWalls=masonry(model)
    const active=mappedWalls.find(r=>r.spec.host===construction.junctionHost)??mappedWalls[0]
    activeHost=active?.spec.host??''
    reviewMembers.clear()
    if(mode==='junctions'){
      const review=frameJunctions(model).find(r=>r.host===activeHost)
      for(const p of review?.faces??[])if(p.review)reviewMembers.add(p.member)
      for(const p of review?.contacts??[])if(p.status!=='full')reviewMembers.add(p.member)
      for(const o of review?.openings??[])if(o.lintel?.review)reviewMembers.add(o.lintel.beam)
    }
    activeLeaf=active?.layers.find(l=>l.index+1===construction.leaf&&['thermal','brick'].includes(l.kind))?construction.leaf!:0
    leafStart=active?.layers.slice(0,activeLeaf-1).reduce((sum,l)=>sum+l.mm,0)??0
    const bare=isolated||mode==='junctions'||mode==='masonry'||mode==='structure'||(mode==='sequence'&&construction.phase<3)
    layers=mode==='architecture'?requested:{...requested,architecture:mode!=='services',structure:!isolated&&mode!=='services',services:mode==='services'}
    canvas.dataset.construction=mode
    for (const obj of meshes) {
      obj.geometry.dispose()
      obj.material.dispose()
    }
    planes.clear()
    roofs.clear()
    plates.clear()
    clearSections()
    group.clear()
    refreshFurniture()
    nativeOwners.clear()
    meshes.length = 0
    labels.replaceChildren()
    $('footer').replaceChildren()
    const all = !plan && $('#level').value === '*'
    $('#site').hidden =
      !all ||
      !model.floors.some((f) => f.elevation < 0) ||
      !model.floors.some((f) => f.elevation >= 0)
    $('#roof').disabled = !model.floors.some(
      (f)=>(f.roofThickness||catchments(model).some(c=>c.spec.floor===f.name)||f.forms?.some(g=>g.role==='roof')) && (all || f.name === $('#level').value),
    )
    const focus = Math.max(
      0,
      model.floors.findIndex((f) => f.name === $('#level').value),
    )
    if (joints) joints.parentElement!.hidden = plan || $('#ceiling').checked || !model.materials.some(m=>m.tileSize)
    if (heightField) {
      heightField.parentElement!.hidden = !plan
      const floor = model.floors[focus]!
      heightField.max = String(floor.height)
      heightField.value = String(Number(planHeight(floor).toFixed(3)))
    }
    $('#site').disabled = $('#explode').ariaPressed === 'true'
    $('#explode').disabled = $('#ghost').disabled = !all || model.floors.length === 1
    const spread = all && $('#explode').ariaPressed === 'true'
    drawSite(spread)
    const ghost = all && $('#ghost').ariaPressed === 'true'
    let referenced = 0
    let slabArea = 0,
      area = 0,
      count = 0
    const footings=foundations(model),protection=perimeterReview(model)
    const clashes = findClashes(model)
    model.floors.forEach((floor, index) => {
      if (!all && index !== focus) return
      if (!$('#site').hidden && $('#site').ariaPressed === 'true' && floor.elevation < 0 && !spread)
        return
      const base = floor.elevation + (spread ? index * 4 : 0)
      const first = meshes.length
      if(mode==='architecture')referenced += context(index, base)
      const thickness = floor.roofThickness
      const covered = thickness && $('#roof').checked
      if (!covered) planes.set(floor.name, base)
      const hidden = new Set(layers.hiddenKeys ?? [])
      const listed = slabs(floor)
      if(mode==='siteWalls'||(mode==='architecture'&&layers.architecture))for(const r of siteWalls(model))if(r.spec.floor===floor.name){
        for(const p of r.pieces){
          const geometry=new T.BufferGeometry()
          const travel=mode==='siteWalls'?(construction.gate??0)/100:0
          const a=p.gate&&p.gate.type!=='sliding'?travel*Math.PI/2:0
          const slide=p.gate?.type==='sliding'?travel*p.gate.width/1000:0
          const shift=slide?(Math.max(r.spec.post,r.spec.width)+p.w+40)/2000:0
          const px=(r.origin[0]+r.ux*p.a)/1000,py=(r.origin[1]+r.uy*p.a)/1000
          const vertices=p.mesh.vertices.flatMap(([x,y,z])=>[
            px+Math.cos(a)*(x-px)-Math.sin(a)*(y-py)+slide*r.ux-shift*r.uy,z,
            -(py+Math.sin(a)*(x-px)+Math.cos(a)*(y-py)+slide*r.uy+shift*r.ux)])
          geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
          geometry.setIndex(p.mesh.faces.flat())
          const flat=geometry.toNonIndexed()
          geometry.dispose();flat.computeVertexNormals()
          const wire=p.role==='panel'&&r.spec.kind==='mesh'
          const alert=mode==='siteWalls'&&p.role==='footing'&&r.issues.some(i=>i.includes(':'))
          const mesh=new T.Mesh(flat,new T.MeshStandardMaterial({color:alert?'#c44226':p.color,transparent:wire,opacity:wire?.4:1,side:T.DoubleSide}))
          mesh.userData.buildWall=true
          native(mesh,floor.name+'.@siteWall/'+r.spec.id)
        }
      }
        const grid=model.routingMm?.terrain
        if(grid?.floor===floor.name && (mode==='terrain'||mode==='services'||(mode==='architecture'&&requested.services&&!plan))){
          const key=floor.name+'.@terrain/'+grid.id
          function drawSitePart(part:ReturnType<typeof formMesh>,id:string,color:number,opacity=1,wireframe=false,flatShading=false){
            const g=new T.BufferGeometry()
            g.setAttribute('position',new T.Float32BufferAttribute(part.vertices.flatMap(([x,y,z])=>[x,z,-y]),3))
            g.setIndex(part.faces.flat());g.computeVertexNormals()
            native(new T.Mesh(g,new T.MeshStandardMaterial({color,side:T.DoubleSide,wireframe,flatShading,transparent:opacity<1,opacity,depthWrite:opacity===1})),id)
          }
          if(mode==='terrain'){
            const stage=construction.surface??'both'
            const working=stage==='excavation'||stage==='backfill'||stage==='shared'
            if(working&&!hidden.has(key)){
              const work=foundationEarthworks(model)
              if(work){
                // Keep one camera frame when comparing the three volumes.
                for(const [x,y,z] of work.excavation.vertices)
                  excavationBounds.expandByPoint(new T.Vector3(x,base+z,-y))
                const mass=work[stage]
                if(mass.faces.length){
                  const color={excavation:0xe28338,backfill:0x259c88,shared:0x9a5bb8}[stage]
                  drawSitePart(mass,key,color,1,false,true)
                }
              }
            }
            for(const phase of ['existing','proposed'] as const)if(stage===phase||stage==='both'||(working&&phase==='proposed')){
              const data=terrainMesh(grid,phase),color=phase==='existing'?0xa76b36:0x148b70
              drawSitePart(data,key,color,working?.055:phase==='existing'&&stage==='both'?.09:.26)
              drawSitePart(data,key,color,working?.13:.65,true)
              if(phase==='proposed'&&!hidden.has(key))for(const {pad,walls} of grading(grid)?.pads??[]){
                const id=key+'/pad/'+pad.id
                if(hidden.has(id))continue
                if(!working||stage==='backfill')for(const wall of walls){
                  for(const piece of wall.pieces)drawSitePart(piece,id,0x92745b)
                  for(const [role,color,opacity] of [['footing',0x85909b,1],['membrane',0x164940,1],['drain',0x146abc,1],['gravel',0xc69c62,.28],['fabric',0x36af95,.15]] as const)
                    for(const piece of wall.layers[role])drawSitePart(piece,id,color,opacity)
                }
                const ring=padRing(pad)
                const vertices=ring.map(([u,v])=>new T.Vector3(u/1000,padZ(pad,[u,v])/1000+.003,-v/1000))
                const geom=new T.BufferGeometry().setFromPoints(vertices)
                if(!working&&pad.vertexLevels&&vertices.length>3){
                  const diagonals=padDiagonals(ring).flatMap(([a,b])=>[vertices[a]!,vertices[b]!])
                  const folds=new T.LineSegments(new T.BufferGeometry().setFromPoints(diagonals),new T.LineBasicMaterial({color:0xc07730}))
                  folds.position.y=base
                  group.add(folds)
                  sections.push(folds)
                }
                const line=new T.LineLoop(geom,new T.LineBasicMaterial({color:0xe37c17}))
                line.position.y=base
                group.add(line)
                sections.push(line)
              }
              if(phase==='existing' && grid.tin && !hidden.has(key)){
                for(const [paths,color] of [[grid.tin.contours,0x126a64],[grid.tin.breaklines,0xc34314]] as const){
                  if(!paths.length)continue
                  const coords:number[]=[]
                  for(const path of paths)for(let k=1;k<path.length;k++){
                    for(const index of [path[k-1]!,path[k]!]){
                      const [x,y,z]=data.vertices[index]!
                      coords.push(x,z,-y)
                    }
                  }
                  const geometry=new T.BufferGeometry()
                  geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3))
                  const lines=new T.LineSegments(geometry,new T.LineBasicMaterial({color,transparent:true,depthWrite:false}))
                  lines.renderOrder=3
                  lines.position.y=base
                  group.add(lines)
                  sections.push(lines)
                }
              }
              if(phase==='existing' && construction.contourMm && !hidden.has(key)){
                const {segments}=gridContours(grid,construction.contourMm)
                const coords=new Float32Array(segments.length*6)
                let i=0
                for(const segment of segments)for(const [x,y,z] of segment){
                  coords[i++]=x/1000
                  coords[i++]=z/1000
                  coords[i++]=-y/1000
                }
                const geometry=new T.BufferGeometry()
                geometry.setAttribute('position',new T.BufferAttribute(coords,3))
                const lines=new T.LineSegments(geometry,new T.LineBasicMaterial({color:grid.tin?0x729194:0x126a64}))
                lines.position.y=base
                group.add(lines)
                sections.push(lines)
              }
            }
            const review=terrainReview(model)!
            if(!working)for(const run of review.runs){
              const id=run.id.startsWith('Buried/')?key+'/buried/'+run.id.slice(7):key
              for(const p of run.segments)drawSitePart(drainMesh(p.a,p.b,run.diameter),id,run.id===construction.route?0x075bc6:run.low?0xc58521:0x256874)
            }
            if(!working)for(const network of stormwater(model))if(network.floor===grid.floor)
              for(const box of network.boxes)drawSitePart(box.mesh,key,0x516671,.72)
            if(!working)for(const hit of review.clashes.results){
              const dot=new T.Mesh(new T.SphereGeometry(.14,16,10),new T.MeshStandardMaterial({color:hit.status==='collision'?0xd33928:0xf8a52a}))
              const [x,y,z]=hit.first
              dot.position.set(x/1000,z/1000,-y/1000)
              native(dot,key)
            }
          }else for(const d of grid.buried)for(const [i,p] of d.path.slice(1).entries())
            drawSitePart(drainMesh(d.path[i]!,p,d.diameter),key+'/buried/'+d.id,0x1263ab)
        }
        if(mode==='terrain'||mode==='perimeter'||mode==='foundation'||mode==='structure'||mode==='crawlspace'||(mode==='architecture'&&layers.structure&&!plan)){
          for(const s of footings)if(s.floor===floor.name)for(const h of s.members){
            const prefix=floor.name+'.@foundation/'+s.id+'/'
            function solid(key:string,m:ReturnType<typeof formMesh>,color:number,opacity=1){
              const g=new T.BufferGeometry()
              g.setAttribute('position',new T.Float32BufferAttribute(m.faces.flatMap(f=>f.flatMap(i=>{const [x,y,z]=m.vertices[i]!;return [x,z,-y]})),3))
              g.computeVertexNormals()
              const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color,side:T.DoubleSide,transparent:opacity<1,opacity,depthWrite:opacity===1}))
              native(mesh,prefix+key)
            }
            if(mode!=='terrain'&&h===s.members[0]){
              const review=protection.find(q=>q.id===s.id)!
              for(const l of review.liners)solid('membrane/'+l.id,foundationMesh(l.skin,l.holes),l.issues.length?0xe56427:0x068779)
              for(const d of review.drains)for(const p of d.segments){
                const key='perimeterDrain/'+d.id
                solid(key,drainMesh(p.a,p.b,d.diameter),d.issues.length?0xda4223:0x0272b4)
                const width=d.diameter+2*d.gravel
                if(mode==='perimeter'&&d.gravel)solid(key,drainMesh(p.a,p.b,width,width),d.fabric?0x39847f:0xc1aa72,.22)
              }
              if(mode==='perimeter')for(const network of stormwater(model))if(network.floor===floor.name){
                for(const d of review.drains.filter(d=>d.network===network.spec.roof)){
                  for(const b of network.boxes)if(d.pathToOutfall.includes(b.id))solid('perimeterDrain/'+d.id,b.mesh,0x6a8188,.65)
                  for(const p of network.pipes)if(d.pathToOutfall.includes(p.from))solid('perimeterDrain/'+d.id,p.mesh,0x375979)
                }
              }
            }
            const conflict=h.crossings.some(c=>c.status!=='fits')
            const color={retaining:0x98b1b2,pad:0x847983,strip:0x948977,beam:0x647e91,raft:0xc2b7a5}[h.kind]
            solid('member/'+h.id,foundationMesh(h,h.holes),mode==='foundation'&&conflict?0xcb7056:color,mode==='terrain'?.48:mode==='perimeter'?.33:mode==='crawlspace'?.27:1)
            for(const o of h.holes){
              const bad=h.crossings.some(c=>c.opening===o.id&&c.status!=='fits')
              if(o.sleeve)solid('opening/'+o.id,foundationMesh(h,[o],'sleeve'),bad?0xe43820:o.issues.length?0xe29837:0x007665)
              if(mode==='foundation')solid('opening/'+o.id,foundationMesh(h,[o],'bore'),bad?0xff3f19:0x00a89a,.24)
            }
          }
        }
        if(mode==='terrain'||mode==='foundation'||mode==='crawlspace'||(mode==='architecture'&&layers.architecture&&!plan)){
          for(const s of crawlspaces(model))if(s.floor===floor.name){
            const prefix=floor.name+'.@crawlspace/'+s.id+'/'
            if(mode!=='terrain'&&mode!=='foundation')for(const z of s.zones){
              const [w,d]=z.size
              const color=z.status==='isolated'?0xbf4030:z.status==='multiple'?0x128980:0xd99131
              const volume=new T.Mesh(new T.BoxGeometry(w/1000,s.height/1000,d/1000),new T.MeshStandardMaterial({color,transparent:true,opacity:.18,depthWrite:false}))
              volume.position.set((z.at[0]+w/2)/1000,(s.ground+s.underside)/2000,-(z.at[1]+d/2)/1000)
              native(volume,prefix+'zone/'+z.id)
              const frame=new T.LineSegments(new T.EdgesGeometry(volume.geometry),new T.LineBasicMaterial({color}))
              frame.position.copy(volume.position);group.add(frame);sections.push(frame)
            }
            for(const {vent:v,mesh:m} of crawlDucts(s)){
              const g=new T.BufferGeometry()
              g.setAttribute('position',new T.Float32BufferAttribute(m.faces.flatMap(f=>f.flatMap(i=>{const [x,y,z]=m.vertices[i]!;return [x,z,-y]})),3))
              g.computeVertexNormals()
              const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color:!v.open?0xd33c28:v.to?0x2964ce:v.mode==='embedded'?0x815bba:0x007767,side:T.DoubleSide}))
              native(mesh,prefix+(v.to?'passage/':'vent/')+v.id)
            }
          }
        }
        if(mode==='ventilation'){
          for(const room of floor.rooms){
            const outline=new T.Shape(room.boundary.map(([x,y])=>new T.Vector2(x,y)))
            const plate=new T.Mesh(new T.ShapeGeometry(outline),new T.MeshStandardMaterial({color:0xa9c5c6,transparent:true,opacity:.38,side:T.DoubleSide,depthWrite:false}))
            plate.rotation.x=-Math.PI/2
            plate.userData.buildWall=true
            plate.raycast=()=>{}
            meshes.push(plate);group.add(plate)
            const line=new T.LineLoop(new T.BufferGeometry().setFromPoints(room.boundary.map(([x,y])=>new T.Vector3(x,0,-y))),new T.LineBasicMaterial({color:0x729295}))
            sections.push(line)
            group.add(line)
          }
        }
        if(mode==='ventilation'||(layers.services&&enabled('HVAC'))){
          for(const s of ventilation(model))if(s.floor===floor.name)for(const p of airGeometry(s)){
            if(mode!=='ventilation'&&(layers.pointsOnly||layers.tubes===false)&&(p.duct||p.role==='junction'))continue
            const g=new T.BufferGeometry()
            g.setAttribute('position',new T.Float32BufferAttribute(p.mesh.faces.flatMap(face=>face.flatMap(i=>{
              const [x,y,z]=p.mesh.vertices[i]!
              return [x,z,-y]
            })),3))
            g.computeVertexNormals()
            const color=p.role==='unit'?0x39435d:p.role==='junction'?0x8699a2:['intake','supply'].includes(p.role)?0x009d9f:0xe37839
            const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color,side:T.DoubleSide}))
            mesh.userData.buildWall=true
            native(mesh,floor.name+'.@ventilation/'+s.id+(p.duct?'/duct/':'/node/')+p.id)
          }
        }
        if((mode==='ventilation'||mode==='stormwater')&&index===(all?0:focus)){
          for(const s of model.routingMm?.shafts??[]){
            const [x,y,z]=s.at,[w,d,h]=s.size
            const mesh=new T.Mesh(new T.BoxGeometry(w/1000,h/1000,d/1000),new T.MeshStandardMaterial({color:0x008878,transparent:true,opacity:.18,depthWrite:false,side:T.DoubleSide}))
            mesh.position.set((x+w/2)/1000,(z+h/2)/1000-floor.elevation,-(y+d/2)/1000)
            mesh.userData.buildWall=true
            native(mesh,model.floors[0]!.name+'.@serviceShaft/'+s.id)
          }
        }
        if(mode==='siteWalls'||mode==='rainfall'||mode==='stormwater'||mode==='services' ||(mode==='architecture'&&requested.services&&!plan&&!$('#cut').checked))
          for(const n of stormwater(model))if(n.floor===floor.name){
            const c=catchments(model).find(c=>c.spec.id===n.spec.roof)!
            for(const mesh of stormMeshes(n,c,mode==='stormwater'||mode==='rainfall',mode==='rainfall'?rainfall(model).find(r=>r.spec.roof===n.spec.roof)?.pipes??[]:undefined)){
              mesh.userData.buildWall=true
              native(mesh,mesh.userData.routeKey?floor.name+'.@stormwater/'+n.spec.roof+'/'+mesh.userData.routeKey:floor.name+'.@catchment/'+c.spec.id)
            }
          }
      if (layers.architecture) {
        const lights=skylights(model).filter(l=>l.floor===floor.name)
        if(mode==='catchments'||(mode==='architecture'&&$('#roof').checked&&!plan&&!$('#cut').checked))
          for(const l of lights)for(const p of l.parts){
            const g=new T.BufferGeometry()
            g.setAttribute('position',new T.Float32BufferAttribute(p.mesh.vertices.flatMap(([x,y,z])=>[x,z,-y]),3))
            g.setIndex(p.mesh.faces.flat())
            g.computeVertexNormals()
            const glass=p.kind==='glass'
            const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color:p.color,side:T.DoubleSide,transparent:glass,opacity:glass?.44:1,roughness:glass?.12:.76}))
            mesh.userData.buildWall=true
            native(mesh,floor.name+'.@skylight/'+l.spec.id)
          }
        if(mode==='catchments'||(mode==='architecture'&&$('#roof').checked&&!plan&&!$('#cut').checked))
          for(const c of catchments(model))if(c.spec.floor===floor.name){
            for(const mesh of roofMeshes(c,mode==='catchments')){
              mesh.userData.buildWall=true
              native(mesh,floor.name+'.@catchment/'+c.spec.id)
            }
          }
        if(mode!=='rainfall'&&mode!=='stormwater'&&mode!=='catchments'&&(mode==='drainage'||(!plan&&!$('#cut').checked))&&mode!=='structure'&&mode!=='insulation'&&(mode!=='sequence'||construction.phase>=2))
        for(const d of drainage(model))if(d.floor===floor.name){
          let partKey=floor.name+".@roofSheet/"+d.roof
          function show(mesh:Mesh){
            mesh.userData.buildWall=true
            native(mesh,partKey)
          }
          function surface(m:ReturnType<typeof formMesh>,color:number){
            const g=new T.BufferGeometry()
            g.setAttribute('position',new T.Float32BufferAttribute(m.faces.flatMap(f=>f.flatMap(i=>{const [x,y,z]=m.vertices[i]!;return [x,z,-y]})),3))
            g.computeVertexNormals()
            show(new T.Mesh(g,new T.MeshStandardMaterial({color,side:T.DoubleSide})))
          }
          for(const p of runs(model).find(r=>r.id===d.roof)!.pieces)surface(p.mesh!,mode==='architecture'?0x56646c:0x327da0)
          for(const p of d.parts){partKey=floor.name+'.@drainage/'+d.roof+'/part/'+p.kind;surface(p.mesh,p.kind==='outlet'?0xf0af45:0x28465a)}
          if(mode!=='drainage')continue
          const pt=(p:number[],lift:number)=>new T.Vector3(p[0]!,p[2]!+lift,-p[1]!)
          const signal=d.issues.length?0xff6126:0x23db98
          function arrow(a:T.Vector3,b:T.Vector3,c:number){
            const dir=b.clone().sub(a),len=dir.length()
            if(len<.2)return
            dir.normalize()
            const mat=()=>new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:.45})
            const head=new T.Mesh(new T.ConeGeometry(.085,.18,12),mat())
            head.position.copy(b).addScaledVector(dir,-.09)
            head.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir)
            const shaft=new T.Mesh(new T.CylinderGeometry(.017,.017,len-.18,8),mat())
            shaft.position.copy(a).addScaledVector(dir,(len-.18)/2)
            shaft.quaternion.copy(head.quaternion)
            show(head);show(shaft)
          }
          for(const [a,b,c,e] of d.flow){
            const start=pt(a!, .075),end=pt(b!, .075)
            if(d.slope)arrow(start.clone().lerp(end,d.slope>0?.15:.85),start.clone().lerp(end,d.slope>0?.85:.15),0xffffff)
            if(d.gutterSlope)arrow(pt(c!,d.width/1000+.1),pt(e!,d.width/1000+.1),signal)
          }
          const marker=new T.Mesh(new T.SphereGeometry(.105),new T.MeshStandardMaterial({color:signal,emissive:signal,emissiveIntensity:.35}))
          marker.position.copy(pt(d.flow[0]![3]!,d.width/1000+.1))
          show(marker)
        }
        for(const g of floor.forms??[]){
          if(g.role==='roof'&&!$('#roof').checked)continue
          const renderPart = (mesh: ReturnType<typeof formMesh>, color: string | number, glass = false) => {
            const cut = plan ? planHeight(floor) : 1.2
            let clip = plan || $('#cut').checked
            if (plan && g.role === 'wall') {
              const section = planSection(mesh, cut)
              if (section.faces.length) {
                mesh = section
                clip = false
                glass = false
              } else if (!mesh.vertices.every(p => p[2] <= cut)) return
            }
            const shape = new T.BufferGeometry()
            shape.setAttribute('position', new T.Float32BufferAttribute(mesh.vertices.flatMap(([x,y,z]) => [x,z,-y]), 3))
            shape.setIndex(mesh.faces.flat())
            const geometry = shape.toNonIndexed()
            shape.dispose()
            geometry.computeVertexNormals()
            const material = new T.MeshStandardMaterial({
              color, transparent: glass, opacity: glass ? .42 : 1, depthWrite: !glass, side: T.DoubleSide, roughness: .85,
            })
            if (clip) {
              renderer.localClippingEnabled = true
              material.clippingPlanes = [new T.Plane(new T.Vector3(0,-1,0), base + cut)]
            }
            register(new T.Mesh(geometry,material),g)
          }
          const wallColor = plan ? 0x253941 : 0xeee7d8
          const fallback = g.role === 'roof' ? 0x49746e : g.role === 'wall' ? wallColor : 0xb8b8b2
          for (const [index, band] of (g.detailing?.layers ?? [null]).entries())
            renderPart(formMesh(g, index), band ? materials.get(band.material)!.color : fallback)
          for(const part of roofDrainage(g))renderPart(part.mesh,0x40525c)
          for(const {frame,panel,lintel,fill,opening} of hostedParts(g)){
            for(const piece of frame)renderPart(piece,0x354549)
            if(fill.swing&&g.detailing){
              if (plan && (planHeight(floor) <= opening.sill || planHeight(floor) >= opening.head)) continue
              const d=g.detailing
              const center=(i:number)=>{
                const a=d.layers[0]!.stations[i]!,b=d.layers.at(-1)!.stations[i]!
                return [(a[0]+b[2])/2,(a[1]+b[3])/2] as const
              }
              const [x,y]=center(fill.innerStart),[u,v]=center(fill.innerEnd)
              const angle=Math.atan2(v-y,u-x),radius=Math.hypot(u-x,v-y)
              const sign=fill.swing==='left'?1:-1
              const leaf=box(radius,plan?.035:opening.head-fill.frame,Math.min(.045,fill.depth),x-sign*(v-y)/2,plan?.025:(opening.head-fill.frame)/2,-y-sign*(u-x)/2,0xa46b47,g)
              if(leaf)leaf.rotation.y=angle+sign*Math.PI/2
              const arc=new T.Mesh(new T.RingGeometry(Math.max(0,radius-.015),radius,36,1,angle+Math.min(0,sign*Math.PI/2),Math.PI/2),new T.MeshStandardMaterial({color:0x156c69,side:T.DoubleSide}))
              arc.rotation.x=-Math.PI/2;arc.position.set(x,.012,-y);register(arc,g)
            }else renderPart(panel,fill.kind==='window'?0x8bc5df:0x98603f,fill.kind==='window')
            if(lintel)renderPart(lintel,0xb4aca0)
          }
        }
        if ((covered || (mode==='catchments'&&lights.some(l=>!l.depth))) && thickness) {
          const roof: Roof = { kind: 'roof', thickness, area: 0 }
          roofs.set(floor, roof)
          for (const r of floor.rooms) {
            if (r.kind !== 'room') continue
            roof.area += r.area
            const shape = new T.Shape(r.boundary.map(([u, v]) => new T.Vector2(u, v)))
            for(const l of lights)if(l.room===r.name){
              roof.area-=l.planM2
              shape.holes.push(new T.Path(l.ring.map(([x,y])=>new T.Vector2(x,y))))
            }
            const panel = new T.Mesh(
              new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false }),
              new T.MeshStandardMaterial({ color: 0x68828a, roughness: 0.85 }),
            )
            panel.rotation.x = -Math.PI / 2
            panel.position.y = floor.height
            register(panel, roof)
          }
        }
        if (!listed.length && floor.slab > 0 && floor.rooms.length) {
          const plate: Roof = {
            kind: 'slab',
            area: floor.rooms.reduce((n, r) => n + r.area, 0),
            thickness: floor.slab,
          }
          plates.set(floor.name + '.@slab', plate)
        }
        for (const { geometry: c, thickness, id } of listed) {
          slabArea += c.netArea
          const plate: Roof = { kind: 'slab', area: c.netArea, thickness: thickness }
          plates.set(floor.name + '.' + id, plate)
          if (hidden.has(floor.name + '.' + id)) continue
          const mesh = new T.Mesh(
            new T.ExtrudeGeometry(outline(c.boundary, c.voids), {
              depth: thickness,
              bevelEnabled: false,
            }),
            new T.MeshStandardMaterial({ color: plan ? 0xfaf9f6 : 0xb8b8b2, roughness: 0.9 }),
          )
          mesh.rotation.x = -Math.PI / 2
          mesh.position.y = -thickness
          register(mesh, plate)
        }
        for (const w of floor.walls) {
          const start = meshes.length
          drawWall(w, floor)
          for(let j=start;j<meshes.length;j++)meshes[j]!.userData.buildWall=true
          if (w.baseOffset) for (const mesh of meshes.slice(start)) mesh.position.y += w.baseOffset
        }
        floor.rooms.forEach((room, i) => {
          const { x, y, width: w, depth: d } = room,
            color =
              room.kind === 'pool'
                ? '#52bed3'
                : room.kind === 'terrace'
                  ? '#e1d6be'
                  : colors[i % colors.length]!
          if (room.kind === 'room') {
            area += room.area
            count++
          }
          const begin = meshes.length
          slab(room, floor, color, $('#ceiling').checked, model.floors[index + 1])
          const finish = $('#ceiling').checked ? room.ceiling : room.finish
          const tile = finish && materials.get(finish)?.tileSize
          const edges = tile && showTiles() ? roomSurfaces(floor,room).edges : null
          const storey = plates.get(floor.name + '.@slab')
          const hideCover = listed.length
            ? listed.every(({ id }) => hidden.has(floor.name + '.' + id))
            : hidden.has(floor.name + '.@slab')
          for (const mesh of meshes.slice(begin)) {
            if (finish) paint(mesh, finish, !!tile && !!joints)
            else if ($('#ceiling').checked) mesh.material.color.set('#ccd1d0')
            if (edges && tile) {
              const x=Math.min(...edges.map(e=>e.from[0])), y=Math.min(...edges.map(e=>e.from[1]))
              const size: [number,number] = [Math.round(tile[0]*1000),Math.round(tile[1]*1000)]
              const p = patterns.get(floor.name+'.'+room.name+'/floor')
              tileGrid(mesh, size, floorPattern(edges,size,p),
                {kind:'floor',x:Math.round(x*1000)/1000,y:Math.round(y*1000)/1000})
            }
            if (storey && !listed.length) slabOf.set(mesh, storey)
            if (hideCover) mesh.visible = false
          }
          if (!bare && plan && !covered) {
            const label = document.createElement('div') as Label
            label.className = 'tag'
            label.point = new T.Vector3(
              x + w / 2,
              base,
              -y -
                (floor.stair?.room === room.name ||
                model.floors[index + 1]?.stair?.room === room.name
                  ? d * 0.12
                  : d / 2),
            )
            if (room.boundary.length !== 4 || room.kind === 'terrace') {
              const [px, py] = labelPoint(room)
              label.point.set(px, base, -py)
            }
            label.span = w
            label.textContent = room.name + ' · ' + room.area + ' m²'
            const hung = $('#ceiling').checked
              ? (floor.ceilings ?? []).filter(
                  (c) => c.room === room.name && !hidden.has(floor.name + '.' + c.id),
                )
              : []
            for (const c of hung) {
              const height = '↧ ' + c.height.toFixed(2) + ' m'
              if (hung.length === 1 && Math.abs(c.area - room.area) < 1e-6) {
                label.textContent += ' · ' + height
                continue
              }
              const tag = document.createElement('div') as Label
              tag.className = 'tag'
              const xs = c.boundary.map((p) => p[0]),
                ys = c.boundary.map((p) => p[1])
              tag.point = new T.Vector3(
                (Math.min(...xs) + Math.max(...xs)) / 2,
                base,
                -(Math.min(...ys) + Math.max(...ys)) / 2,
              )
              tag.span = Math.max(...xs) - Math.min(...xs)
              tag.textContent = height
              labels.append(tag)
            }
            labels.append(label)
          }
          if (all && model.floors.length > 1) return
          const btn = document.createElement('button')
          btn.textContent = room.name + ' · ' + room.area + ' m²'
          btn.style.setProperty('--c', materials.get(finish ?? '')?.color || color)
          btn.onclick = () => select(room)
          $('footer').append(btn)
        })
        const stair = model.floors[index + 1]?.stair
        if (stair && !$('#ceiling').checked) flight(stair)
        if (plan && !$('#ceiling').checked && floor.stair) flight(floor.stair, -floor.stair.rise)
      } else {
        for (const r of floor.rooms) {
          if (r.kind === 'room') {
            area += r.area
            count++
          }
        }
      }
      const tubes = layers.services && !layers.pointsOnly && layers.tubes !== false
      if (layers.architecture) {
        if (!covered) for (const t of floor.tiling ?? []) tilingMesh(floor, t)
        for (const s of floor.shutters ?? []) shutterMesh(floor, s)
        for (const s of floor.sills ?? []) sillMesh(floor, s)
        for (const s of floor.slats ?? []) slatsMesh(floor, s)
      }
      if ($('#ceiling').checked) {
        if (layers.architecture)
          for (const c of floor.ceilings ?? [])
            if (!hidden.has(floor.name + '.' + c.id)) ceilingMesh(c)
      } else if (tubes && enabled('HVAC'))
        for (const u of floor.underfloor ?? []) loopMesh(u)
      if (tubes) runMeshes(floor, base)
      for (const m of floor.members ?? [])
        if (
          isService(m)
            ? visibleService(m)
            : layers.structure && (mode!=='junctions'||(activeHost.startsWith(floor.name+'/')&&active?.spec.frame.includes(m.id)))
        )
          if (!plan || ($('#ceiling').checked ? overhead(m, floor) : isService(m) || m.elevation < planHeight(floor))) memberMesh(m)
      if (plan && layers.services) pointMap(floor, base)
      if (layers.structure && layers.services)
        for (const clash of clashes) {
          if (clash.floor !== floor.name) continue
          const owner = floor.members!.find((m) => floor.name + '.' + m.id === clash.service)!
          if (!owner || !visibleService(owner)) continue
          const [x, y, z] = clash.center,
            [w, d, h] = clash.overlap
          const alert = box(w + 0.09, h + 0.09, d + 0.09, x, z, -y, 0xe03032, owner)!
          alert.material.transparent = true
          alert.material.opacity = 0.86
          alert.material.depthTest = false
          alert.material.depthWrite = false
          alert.renderOrder = 10
        }
      for (const obj of meshes.slice(first)) {
        obj.position.y += base
        const owner = owners.get(obj)
        const key = keyOf(owner)
        const plate = slabOf.get(obj)
        if (
          (key && hidden.has(key)) ||
          (plate && hidden.has(keyOf(plate) ?? ''))
        )
          obj.visible = false

        if(bare&&!obj.userData.buildWall){
          const structural=owner&&'kind' in owner&&['beam','column','deck','slab'].includes(owner.kind)
          if(isolated||(!structural&&!plate))obj.visible=false
        }
        const fade=layers.fade??[]
        const faded=owner && 'kind' in owner && ['beam','column','deck','pipe','duct','box','point'].includes(owner.kind)
          ? isService(owner as Member)? serviceDisciplines(owner as Member).some(d=>enabled(d)&&fade.includes(d)):fade.includes('structure')
          : fade.includes(owner && 'pipeDiameter' in owner?'HVAC':obj.userData.layer??'architecture')
        if (faded || (ghost && index > 0)) {
          obj.material.transparent = true
          obj.material.opacity = 0.19
          obj.material.depthWrite = false
        }
      }
      if (all && model.floors.length > 1) {
        const btn = document.createElement('button')
        btn.style.setProperty('--c', colors[index % colors.length]!)
        btn.textContent = floor.name + ' · ' + floor.elevation + ' m'
        btn.onclick = () => {
          $('#level').value = floor.name
          draw()
          fit()
        }
        $('footer').append(btn)
      }
    })
    $('b').textContent =
      model.building +
      ' / ' +
      (all ? model.floors.length + t(' levels', ' pisos') : model.floors[focus]!.name)
    if (valid)
      status.textContent =
        '✓ ' +
        count +
        t(' rooms · ', ' compartimentos · ') +
        Number(area.toFixed(6)) +
        t(' m² combined', ' m² no total') +
        (referenced ? ' · IFC ' + referenced : '') +
        (slabArea ? t(' · Slab ', ' · Laje ') + Number(slabArea.toFixed(5)) + ' m²' : '')
    canvas.dataset.buildPieces=String(3000-remaining)
    canvas.dataset.buildFallback=String(fallback)
    canvas.dataset.buildVisible=String(meshes.filter(o=>o.visible).length+sections.length)
    renderer.clippingPlanes=[]
    const section=layers.section
    if(section&&group.children.length){
      const bounds=new T.Box3().setFromObject(group)
      const normal=section.axis==='X'?new T.Vector3(1,0,0):section.axis==='Y'?new T.Vector3(0,0,-1):new T.Vector3(0,1,0)
      const ends=[normal.dot(bounds.min),normal.dot(bounds.max)].sort((a,b)=>a-b)
      const offset=ends[0]!+(ends[1]!-ends[0]!)*section.percent/100
      if(Number.isFinite(offset)){
        const plane=new T.Plane(normal,-offset)
        renderer.clippingPlanes=[section.reverse?plane:plane.negate()]
      }
    }
    refreshAnnotations()
    highlight(selected)
  }
  $('#site').onclick = () => {
    $('#site').ariaPressed = String($('#site').ariaPressed !== 'true')
    $('#explode').ariaPressed = 'false'
    draw()
    fit()
  }
  $('#level').onchange = () => {
    draw()
    fit()
  }
  for (const id of ['#explode', '#ghost'] as const) {
    const el = $(id)
    el.ariaPressed = 'false'
    el.onclick = () => {
      el.ariaPressed = String(el.ariaPressed !== 'true')
      draw()
      if (id === '#explode') fit()
    }
  }
  let valid = false
  let fitted = false
  function show(result: Result, source?: string) {
    if (report.open) report.close()
    if (source !== undefined) input.value = source
    status.style.color = result.success ? '#9aeac7' : '#ffc69e'
    canvas.dataset.stale = result.success ? 'false' : 'true'
    if (!result.success) {
      const d = result.diagnostics[0]!
      status.textContent =
        d.code +
        ' · ' +
        t('Line', 'Linha') +
        ' ' +
        d.line +
        ' · ' +
        d.message +
        t(' · Showing last valid model', ' · A mostrar o último modelo válido')
      valid = false
      $('#takeoff').disabled = true
      return
    }
    reference = []
    if (model?.building !== result.model.building) heights.clear()
    model = result.model
    patterns = options.tilePatterns?.(input.value) ?? new Map()
    insulationIds=new Set([...input.value.matchAll(/^\s*\/\/\s*@insulation\s+(\w+)\s*$/gm)].map(q=>q[1]!))
    materials = new Map(model.materials.map((m) => [m.id, m]))
    assemblies = new Map(model.assemblies.map((a) => [a.id, a]))
    $('#takeoff').disabled = false
    valid = true
    const level = $('#level')
    const was = level.value
    level.replaceChildren(
      new Option(t('All floors', 'Todos os pisos'), '*'),
      ...model.floors.map((f) => new Option(f.name, f.name)),
    )
    level.value = model.floors.some((f) => f.name === was)
      ? was
      : plan
        ? model.floors[0]!.name
        : '*'
    level.options[0]!.disabled = plan
    draw()
    if (!options.preserveView || !fitted) {
      fit()
      fitted = true
    } else render()
  }
  function update() {
    valid = false
    $('#takeoff').disabled = true
    let result
    try {
      result = compile(input.value)
    } catch (e) {
      status.textContent = String(e)
      canvas.dataset.stale = 'true'
      return
    }
    show(result)
  }
  let start: [number, number] | undefined
  canvas.onpointerdown = (e) => {
    start = [e.clientX, e.clientY]
  }
  canvas.onclick = (e) => {
    if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 4) return
    if(annotations?.pick(e))return
    const rect = canvas.getBoundingClientRect()
    const ray = new T.Raycaster()
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      camera,
    )
    // Let ducts inside translucent shafts and zones win over their container.
    const hits=ray.intersectObjects(meshes).filter(hit=>hit.object.visible)
    const container=(obj:T.Object3D)=>{const owner=owners.get(obj);return owner&&'nativeKey' in owner&&(/\.@serviceShaft\/|\/zone\//.test(owner.nativeKey))}
    for (const hit of hits.sort((a,b)=>Number(!!container(a.object))-Number(!!container(b.object)))) {
      if(renderer.clippingPlanes.some(p=>p.distanceToPoint(hit.point)<0))continue
      const g = references.get(hit.object)
      if (!g) {
        if((hit.object as Mesh).material.clippingPlanes?.some(p=>p.distanceToPoint(hit.point)<0))continue
        const picked=owners.get(hit.object)
        options.onSurface?.(keyOf(picked),[hit.point.x,-hit.point.z])
        select(picked)
        return
      }
      if (hit.faceIndex == null) continue
      const planes = (hit.object as Mesh).material.clippingPlanes
      if (planes?.some((p) => p.distanceToPoint(hit.point) < 0)) continue
      const guid = g.ids[g.ends.findIndex((end) => end > hit.faceIndex! * 3)]
      if (guid) {
        options.onReferencePick?.(guid)
        return
      }
    }
    select(undefined)
  }
  $('#fit').onclick = ()=>{draw();fit()}
  $('#roof').onchange = () => {
    draw()
    fit()
  }
  $('#cut').onchange = draw
  $('#ceiling').onchange = draw
  $('#plan').onclick = () => {
    plan = !plan
    const level = $('#level')
    level.options[0]!.disabled = plan
    if (plan && level.value === '*')
      level.selectedIndex = Math.max(1, 1 + model.floors.findIndex((f) => f.elevation === 0))
    $('#plan').textContent = plan ? t('3D view', 'Vista 3D') : t('Floor plan', 'Planta')
    $('#cut').disabled = plan
    draw()
    fit()
  }
  $('#save').onclick = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([input.value], { type: 'text/plain' }))
    link.download = model.building + '.arq'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  $('#open').onclick = () => $('#file').click()
  $('#file').onchange = async () => {
    const file = $('#file').files?.[0]
    if (!file) return
    $('#file').value = ''
    if (file.size > 262144) {
      status.textContent = t('Maximum file size is 256 KiB', 'O tamanho máximo do ficheiro é 256 KiB')
      return
    }
    input.value = await file.text()
    update()
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  input.oninput = () => {
    clearTimeout(timer)
    timer = setTimeout(update, 160)
  }
  const picker = root.querySelector<HTMLSelectElement>('#example')
  if (picker && options.quinta) {
    const originals = [sample, options.quinta]
    const drafts = [...originals]
    let selected = 0
    picker.selectedIndex = 0
    picker.onchange = () => {
      clearTimeout(timer)
      drafts[selected] = input.value
      selected = picker.selectedIndex
      sample = originals[selected]!
      input.value = drafts[selected]!
      $('#level').value = '*'
      update()
    }
  }
  $('#reset').onclick = () => {
    clearTimeout(timer)
    input.value = sample
    update()
  }
  $('#reset').click()
  function capture(): Snapshot {
    const coords = (v: T.Vector3) => [v.x, -v.z, v.y]
    const preview = document.createElement('canvas')
    preview.width = Math.min(900, canvas.width)
    preview.height = Math.max(1, Math.round((canvas.height * preview.width) / canvas.width))
    const ctx = preview.getContext('2d')!
    ctx.fillStyle = '#eff4f3'
    ctx.fillRect(0, 0, preview.width, preview.height)
    renderer.render(scene, camera)
    ctx.drawImage(canvas, 0, 0, preview.width, preview.height)
    return {
      eye: coords(camera.position),
      direction: coords(camera.getWorldDirection(new T.Vector3())),
      up: coords(new T.Vector3(0, 1, 0).applyQuaternion(camera.quaternion)),
      height: (camera.top - camera.bottom) / camera.zoom,
      png: preview.toDataURL('image/png'),
    }
  }
  return {
    show,
    annotate(layer){
      annotations?.dispose()
      annotations=layer
      refreshAnnotations()
      annotations?.frame()
    },
    furniture(items,level){staging={items,level};refreshFurniture();render()},
    study(data){viewStudy=data;updateVisual();render()},
    reference(groups) {
      const review=groups.find(g=>g.kind==='ReviewWall')
      if(review&&model.floors[review.level]){
        if(plan) $('#plan').click()
        $('#level').value=groups.some(g=>g.kind==='ReviewWall'&&g.level!==review.level)?'*':model.floors[review.level]!.name
        $('#cut').checked=false
        $('#roof').checked=false
      }
      reference = groups
      draw()
      fit()
    },
    parcel(report) {
      if (!report && !site) return
      site = report
      drawSite(!plan && $('#level').value === '*' && $('#explode').ariaPressed === 'true')
      fit()
    },
    sectionDrawing(){const plane=renderer.clippingPlanes[0];if(!plane||!layers.section)throw Error('Select section');return sectionSVG(meshes,plane,layers.section.axis,layers.section.reverse)},
    focusIssue(keys,guids){
      if(plan)$('#plan').click()
      $('#level').value='*'
      $('#site').ariaPressed='false'
      $('#explode').ariaPressed='false'
      $('#ghost').ariaPressed='false'
      $('#roof').checked=false
      $('#cut').checked=false
      $('#ceiling').checked=model.floors.some(f=>f.ceilings?.some(c=>keys.includes(f.name+'.'+c.id)))
      draw()
      const box=new T.Box3()
      function outlineIssue(geometry:T.BufferGeometry, mesh:Mesh){
        const edge=new T.LineSegments(new T.EdgesGeometry(geometry,20),new T.LineBasicMaterial({color:0xfa5420,transparent:true,opacity:.94,depthTest:false,depthWrite:false}))
        edge.applyMatrix4(mesh.matrix)
        edge.renderOrder=50
        group.add(edge)
        sections.push(edge)
      }
      for(const mesh of meshes){
        const owner=owners.get(mesh)
        if(owner&&keys.includes(keyOf(owner)??'')){
          box.expandByObject(mesh)
          mesh.material.emissive.setHex(0xc14d08)
          outlineIssue(mesh.geometry,mesh)
        }
        const g=references.get(mesh)
        if(!g)continue
        const attr=mesh.geometry.getAttribute('position')
        mesh.updateWorldMatrix(true,false)
        for(const guid of guids){
          const i=g.ids.indexOf(guid)
          if(i<0)continue
          const piece=new T.BufferGeometry()
          piece.setAttribute('position',attr)
          piece.setIndex(g.indices.slice(g.ends[i-1]??0,g.ends[i]!))
          outlineIssue(piece,mesh)
          piece.dispose()
          for(let j=g.ends[i-1]??0;j<g.ends[i]!;j++){
            box.expandByPoint(new T.Vector3().fromBufferAttribute(attr,g.indices[j]!).applyMatrix4(mesh.matrixWorld))
          }
        }
      }
      if(box.isEmpty()){fit();return null}
      frameBounds(box.expandByScalar(.35))
      return capture()
    },
    snapshot() {
      return capture()
    },
    construction(view){
      const focused=!excavationBounds.isEmpty()
      construction=view
      draw()
      if(focused===excavationBounds.isEmpty()&&canvas.clientWidth&&canvas.clientHeight)fit()
    },
    layers(next) {
      requested = next
      draw()
    },
    observeFloor,
    highlight,
    camera: () => ({ x: camera.position.x, y: camera.position.y, z: camera.position.z }),
    dispose() {
      clearTimeout(timer)
      clearSite()
      listeners.clear()
      resize.disconnect()
      for (const mesh of meshes) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      textures.forEach((texture) => texture.dispose())
      clearSections()
      group.clear()
      if (heightField) heightField.onchange = null
      if (joints) joints.onchange=null
      canvas.onclick = null
      canvas.onpointerdown = null
      for (const el of root.querySelectorAll<HTMLElement>('button,input,textarea,select')) {
        if (
          el.matches(
            '#plan,#ghost,#fit,#site,#reset,#open,#save,#takeoff,#csv,#detailsCsv,#explode',
          )
        )
          el.onclick = null
        if (el.matches('#cut,#roof,#scope,#level,#ceiling,#file,#example')) el.onchange = null
      }
      input.oninput = null
      controls.removeEventListener('change', render)
      controls.dispose()
      annotations?.dispose()
      furniture.dispose()
      visual?.dispose()
      renderer.dispose()
      labels.remove()
    },
  }
}
