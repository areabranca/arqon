import {terrainReview} from './terrain.js'
import {perimeterReview} from "./perimeter.js"
import {foundations} from "./foundations.js"
import {crawlspaces} from "./crawlspace.js"
import {ventilation} from './ventilation.js'
import {siteWalls} from './site-walls.js'
import {skylights} from './skylights.js'
import {placement} from './placement.js'
import {masonry} from './masonry.js'
import {stormwater} from './stormwater.js'
import {catchments} from './catchments.js'
import {drainage} from './drainage.js'
import {runs} from './membranes.js'
import {authored} from './return-data.js'
import {roofDrainage} from './forms.js'
import type {
  BoxType,
  Material,
  Member,
  Model,
  PointType,
  ServiceSystem,
  ShutterType,
} from './model.js'
import { slabs } from './details.js'
import { installationSchedule } from './installation.js'
import { circuitSystem, isCable, runLength, systemDiscipline } from './services.js'
import { roomSurfaces, reversedElevation, tiledSurfaces } from './surfaces.js'
import { floorLayout, surfaceKey, wallLayout, type TileLayout, type TilePatterns } from './tile-layout.js'
export { surfaceKey, type TileLayout, type TilePattern, type TilePatterns } from './tile-layout.js'

/** Studio purchase estimate. Omit the options object for the legacy net bill. */
export interface PurchaseOptions {
  marginPercent?: number
  useMaterialWaste?: boolean
  reuseCompatibleCuts?: boolean
  patterns?: TilePatterns
}

export const billChapters = [
  'electrical',
  'lighting',
  'data',
  'security',
  'sanitary',
  'taps',
  'appliances',
  'climate',
  'solar',
  'cabinets',
  'tubes',
  'cables',
  'ducts',
  'floors',
  'tiles',
  'ceilings',
  'walls',
  'openings',
  'sills',
  'shutters',
  'slats',
  'structure',
] as const
export type BillChapter = (typeof billChapters)[number]
/** Items that are not a point, a box or a system. */
export type BillItem =
  | 'foundation' | 'service_opening' | 'sleeve' | 'site_cut' | 'site_fill' | 'site_excavation' | 'site_backfill' | 'pad_wall' | 'pad_footing' | 'pad_membrane' | 'pad_drain' | 'buried_run' | 'base_liner' | 'perimeter_drain' | 'drain_gravel' | 'geotextile'
  | PointType
  | `box_${BoxType}`
  | `system_${ServiceSystem}`
  | 'duct'
  | 'mixer_tap'
  | 'circuit_breaker'
  | 'floor_finish'
  | 'skirting'
  | 'wall_tiles'
  | 'suspended_ceiling'
  | 'ceiling_finish'
  | 'wall_layer'
  | 'profile_wall'
  | `shutter_${ShutterType}`
  | 'gutter' | 'downpipe' | 'collector' | 'chamber' | 'overflow' | 'outfall'
  | 'lintel'
  | 'window_sill'
  | 'door_sill'
  | 'sill_stone'
  | 'shutter_curtain'
  | 'shutter_box'
  | 'slat_screen'
  | 'slat'
  | 'slat_profile'
  | 'door'
  | 'window'
  | 'beam'
  | 'column'
  | 'deck'
  | 'slab'
  | 'roof'
  | 'stair'
export interface BillRow {
  chapter: BillChapter
  item: BillItem
  floor: string
  unit: 'un' | 'm' | 'm2' | 'm3'
  quantity: number
  /** Quantity to buy, with the waste declared by its material. */
  withWaste: number
  /** Whole tiles to buy, when the material declares a tile size. */
  pieces: number | null
  material: string | null
  /** Diameter, section or size. */
  detail: string | null
  /** True when Arqon infers the item instead of reading it from the source. */
  inferred: boolean
  rateEUR: number | null
  costEUR: number | null
  elements: string[]
  marginPercent?: number
  layouts?: TileLayout[]
  /** Whole-piece purchase area, distinct from net area plus the allowance. */
  purchaseArea?: number
}
const chapters: Record<PointType, BillChapter> = {
  socket: 'electrical',
  switch: 'electrical',
  sensor: 'electrical',
  actuator: 'electrical',
  thermostat: 'electrical',
  ev_charger: 'electrical',
  light: 'lighting',
  data_socket: 'data',
  fibre_socket: 'data',
  access_point: 'data',
  camera: 'data',
  speaker: 'data',
  motion_detector: 'security',
  opening_contact: 'security',
  keypad: 'security',
  siren: 'security',
  smoke_detector: 'security',
  heat_detector: 'security',
  call_point: 'security',
  flood_detector: 'security',
  toilet: 'sanitary',
  urinal: 'sanitary',
  basin: 'sanitary',
  bidet: 'sanitary',
  shower: 'sanitary',
  bath: 'sanitary',
  kitchen_sink: 'sanitary',
  laundry_sink: 'sanitary',
  floor_drain: 'sanitary',
  tap: 'taps',
  irrigation: 'taps',
  shutoff_valve: 'taps',
  washing_machine: 'appliances',
  dryer: 'appliances',
  dishwasher: 'appliances',
  oven: 'appliances',
  hob: 'appliances',
  hood: 'appliances',
  refrigerator: 'appliances',
  water_heater: 'climate',
  hot_water_tank: 'climate',
  heat_pump: 'climate',
  boiler: 'climate',
  biomass_boiler: 'climate',
  stove: 'climate',
  radiator: 'climate',
  ac_indoor: 'climate',
  ac_outdoor: 'climate',
  fan_coil: 'climate',
  manifold: 'climate',
  solar_collector: 'solar',
  solar_panel: 'solar',
  inverter: 'solar',
  shutter_motor: 'shutters',
}
/** Fixtures that need their own mixer tap. */
const mixers: PointType[] = ['basin', 'bidet', 'shower', 'bath', 'kitchen_sink', 'laundry_sink']
const round = (v: number, digits = 3) => Number(v.toFixed(digits))
const volume = (m: Member) => m.width * m.depth * m.height

function addLayout(row: BillRow, layout: TileLayout, area: number) {
  // An oblique floor can share its bill row with a room measured piece by piece.
  // Count both before adding the reserve, even when only one layout is available.
  if (layout.areaOnly) {
    const tileArea = layout.tileWidthMm * layout.tileHeightMm
    layout.pieces = Math.ceil(round((area * 1e6) / tileArea, 6))
  }
  const layouts = (row.layouts ??= [])
  layouts.push(layout)
}

/** Count and measure everything the project declares, by chapter and floor. */
export function billOfQuantities(model: Model, purchase?: PurchaseOptions): BillRow[] {
  const margin = purchase?.marginPercent ?? 5
  if (!Number.isFinite(margin) || margin < 0 || margin > 100)
    throw new RangeError('Margin must be between 0 and 100 percent')
  const reuse = purchase?.reuseCompatibleCuts ?? false
  const materials = new Map(model.materials.map((m) => [m.id, m]))
  const rows = new Map<string, BillRow>()
  function add(
    chapter: BillChapter,
    item: BillItem,
    floor: string,
    unit: BillRow['unit'],
    quantity: number,
    element: string | string[],
    options: { material?: string | null; detail?: string | null; inferred?: boolean } = {},
  ) {
    if (quantity <= 0) return
    const { material = null, detail = null, inferred = false } = options
    const key = JSON.stringify([chapter, item, floor, unit, material, detail, inferred])
    const row: BillRow = rows.get(key) ?? {
      chapter,
      item,
      floor,
      unit,
      quantity: 0,
      withWaste: 0,
      pieces: null,
      material,
      detail,
      inferred,
      rateEUR: null,
      costEUR: null,
      elements: [],
    }
    row.quantity += quantity
    for (const id of [element].flat()) if (!row.elements.includes(id)) row.elements.push(id)
    rows.set(key, row)
    return row
  }
  const circuits = new Map<string, { floor: string; points: Member[]; panel: string }>()
  const members = new Map<string, Member>()
  for (const floor of model.floors)
    for (const m of floor.members ?? []) members.set(floor.name + '.' + m.id, m)

  model.floors.forEach((floor, level) => {
    const id = (name: string) => floor.name + '.' + name
    for (const m of floor.members ?? []) {
      const key = id(m.id)
      if (m.pointType) {
        const type = m.pointType
        add(chapters[type], type, floor.name, 'un', 1, key)
        if (
          mixers.includes(type) &&
          m.systems?.some((s) => s === 'cold_water' || s === 'hot_water')
        )
          add('taps', 'mixer_tap', floor.name, 'un', 1, key, { inferred: true })
        if (m.circuit && m.fedFrom) {
          const name = m.fedFrom + '/' + m.circuit
          const circuit = circuits.get(name) ?? {
            floor: m.fedFrom.slice(0, m.fedFrom.indexOf('.')),
            points: [],
            panel: m.fedFrom,
          }
          circuit.points.push(m)
          circuits.set(name, circuit)
        }
      } else if (m.boxType) {
        // The first system decides, so a boiler with a cable stays with the other equipment.
        const main = m.systems?.[0]
        const chapter =
          main && isCable(main)
            ? (({ Communications: 'data', Security: 'security' } as const)[
                systemDiscipline(main) as 'Communications' | 'Security'
              ] ?? 'electrical')
            : 'cabinets'
        const detail = m.systems?.join(' + ') ?? null
        add(chapter, `box_${m.boxType}`, floor.name, 'un', 1, key, { detail })
      } else if (m.kind === 'duct') {
        const alongX = m.width >= m.depth
        const section = [alongX ? m.depth : m.width, m.height].map((v) => Math.round(v * 1000))
        add('ducts', 'duct', floor.name, 'm', runLength(m), key, {
          detail: [m.systems?.join(' + '), section.join(' x ') + ' mm'].filter(Boolean).join(' · '),
        })
      } else if (m.kind === 'beam' || m.kind === 'column' || m.kind === 'deck') {
        add('structure', m.kind, floor.name, 'm3', volume(m), key)
      }
    }
    // Finished surfaces are measured between wall faces, not along wall axes.
    const tiled = new Map<string, Array<[number, number]>>()
    for (const t of floor.tiling ?? []) {
      const faces = tiledSurfaces(floor, t)
      const area = faces.reduce((n, f) => n + f.area, 0)
      const row = add('tiles', 'wall_tiles', floor.name, 'm2', area, id(t.id), { material: t.material })
      const tile = materials.get(t.material)?.tileSize
      if (purchase && row && tile) {
        for (const face of faces)
          if (face.area > 0) addLayout(row, wallLayout(floor, t, face, tile, reuse, purchase.patterns), face.area)
      }
      if (t.base === 0)
        for (const { index, edge } of faces) {
          const key = surfaceKey(t.room, index)
          const spans = tiled.get(key) ?? []
          const start = t.offset ?? 0
          spans.push([start, start + edge.length])
          tiled.set(key, spans)
        }
    }
    const upper = model.floors[level + 1]?.stair
    for (const room of floor.rooms) {
      if (room.kind === 'pool') continue
      const key = id(room.name)
      const { area, edges } = roomSurfaces(floor, room)
      const well = floor.stair?.room === room.name ? floor.stair.width * floor.stair.depth : 0
      const row = add('floors', 'floor_finish', floor.name, 'm2', area - well, key, { material: room.finish })
      const tile = room.finish && materials.get(room.finish)?.tileSize
      if (purchase && row && tile)
        addLayout(row, floorLayout(floor, room.name, edges, tile, reuse, purchase.patterns), area - well)
      if (room.kind !== 'room') continue
      // Subtract the union. A door crossing two finishes must only be deducted once.
      const reverse = reversedElevation(room)
      const skirting = edges.reduce((n, e, i) => {
        const spans = tiled.get(surfaceKey(room.name, i)) ?? []
        for (const o of e.openings)
          if (o.kind === 'door')
            spans.push(reverse ? [e.length - o.end, e.length - o.start] : [o.start, o.end])
        let end = 0, rest = e.length
        for (const [a, b] of spans.sort((u, v) => u[0] - v[0])) {
          rest -= Math.max(0, b - Math.max(a, end))
          end = Math.max(end, b)
        }
        return n + Math.max(0, rest)
      }, 0)
      add('floors', 'skirting', floor.name, 'm', skirting, key, { inferred: true })
      const hung = (floor.ceilings ?? []).filter((c) => c.room === room.name)
      let covered = 0
      for (const c of hung) {
        const whole = Math.abs(c.area - room.area) < 1e-6
        covered += c.area
        add('ceilings', 'suspended_ceiling', floor.name, 'm2', whole ? area : c.area, id(c.id), {
          material: c.materialId ?? null,
          detail: Math.round(c.thickness * 1000) + ' mm',
        })
      }
      const open = upper?.room === room.name ? upper.width * upper.depth : 0
      const bare = hung.length ? Math.max(room.area - covered, 0) * (area / room.area) : area
      if (room.ceiling)
        add('ceilings', 'ceiling_finish', floor.name, 'm2', bare - open, key, {
          material: room.ceiling,
        })
    }
    for(const g of floor.forms??[])for(const part of roofDrainage(g))add('structure',part.kind,floor.name,'m',part.length,id(g.id))
    for(const g of floor.forms??[])for(const o of g.detailing?.openings??[]){
      const f=o.hosted
      if(!f)continue
      const key=id(g.id)
      add('openings', f.kind === 'door' ? 'door' : 'window', floor.name, 'un', 1,
        purchase ? key + '.' + o.id : key, {
          detail: [f.width, o.head - o.sill].map(v => Math.round(v * 1000)).join(' x ') + ' mm',
        })
      if(f.lintel)add('structure','lintel',floor.name,'un',1,key,{detail:[f.width+2*f.bearing,f.lintel].map(v=>Math.round(v*1000)).join(' x ')+' mm'})
    }
    for(const g of floor.forms??[])add(g.role==='wall'?'walls':'structure',g.role==='wall'?'profile_wall':g.role==='slab'?'slab':'roof',floor.name,'m3',g.volume,id(g.id))
    for (const w of floor.walls)
      for (const o of w.openings)
        add('openings', o.kind, floor.name, 'un', 1, id(o.id), {
          detail: [o.width, o.height].map((v) => Math.round(v * 1000)).join(' x ') + ' mm',
        })
    const size = (...values: number[]) =>
      values.map((v) => Math.round(v * 1000)).join(' x ') + ' mm'
    for (const s of floor.sills ?? []) {
      const key = id(s.id)
      add('sills', s.embedded ? 'window_sill' : 'door_sill', floor.name, 'un', 1, key, {
        detail: size(s.width, s.depth, s.thickness),
      })
      // Stone is sold by length, area or volume. The unit of its price decides.
      const unit = (s.materialId && materials.get(s.materialId)?.unit) || 'm2'
      const opening=floor.walls.find(w=>w.id===s.wall)?.openings.find(o=>o.id===s.host)
      const drainage=opening&&placement(opening)?.drainage
      const amount = { m: s.width, m2: s.width * s.depth, m3: drainage?.stoneVolumeM3??s.width * s.depth * s.thickness }
      add('sills', 'sill_stone', floor.name, unit, amount[unit], key, {
        material: s.materialId ?? null,
        detail: size(s.thickness),
      })
    }
    for (const s of floor.shutters ?? []) {
      const key = id(s.id)
      add('shutters', `shutter_${s.shutterType}`, floor.name, 'un', 1, key, {
        detail: size(s.width, s.height),
      })
      const opening=floor.walls.find(w=>w.id===s.wall)?.openings.find(o=>o.id===s.host)
      const path=opening&&placement(opening)?.shutters.find(p=>p.id===s.id)
      add('shutters', 'shutter_curtain', floor.name, 'm2', path?path.widthMm*path.travelMm/1e6:s.width * s.height, key, {
        material: s.materialId ?? null,
      })
      add('shutters', 'shutter_box', floor.name, 'un', 1, key, {
        detail: size(s.width, s.boxHeight, s.boxDepth),
      })
    }
    for (const s of floor.slats ?? []) {
      const key = id(s.id)
      add('slats', 'slat_screen', floor.name, 'un', 1, key, {
        detail: size(s.run, s.across, s.height),
      })
      add('slats', 'slat', floor.name, 'un', s.count, key, {
        detail: size(s.slat, s.across, s.height),
      })
      const unit = (s.materialId && materials.get(s.materialId)?.unit) || 'm'
      const amount = {
        m: s.length,
        m2: s.count * s.across * s.height,
        m3: s.count * s.slat * s.across * s.height,
      }
      add('slats', 'slat_profile', floor.name, unit, amount[unit], key, {
        material: s.materialId ?? null,
        detail: size(s.slat, s.gap),
      })
    }
    if (floor.construction)
      for (const s of slabs(floor))
        add('structure', 'slab', floor.name, 'm3', s.geometry.netArea * s.thickness, id(s.id))
    else {
      const indoor = floor.rooms.filter((r) => r.kind !== 'pool')
      const well = floor.stair ? floor.stair.width * floor.stair.depth : 0
      const area = indoor.reduce((n, r) => n + r.area, 0) - well
      add(
        'structure',
        'slab',
        floor.name,
        'm3',
        area * floor.slab,
        indoor.map((r) => id(r.name)),
      )
    }
    if (floor.roofThickness) {
      const area = floor.rooms.reduce((n, r) => n + (r.kind === 'room' ? r.area : 0), 0)
      add('structure', 'roof', floor.name, 'm3', (area-skylights(model).filter(l=>l.floor===floor.name&&l.room).reduce((a,l)=>a+l.planM2,0)) * floor.roofThickness, id('@roof'))
    }
    if (floor.stair) add('structure', 'stair', floor.name, 'un', 1, id(floor.stair.id))
  })
  for (const [name, c] of circuits)
    if (circuitSystem(members.get(c.panel), c.points) === 'electric')
      add('electrical', 'circuit_breaker', c.floor, 'un', 1, name, { inferred: true })
  for(const w of siteWalls(model)){
    const id='SiteWall/'+w.spec.id
    for(const [role,volume] of [['wall',w.wallM3],['cap',w.capM3],['footing',w.footingM3],['post',w.postM3],['panel',w.panelM3]] as const)
      add(role==='footing'||role==='post'?'structure':'walls',role==='footing'?'slab':role==='post'?'column':'profile_wall',w.spec.floor,'m3',volume,id,{detail:id+' · '+role+' · '+w.spec.kind})
    for(const g of w.spec.gates??[])add('openings','door',w.spec.floor,'un',1,id+'/'+g.at,{detail:g.type+' · '+g.width+' mm'})
  }
  const earth=terrainReview(model)
  if(earth){
    for(const pad of earth.pads)for(const wall of pad.walls){
      const id=[earth.id,pad.id,wall.side].join('/')
      add('structure','pad_wall',earth.floor,'m3',wall.volumeM3,id)
      const q=wall.construction
      if(!q)continue
      if(wall.footing)add('structure','pad_footing',earth.floor,'m3',q.footingM3,id+'/footing')
      if(wall.membrane)add('structure','pad_membrane',earth.floor,'m2',q.membraneM2,id+'/membrane',{detail:wall.membrane.thickness+' mm'})
      if(wall.drain){
        add('tubes','pad_drain',earth.floor,'m',q.drainM,id+'/drain',{detail:'Ø '+wall.drain.diameter+' mm'})
        add('structure','drain_gravel',earth.floor,'m3',q.gravelM3,id+'/gravel')
        add('structure','geotextile',earth.floor,'m2',q.fabricM2,id+'/fabric')
      }
    }
    if(earth.excavation){
      // Gross sources include shared trenches. Charge only the two net movements.
      add('structure','site_excavation',earth.floor,'m3',earth.excavation.excavationM3,earth.id+'/excavation')
      add('structure','site_backfill',earth.floor,'m3',earth.excavation.backfillM3,earth.id+'/backfill')
    }
    add('structure','site_cut',earth.floor,'m3',earth.cutM3,earth.id)
    add('structure','site_fill',earth.floor,'m3',earth.fillM3,earth.id)
    for(const d of earth.runs)if(d.id.startsWith('Buried/'))add('tubes','buried_run',earth.floor,'m',d.lengthM,d.id,{detail:d.kind+' · Ø '+d.diameter+' mm'})
  }
  for(const s of perimeterReview(model)){
    for(const l of s.liners)add('structure','base_liner',s.floor,'m2',l.areaM2+l.lapM2,'Membrane/'+s.id+'/'+l.id,{material:l.material,detail:l.thickness+' mm'})
    for(const d of s.drains){
      const id='Perimeter/'+s.id+'/'+d.id
      add('tubes','perimeter_drain',s.floor,'m',d.lengthM,id,{detail:'Ø '+d.diameter+' mm'})
      add('structure','drain_gravel',s.floor,'m3',d.gravelM3,id)
      add('structure','geotextile',s.floor,'m2',d.fabricM2,id)
    }
  }
  for(const s of foundations(model))for(const h of s.members){
    const id="Foundation/"+s.id+"/"+h.id
    add("structure","foundation",s.floor,"m3",h.netM3,id,{detail:h.kind})
    for(const o of h.holes){
      add("structure","service_opening",s.floor,"un",1,id+"/"+o.id,{detail:"Ø "+o.diameter+" mm"})
      if(o.sleeve)add("structure","sleeve",s.floor,"m",o.lengthM,id+"/"+o.id,{detail:"Ø "+o.diameter+" × "+o.sleeve+" mm"})
    }
  }
  for(const s of crawlspaces(model))for(const d of s.vents)add("ducts","duct",s.floor,"m",d.lengthM,"Crawlspace/"+s.id+"/"+d.id,{detail:"Ø "+d.diameter+" mm · "+d.mode})
  for(const s of ventilation(model))for(const d of s.runs){
    add('ducts','duct',s.floor,'m',d.lengthM,'Ventilation/'+s.id+'/'+d.id,{detail:(d.height?d.width+' × '+d.height:'Ø '+d.width)+' mm · '+d.stream+' · '+d.mode})
  }
  for(const n of stormwater(model)){
    const id='Stormwater/'+n.spec.roof+'/'
    for(const p of n.pipes)add('tubes',p.kind==='downpipe'?'downpipe':'collector',n.floor,'m',p.lengthM,id+p.from+'/'+p.to,{detail:'Ø '+p.mm+' mm'+(p.installation&&p.installation.mode!=='unspecified'?' · '+p.installation.mode+' · '+p.installation.id:'')})
    for(const q of n.components)if(q.kind!=='bend'){
      const b=n.boxes.find(b=>b.id===q.id)
      add('sanitary',q.kind==='gully'?'floor_drain':q.kind==='trap'?'chamber':q.kind,n.floor,'un',1,id+q.id,
        b?{detail:q.kind+' · '+b.spec.size+' × '+(b.spec.rim-b.spec.bottom)+' mm'}:{})
    }
  }
  for(const l of skylights(model))if(!l.spec.open)add('openings','window',l.floor,'un',1,'Skylight/'+l.spec.id,{detail:'Skylight '+l.spec.width+' × '+l.spec.length+' mm'})
  for(const {spec,planM2} of catchments(model)){
    const cut=skylights(model).filter(l=>l.spec.roof===spec.id).reduce((a,l)=>a+l.planM2,0)
    const id='Catchment/'+spec.id
    add('structure','roof',spec.floor,'m3',(planM2-cut)*spec.mm/1000,id,{detail:spec.id+' · '+spec.mm+' mm'})
    for(const n of spec.outlets)add('sanitary','floor_drain',spec.floor,'un',1,id+'/outlet/'+n,{detail:spec.id})
  }
  for(const d of drainage(model))for(const [i,p] of d.parts.entries()){
    const outlet=p.kind==='outlet'
    add(outlet?'sanitary':'structure',p.kind==='outlet'?'floor_drain':p.kind,d.floor,outlet?'un':'m',outlet?1:p.length,'Drainage/'+d.roof+'/'+i,{detail:d.roof+' · '+(p.kind==='gutter'?d.width:d.diameter)+' mm'})
  }
  for(const r of runs(model)){
    const volume=materials.get(r.material)?.unit==='m3'
    add('walls','wall_layer',r.floor,volume?'m3':'m2',r.grossM2*(volume?r.mm/1000:1),'Membrane/'+r.id,{material:r.material,detail:'Membrane · '+r.role+' · '+r.mm+' mm'})
  }
  for(const p of authored.get(model)??[]){
    const byVolume=materials.get(p.material)?.unit==='m3'
    const volume=p.width*p.depth*p.height
    add('walls','wall_layer',p.floor,byVolume?'m3':'m2',byVolume?volume:volume/p.thickness,p.target,{material:p.material,detail:'Return · '+Number((p.thickness*1000).toFixed(3))+' mm'})
  }
  const mapped = new Set<string>()
  for(const {spec,layers} of masonry(model)){
    mapped.add(spec.host)
    const [floor,wall]=spec.host.split('/')
    for(const l of layers){
      if(l.kind==='air')continue
      const vol=materials.get(l.material)?.unit==='m3'
      add('walls','wall_layer',floor!,vol?'m3':'m2',vol?l.volumeM3:l.netM2,floor+'.'+wall,
        {material:l.material,detail:'#'+(l.index+1)+' · '+l.mm+' mm'})
    }
  }
  for (const q of model.quantities)
    if (q.kind === 'wall' && !mapped.has(q.floor+'/'+q.source)) {
      const thickness = q.volume === null || !q.area ? null : Math.round((q.volume / q.area) * 1000)
      add('walls', 'wall_layer', q.floor, 'm2', q.area, q.floor + '.' + q.source, {
        material: q.material,
        detail: thickness === null ? null : thickness + ' mm',
      })
    }
  for (const r of installationSchedule(model).rows)
    add(
      r.kind === 'tube' ? 'tubes' : 'cables',
      `system_${r.system}`,
      r.floor,
      'm',
      r.lengthM,
      r.elements,
      {
        material: r.material,
        detail:
          r.kind === 'tube'
            ? 'Ø ' + r.diameterMm + ' mm'
            : r.sectionMm2
              ? r.sectionMm2 + ' mm²'
              : null,
        inferred: r.estimatedM > 0,
      },
    )

  const price = (row: BillRow, material: Material | undefined) => {
    if (!material || material.price === null) return null
    if (material.unit === row.unit) return material.price
    return null
  }
  return [...rows.values()]
    .map((row) => {
      const material = row.material === null ? undefined : materials.get(row.material)
      let percent = material?.waste ?? 0
      if (purchase) {
        percent = purchase.useMaterialWaste ? (material?.waste ?? margin) : margin
        if (row.unit === 'un') percent = 0
        row.marginPercent = percent
      }
      const waste = 1 + percent / 100
      const withWaste = row.quantity * waste
      const tile = row.unit === 'm2' ? material?.tileSize : null
      const stock = row.layouts?.reduce((n, l) => n + l.pieces - l.reused, 0)
      const byArea = tile ? withWaste / (tile[0] * tile[1]) : 0
      // Joints occupy part of the net surface. The cut count already accounts
      // for them, so dividing the entire area by tile area can over-order.
      const pieces = tile ? Math.ceil(round(stock === undefined ? byArea : stock * waste, 6)) : null
      if (purchase && tile && pieces !== null)
        row.purchaseArea = round(pieces * tile[0] * tile[1], 6)
      // Layers priced by volume keep the price from the compiled takeoff.
      const layers =
        row.item === 'wall_layer' && row.unit==='m2' && material?.unit === 'm3'
          ? model.quantities.filter(
              (q) =>
                q.kind === 'wall' &&
                q.floor === row.floor &&
                q.material === row.material &&
                row.elements.includes(q.floor + '.' + q.source) &&
                row.detail ===
                  (q.volume === null ? null : Math.round((q.volume / q.area) * 1000) + ' mm'),
            )
          : null
      const rateEUR = layers ? material!.price : price(row, material)
      const cost = layers
        ? layers.reduce((n, q) => n + (q.cost ?? 0), 0) * waste
        : rateEUR === null
          ? null
          : rateEUR * (row.purchaseArea ?? withWaste)
      return {
        ...row,
        quantity: round(row.quantity),
        withWaste: round(withWaste),
        pieces,
        rateEUR,
        costEUR: rateEUR === null || cost === null ? null : round(cost, 2),
      }
    })
    .sort((a, b) => billChapters.indexOf(a.chapter) - billChapters.indexOf(b.chapter))
}
