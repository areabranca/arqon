import {terrainMesh,earthworks,grading} from './terrain-grid.js'
import {perimeterReview} from "./perimeter.js"
import {foundations} from './foundations.js'
import {foundationMesh} from './foundation-geometry.js'
import {crawlspaces,crawlDucts} from "./crawlspace.js"
import {ventilation,airGeometry} from "./ventilation.js"
import {siteWalls} from './site-walls.js'
import {skylights,grossRoof} from './skylights.js'
import {sillSolids} from './sill-drain.js'
import {placement} from './placement.js'
import {frameJunctions} from './frame-junctions.js'
import {renderFrame} from './junctions.js'
import {infill} from './masonry.js'
import {stormwater,pipe as drainMesh} from './stormwater.js'
import {catchments} from './catchments.js'
import {drainage} from './drainage.js'
import {runs} from './membranes.js'
import { globalId } from './ifc-id.js'
import { returnRows } from './exchange.js'
import {formMesh,hostedParts,roofDrainage} from './forms.js'
import { slatPieces } from './slats.js'
import { CURTAIN, curtainOffset, slabs, wallProfile, openingDetail } from './details.js'
import type { Member, Model, PointType, ServiceSystem, ShutterType } from './model.js'
import { axisRise, circuitSystem, isCable, loopRuns, pipeDiameter, runLength, serviceDiscipline } from './services.js'

type XY = [number, number]
const list = (items: string[]) => '(' + items.join(',') + ')'
function text(s: string) {
  return (
    "'" +
    s.replace(/'|\\|[^ -~]/g, (c) =>
      c === "'"
        ? "''"
        : '\\X2\\' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') + '\\X0\\',
    ) +
    "'"
  )
}
function real(n: number) {
  if (!Number.isFinite(n)) throw Error('Non-finite IFC dimension')
  return n.toFixed(9).replace(/0+$/, '')
}
function rectangle(x: number, y: number, w: number, d: number): XY[] {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + d],
    [x, y + d],
  ]
}
const networks: Record<ServiceSystem, string> = {
  cold_water: 'DOMESTICCOLDWATER',
  hot_water: 'DOMESTICHOTWATER',
  hot_water_return: 'DOMESTICHOTWATER',
  black_water: 'SEWAGE',
  grey_water: 'WASTEWATER',
  rain_water: 'RAINWATER',
  gas: 'GAS',
  electric: 'ELECTRICAL',
  knx: 'CONTROL',
  refrigerant: 'REFRIGERATION',
  condensate: 'DRAINAGE',
  supply_air: 'VENTILATION',
  return_air: 'VENTILATION',
  exhaust_air: 'EXHAUST',
  ethernet: 'DATA',
  fibre: 'COMMUNICATION',
  audio: 'ELECTROACOUSTIC',
  intrusion_alarm: 'SECURITY',
  fire_alarm: 'FIREPROTECTION',
  flood_alarm: 'SIGNAL',
  solar_electric: 'POWERGENERATION',
  solar_heating: 'HEATING',
  heating_flow: 'HEATING',
  heating_return: 'HEATING',
  flue: 'EXHAUST',
}
const pointClasses: Record<PointType, [string, string]> = {
  socket: ['OUTLET', '.POWEROUTLET.'],
  switch: ['SWITCHINGDEVICE', '.TOGGLESWITCH.'],
  light: ['LIGHTFIXTURE', '.POINTSOURCE.'],
  sensor: ['SENSOR', '.NOTDEFINED.'],
  actuator: ['ACTUATOR', '.ELECTRICACTUATOR.'],
  toilet: ['SANITARYTERMINAL', '.TOILETPAN.'],
  basin: ['SANITARYTERMINAL', '.WASHHANDBASIN.'],
  bidet: ['SANITARYTERMINAL', '.BIDET.'],
  shower: ['SANITARYTERMINAL', '.SHOWER.'],
  bath: ['SANITARYTERMINAL', '.BATH.'],
  kitchen_sink: ['SANITARYTERMINAL', '.SINK.'],
  laundry_sink: ['SANITARYTERMINAL', '.SINK.'],
  washing_machine: ['ELECTRICAPPLIANCE', '.WASHINGMACHINE.'],
  dishwasher: ['ELECTRICAPPLIANCE', '.DISHWASHER.'],
  tap: ['VALVE', '.FAUCET.'],
  irrigation: ['VALVE', '.FAUCET.'],
  floor_drain: ['WASTETERMINAL', '.FLOORTRAP.'],
  data_socket: ['OUTLET', '.DATAOUTLET.'],
  fibre_socket: ['OUTLET', '.COMMUNICATIONSOUTLET.'],
  access_point: ['COMMUNICATIONSAPPLIANCE', '.NETWORKAPPLIANCE.'],
  camera: ['AUDIOVISUALAPPLIANCE', '.CAMERA.'],
  speaker: ['AUDIOVISUALAPPLIANCE', '.SPEAKER.'],
  motion_detector: ['SENSOR', '.MOVEMENTSENSOR.'],
  opening_contact: ['SENSOR', '.CONTACTSENSOR.'],
  keypad: ['SWITCHINGDEVICE', '.KEYPAD.'],
  siren: ['ALARM', '.SIREN.'],
  smoke_detector: ['SENSOR', '.SMOKESENSOR.'],
  heat_detector: ['SENSOR', '.HEATSENSOR.'],
  call_point: ['ALARM', '.MANUALPULLBOX.'],
  flood_detector: ['SENSOR', '.MOISTURESENSOR.'],
  shutoff_valve: ['VALVE', '.ISOLATING.'],
  solar_panel: ['SOLARDEVICE', '.SOLARPANEL.'],
  solar_collector: ['SOLARDEVICE', '.SOLARCOLLECTOR.'],
  inverter: ['TRANSFORMER', '.INVERTER.'],
  water_heater: ['BOILER', '.WATER.'],
  hot_water_tank: ['TANK', '.STORAGE.'],
  heat_pump: ['UNITARYEQUIPMENT', '.NOTDEFINED.'],
  boiler: ['BOILER', '.WATER.'],
  biomass_boiler: ['BOILER', '.WATER.'],
  stove: ['SPACEHEATER', '.NOTDEFINED.'],
  radiator: ['SPACEHEATER', '.RADIATOR.'],
  ac_indoor: ['UNITARYEQUIPMENT', '.SPLITSYSTEM.'],
  ac_outdoor: ['UNITARYEQUIPMENT', '.SPLITSYSTEM.'],
  fan_coil: ['UNITARYEQUIPMENT', '.NOTDEFINED.'],
  manifold: ['PIPEFITTING', '.JUNCTION.'],
  thermostat: ['UNITARYCONTROLELEMENT', '.THERMOSTAT.'],
  oven: ['ELECTRICAPPLIANCE', '.ELECTRICCOOKER.'],
  hob: ['ELECTRICAPPLIANCE', '.ELECTRICCOOKER.'],
  refrigerator: ['ELECTRICAPPLIANCE', '.REFRIGERATOR.'],
  hood: ['ELECTRICAPPLIANCE', '.KITCHENMACHINE.'],
  dryer: ['ELECTRICAPPLIANCE', '.TUMBLEDRYER.'],
  ev_charger: ['OUTLET', '.POWEROUTLET.'],
  urinal: ['SANITARYTERMINAL', '.URINAL.'],
  shutter_motor: ['ELECTRICMOTOR', '.NOTDEFINED.'],
}
const shutterClasses: Record<ShutterType, string> = {
  roller: '.SHUTTER.',
  venetian: '.JALOUSIE.',
  screen: '.AWNING.',
  blind: '.NOTDEFINED.',
}
/** Native class and predefined type. An empty type means the class has none. */
function memberClass(m: Member): [string, string] {
  if (m.pointType) return pointClasses[m.pointType]
  const system = m.systems?.[0]
  const cable = !!system && isCable(system)
  switch (m.kind) {
    case 'beam':
      return ['BEAM', '.BEAM.']
    case 'column':
      return ['COLUMN', '.COLUMN.']
    case 'deck':
      return ['SLAB', '.FLOOR.']
    case 'duct':
      return cable
        ? ['CABLECARRIERSEGMENT', '.CABLETRUNKINGSEGMENT.']
        : ['DUCTSEGMENT', '.RIGIDSEGMENT.']
    case 'pipe':
      return cable
        ? ['CABLECARRIERSEGMENT', '.CONDUITSEGMENT.']
        : ['PIPESEGMENT', '.RIGIDSEGMENT.']
  }
  switch (m.boxType) {
    case 'chamber':
      return ['DISTRIBUTIONCHAMBERELEMENT', '.INSPECTIONCHAMBER.']
    case 'junction':
      return cable ? ['JUNCTIONBOX', '.NOTDEFINED.'] : ['PIPEFITTING', '.JUNCTION.']
    case 'panel':
      if (m.systems?.includes('electric')) return ['ELECTRICDISTRIBUTIONBOARD', '.DISTRIBUTIONBOARD.']
      if (system?.endsWith('_alarm')) return ['UNITARYCONTROLELEMENT', '.ALARMPANEL.']
      if (system === 'ethernet' || system === 'fibre')
        return ['COMMUNICATIONSAPPLIANCE', '.NETWORKHUB.']
      if (system === 'audio') return ['AUDIOVISUALAPPLIANCE', '.AMPLIFIER.']
      return ['ELECTRICDISTRIBUTIONBOARD', '.DISTRIBUTIONBOARD.']
    case 'meter':
      return cable
        ? ['FLOWMETER', '.ENERGYMETER.']
        : m.systems?.[0] === 'gas'
          ? ['FLOWMETER', '.GASMETER.']
          : ['FLOWMETER', m.systems?.[0]?.endsWith('water') ? '.WATERMETER.' : '.NOTDEFINED.']
    default:
      return ['DISTRIBUTIONFLOWELEMENT', '']
  }
}

export interface IfcOptions {
  /** Keep this namespace stable across revisions of the same building. */
  projectId?: string
  timestamp?: Date
}

/** IFC4 STEP, local coordinates in metres, all storeys. */
export async function exportIFC(model: Model, options: IfcOptions = {}): Promise<string> {
  const protection=perimeterReview(model)
  const foundationStudies=foundations(model)
  if (model.version !== 4 || !model.floors.length)
    throw Error('Expected an Arqon IR 4 building with storeys.')
  if (!globalThis.crypto?.subtle)
    throw Error('Use HTTPS, localhost or the offline file for IFC export.')
  const junctions = new Map(frameJunctions(model).map(row=>[row.host,row]))
  const lintels = new Set([...junctions.values()].flatMap(row=>row.openings.flatMap(o=>
    o.lintel ? [row.host.split('/')[0]+'.'+o.lintel.beam] : [])))
  const projectId = options.projectId ?? model.building
  if (!projectId.trim()) throw Error('Missing IFC project ID')
  const timestamp = (options.timestamp ?? new Date()).toISOString().slice(0, 19)
  const rows: string[] = [],
    ids: Promise<void>[] = [],
    keys = new Set<string>()
  const preserved = new Map<string, string>()
  const assigned = new Set<string>()
  for (const floor of model.floors)
    for (const wall of floor.walls)
      for (const item of [wall, ...wall.openings]) {
        if (item.ifcId != null) {
          if (!/^[0-3][a-zA-Z0-9_$]{21}$/.test(item.ifcId)) throw Error('Invalid IFC GlobalId')
          preserved.set(floor.name + '.' + item.id, item.ifcId)
        }
      }
  for(const f of model.floors)for(const g of f.forms??[])if(g.ifcId){if(!/^[0-3][a-zA-Z0-9_$]{21}$/.test(g.ifcId))throw Error('Invalid IFC GlobalId');preserved.set(f.name+'.'+g.id,g.ifcId)}
  function add(type: string, args: string) {
    const ref = '#' + (rows.length + 1)
    rows.push(ref + '=IFC' + type + '(' + args + ');')
    return ref
  }
  function root(type: string, key: string, name: string | null, attrs: string) {
    const identity = JSON.stringify(['arqon', projectId, type, key])
    if (keys.has(identity)) throw Error('Duplicate IFC identity ' + key)
    keys.add(identity)
    const i = rows.length
    const ref = add(type, "'@',$," + (name === null ? '$' : text(name)) + ',$,' + attrs)
    ids.push(
      Promise.resolve(
        (['WALL', 'WINDOW', 'DOOR','SLAB','ROOF'].includes(type) ? preserved.get(key) : undefined) ??
          globalId(identity),
      ).then((id) => {
        if (assigned.has(id)) throw Error('Duplicate IFC GlobalId ' + id)
        assigned.add(id)
        rows[i] = rows[i]!.replace("'@'", () => text(id))
      }),
    )
    return ref
  }
  const point = (...coords: number[]) => add('CARTESIANPOINT', list(coords.map(real)))
  const direction = (...coords: number[]) => add('DIRECTION', list(coords.map(real)))
  const up = direction(0, 0, 1),
    east = direction(1, 0, 0)
  const axis = (x = 0, y = 0, z = 0, dir = east) =>
    add('AXIS2PLACEMENT3D', [point(x, y, z), up, dir].join(','))
  const zero = axis()
  function place(parent: string, x = 0, y = 0, z = 0, dir = east) {
    return add(
      'LOCALPLACEMENT',
      parent + ',' + (x || y || z || dir !== east ? axis(x, y, z, dir) : zero),
    )
  }
  const ctx = add('GEOMETRICREPRESENTATIONCONTEXT', "$,'Model',3,1.E-6," + zero + ',$')
  const body = add(
    'GEOMETRICREPRESENTATIONSUBCONTEXT',
    "'Body','Model',*,*,*,*," + ctx + ',$,.MODEL_VIEW.,$',
  )
  const units = add(
    'UNITASSIGNMENT',
    list([
      add('SIUNIT', '*,.LENGTHUNIT.,$,.METRE.'),
      add('SIUNIT', '*,.AREAUNIT.,$,.SQUARE_METRE.'),
      add('SIUNIT', '*,.VOLUMEUNIT.,$,.CUBIC_METRE.'),
      add('SIUNIT', '*,.PLANEANGLEUNIT.,$,.RADIAN.'),
    ]),
  )
  function solid(points: XY[], height: number, z = 0) {
    if (height <= 0 || points.length < 3) throw Error('Invalid IFC extrusion')
    const poly = points.map(([x, y]) => point(x, y))
    poly.push(poly[0]!)
    const profile = add('ARBITRARYCLOSEDPROFILEDEF', '.AREA.,$,' + add('POLYLINE', list(poly)))
    return add('EXTRUDEDAREASOLID', [profile, z ? axis(0, 0, z) : zero, up, real(height)].join(','))
  }
  function shape(...solids: string[]) {
    const rep = add('SHAPEREPRESENTATION', body + ",'Body','SweptSolid'," + list(solids))
    return add('PRODUCTDEFINITIONSHAPE', '$,$,(' + rep + ')')
  }
  /** A round pipe along a serpentine. Each turn is a semicircle between two runs. */
  function serpentine(path: XY[], z: number, radius: number) {
    const coords: XY[] = []
    const segments: string[] = []
    for (const run of loopRuns(path)) {
      coords.push(run.from, run.to)
      const n = coords.length
      segments.push(`IFCLINEINDEX((${n - 1},${n}))`)
      if (!run.turn) continue
      coords.push(run.turn)
      segments.push(`IFCARCINDEX((${n},${n + 1},${n + 2}))`)
    }
    const points = add('CARTESIANPOINTLIST3D', list(coords.map(([x, y]) => list([x, y, z].map(real)))))
    const curve = add('INDEXEDPOLYCURVE', points + ',' + list(segments) + ',.F.')
    const disk = add('SWEPTDISKSOLID', [curve, real(radius), '$', '$', '$'].join(','))
    const rep = add('SHAPEREPRESENTATION', body + ",'Body','AdvancedSweptSolid',(" + disk + ')')
    return add('PRODUCTDEFINITIONSHAPE', '$,$,(' + rep + ')')
  }
  const aggregate = (key: string, parent: string, children: string[]) => {
    if (children.length) root('RELAGGREGATES', key, null, parent + ',' + list(children))
  }
  const materials = new Map<string, string>()
  for (const mat of model.materials) materials.set(mat.id, add('MATERIAL', text(mat.id) + ',$,$'))
  const layers = new Map<string, string>()
  for (const a of model.assemblies) {
    const refs = a.layers.map((l) =>
      add('MATERIALLAYER', materials.get(l.material) + ',' + real(l.thickness) + ',$,$,$,$,$'),
    )
    layers.set(a.id, add('MATERIALLAYERSET', list(refs) + ',' + text(a.id) + ',$'))
  }
  function properties(
    key: string,
    product: string,
    values: Record<string, string | number | null | undefined>,
  ) {
    const props = Object.entries({ ArqonId: key, ...values }).flatMap(([name, value]) => {
      if (value == null) return []
      const v =
        typeof value === 'number'
          ? (name==='FallPercent' ? 'IFCREAL' : name.endsWith('Volume') ? 'IFCVOLUMEMEASURE' : name.endsWith('Area') ? 'IFCAREAMEASURE' : 'IFCLENGTHMEASURE') +
            '(' +
            real(value) +
            ')'
          : 'IFCLABEL(' + text(value) + ')'
      return [add('PROPERTYSINGLEVALUE', text(name) + ',$,' + v + ',$')]
    })
    const pset = root('PROPERTYSET', key, 'Arqon_Identity', list(props))
    root('RELDEFINESBYPROPERTIES', key, null, '(' + product + '),' + pset)
  }
  const project = root('PROJECT', 'project', model.building, '$,$,$,(' + ctx + '),' + units)
  const sitePos = place('$'),
    buildingPos = place(sitePos)
  const site = root('SITE', 'site', 'Site', '$,' + sitePos + ',$,$,.ELEMENT.,$,$,$,$,$')
  const building = root(
    'BUILDING',
    'building',
    model.building,
    '$,' + buildingPos + ',$,$,.ELEMENT.,$,$,$',
  )
  aggregate('project', project, [site])
  aggregate('site', site, [building])
  const storeys: string[] = []
  const services = new Map<ServiceSystem, string[]>()
  const circuits = new Map<string, { refs: string[]; points: Member[] }>()
  const elementRefs = new Map<string, string>()
  const joints: { from: string; to: string; key: string; pos: string; system: ServiceSystem }[] = []
  const returns = returnRows(model)
  for (const floor of model.floors) {
    const f = floor.name,
      base = place(buildingPos, 0, 0, floor.elevation)
    const storey = root(
      'BUILDINGSTOREY',
      f,
      f,
      '$,' + base + ',$,$,.ELEMENT.,' + real(floor.elevation),
    )
    storeys.push(storey)
    const elements: string[] = [],
      spaces: string[] = []
    const spaceRefs = new Map<string, string>()
    function product(
      type: string,
      key: string,
      placement: string,
      geometry: string,
      extra: string,
      contained = true,
      objectType = '$',
    ) {
      const ref = root(type, key, key, [objectType, placement, geometry, text(key), extra].filter(Boolean).join(','))
      if (contained) elements.push(ref)
      return ref
    }
    for (const p of returns) {
      if (p.floor !== f) continue
      const pos = place(base, p.x, p.y, p.z - floor.elevation)
      const body = shape(solid(rectangle(0, 0, p.width, p.depth), p.height))
      const part = product('COVERING', p.id, pos, body, '.INSULATION.')
      properties(p.id, part, {
        Target: p.target, HostWall: p.wall, Thickness: p.thickness,
        NetArea: p.area, NetVolume: p.volume,
      })
      root('RELASSOCIATESMATERIAL', p.id, null, '(' + part + '),' + materials.get(p.material))
    }
      function bodyMesh(...parts:ReturnType<typeof formMesh>[]){return tessellation(true,...parts)}
      function tessellation(closed:boolean,...parts:ReturnType<typeof formMesh>[]){
        const items=parts.map(({vertices,faces})=>{
          const points=add('CARTESIANPOINTLIST3D',list(vertices.map(p=>list(p.map(v=>Number.isFinite(v)?v.toFixed(13).replace(/0+$/,''):real(v))))))
          return add('TRIANGULATEDFACESET',points+(closed?',$,.T.,':',$,.F.,')+list(faces.map(t=>list(t.map(i=>String(i+1)))))+',$')
        })
        const rep=add('SHAPEREPRESENTATION',body+",'Body','Tessellation',"+list(items))
        return add('PRODUCTDEFINITIONSHAPE','$,$,('+rep+')')
      }
    for(const w of siteWalls(model))if(w.spec.floor===f){
      for(const [i,p] of w.pieces.entries()){
        const id='SiteWall/'+w.spec.id+'/'+p.role+'/'+i
        const [type,tag]=p.gate?['DOOR',real(p.h/1000)+','+real((p.b-p.a)/1000)+',.GATE.,'+(p.gate.type==='sliding'?'.SLIDING_TO_RIGHT.':'.SINGLE_SWING_LEFT.')+',$']:
        p.role==='footing'?['FOOTING','.STRIP_FOOTING.']:p.role==='post'?['COLUMN','.COLUMN.']:p.role==='wall'?['WALL','.SOLIDWALL.']:p.role==='panel'?['RAILING','.GUARDRAIL.']:['BUILDINGELEMENTPROXY','.USERDEFINED.']
        const part=product(type!,id,place(base),bodyMesh(p.mesh),tag!,true,text(p.role))
        properties(id,part,{Host:w.spec.id,Role:p.role,Construction:w.spec.kind,Operation:p.gate?.type,RetainedHeight:(w.spec.retained??0)/1000,NetVolume:p.volume})
      }
    }
    const grid=model.routingMm?.terrain
    if(grid?.floor===f){
      const quantities=earthworks(grid)
      for(const stage of ['existing','proposed'] as const){
        const id='Terrain/'+grid.id+'/'+stage
        const part=product('GEOGRAPHICELEMENT',id,place(base),tessellation(false,terrainMesh(grid,stage)),'.TERRAIN.')
        properties(id,part,{Stage:stage,FloorDatum:grid.datum/1000,PlanArea:stage==='existing'?quantities.existingAreaM2:quantities.proposedAreaM2,
          ...(grid.tin?{ComparisonArea:quantities.areaM2,Surface:stage==='existing'||!grid.xs.length?'TIN':'Grid'}:{}),
          ...(stage==='proposed'&&grid.pads?.length?{Surface:'Graded TIN',BuildingPads:grid.pads.map(p=>p.id).join(', ')}:{}),
          CutVolume:stage==='proposed'?quantities.cutM3:null,FillVolume:stage==='proposed'?quantities.fillM3:null})
      }
      if(grid.tin && (grid.tin.contours.length || grid.tin.breaklines.length)){
        const context=add('GEOMETRICREPRESENTATIONSUBCONTEXT',"'Annotation','Model',*,*,*,*,"+ctx+',$,.MODEL_VIEW.,$')
        const tin=grid.tin
        const coords=new Map<number,string>()
        function vertex(i:number){
          let ref=coords.get(i)
          if(!ref){
            const [x,y]=tin.points[i]!
            ref=point(x/1000,y/1000,grid!.existing[i]!/1000)
            coords.set(i,ref)
          }
          return ref
        }
        for(const [role,paths] of [['Contour',tin.contours],['Breakline',tin.breaklines]] as const){
          if(!paths.length)continue
          const id='Terrain/'+grid.id+'/existing/'+role
          const lines=paths.map(path=>add('POLYLINE',list(path.map(vertex))))
          const rep=add('SHAPEREPRESENTATION',context+",'Annotation','Curve3D',"+list(lines))
          const shape=add('PRODUCTDEFINITIONSHAPE','$,$,('+rep+')')
          const ref=root('ANNOTATION',id,id,[text(role),place(base),shape].join(','))
          elements.push(ref)
          properties(id,ref,{Host:'Terrain/'+grid.id+'/existing',Role:role,FloorDatum:grid.datum/1000})
        }
      }
      for(const study of grading(grid)?.pads??[]) for(const w of study.walls)if(w.pieces.length){
        const id='Terrain/'+grid.id+'/Pad/'+study.pad.id+'/'+w.side
        const part=product('WALL',id,place(base),bodyMesh(...w.pieces),'.USERDEFINED.',true,text('Retaining wall'))
        properties(id,part,{Host:study.pad.id,Side:w.side,Thickness:w.thickness/1000,MaxHeight:w.maxHeightM,NetArea:w.areaM2,NetVolume:w.volumeM3,ReturnLength:w.returnLengthM,...(w.heights?{MinHeightStart:w.heights[0]/1000,MinHeightEnd:w.heights[1]/1000}:{})})
        const q=w.construction
        if(!q)continue
        const review=q.issues.join(', ')
        if(w.footing){
          const key=id+'/footing'
          const f=product('FOOTING',key,place(base),bodyMesh(...w.layers.footing),'.STRIP_FOOTING.')
          properties(key,f,{Host:id,Width:w.footing.width/1000,Depth:w.footing.depth/1000,Inset:w.footing.inset/1000,Embed:w.footing.embed/1000,TopLevel:q.footingTopM,NetVolume:q.footingM3})
        }
        if(w.membrane){
          const key=id+'/membrane'
          const m=product('COVERING',key,place(base),bodyMesh(...w.layers.membrane),'.MEMBRANE.')
          properties(key,m,{Host:id,Face:w.membrane.face,Thickness:w.membrane.thickness/1000,NetArea:q.membraneM2,NetVolume:q.membraneM3})
        }
        if(w.drain){
          const key=id+'/drain'
          const pipe=product('PIPESEGMENT',key,place(base),bodyMesh(...w.layers.drain),'.RIGIDSEGMENT.',true,text('Retaining wall drain'))
          properties(key,pipe,{Host:id,Face:w.drain.face,Diameter:w.drain.diameter/1000,FallPercent:w.drain.fall,Length:q.drainM,StartLevel:q.drainStartM?.[2],EndLevel:q.drainEndM?.[2],MinCover:q.minCoverM,Review:review})
          if(w.layers.gravel.length){
            const g=product('BUILDINGELEMENTPROXY',id+'/gravel',place(base),bodyMesh(...w.layers.gravel),'.USERDEFINED.',true,text('Drain gravel'))
            properties(id+'/gravel',g,{Host:key,Cover:w.drain.gravel/1000,NetVolume:q.gravelM3})
          }
          if(w.layers.fabric.length){
            const wrap=product('COVERING',id+'/fabric',place(base),tessellation(false,...w.layers.fabric),'.USERDEFINED.',true,text('Geotextile'))
            properties(id+'/fabric',wrap,{Host:key,NetArea:q.fabricM2})
          }
        }
      }
      for(const d of grid.buried)for(const [i,p] of d.path.slice(1).entries()){
        const id='Buried/'+d.id+'/'+i
        const cable=d.kind==='power'||d.kind==='data'
        const part=product(cable?'CABLECARRIERSEGMENT':'PIPESEGMENT',id,place(base),bodyMesh(drainMesh(d.path[i]!,p,d.diameter)),cable?'.CONDUITSEGMENT.':'.RIGIDSEGMENT.')
        properties(id,part,{Service:d.kind,Diameter:d.diameter/1000,CoverTarget:grid.cover/1000,SeparationTarget:grid.separation/1000})
      }
    }
    for(const s of protection)if(s.floor===f){
      for(const l of s.liners){
        const id='Membrane/'+s.id+'/'+l.id
        const part=product('COVERING',id,place(base),bodyMesh(foundationMesh(l.skin,l.holes)),'.MEMBRANE.')
        properties(id,part,{Host:l.host,Face:l.face,Material:l.material,NetArea:l.areaM2,LapArea:l.lapM2,Join:l.join,Review:l.issues.join(', ')})
      }
      for(const d of s.drains)for(const [i,p] of d.segments.entries()){
        const id='Perimeter/'+s.id+'/'+d.id+'/'+i
        const part=product('PIPESEGMENT',id,place(base),bodyMesh(drainMesh(p.a,p.b,d.diameter)),'.RIGIDSEGMENT.')
        properties(id,part,{Diameter:d.diameter/1000,GravelCover:d.gravel/1000,Geotextile:String(d.fabric),FallPercent:p.fallPercent,Destination:d.network+'/'+d.chamber,Review:d.issues.join(', ')})
      }
    }
    for(const s of foundationStudies)if(s.floor===f)for(const h of s.members){
      const id='Foundation/'+s.id+'/'+h.id
      const type={pad:'FOOTING',strip:'FOOTING',beam:'BEAM',raft:'SLAB',retaining:'WALL'}[h.kind]
      const tag={pad:'.PAD_FOOTING.',strip:'.STRIP_FOOTING.',beam:'.BEAM.',raft:'.BASESLAB.',retaining:'.NOTDEFINED.'}[h.kind]
      const part=product(type,id,place(base),bodyMesh(foundationMesh(h,[])),tag)
      properties(id,part,{Role:h.kind,GrossVolume:h.grossM3,NetVolume:h.netM3,Waterproofing:h.waterproof?'declared':'unspecified'})
      for(const o of h.holes){
        const name=id+'/'+o.id
        const bore=voidHost(part,name,place(base),bodyMesh(foundationMesh(h,[o],'bore')))
        properties(name,bore,{Diameter:o.diameter/1000,ClearDiameter:o.clearDiameter/1000,Seal:o.sealed?'declared':'unconfirmed',Routes:o.routes.join(', ')||'none'})
        if(o.sleeve){
          const sleeve=product('PIPESEGMENT',name+'/sleeve',place(base),bodyMesh(foundationMesh(h,[o],'sleeve')),'.RIGIDSEGMENT.',true,text('Sleeve'))
          properties(name+'/sleeve',sleeve,{Host:id,Thickness:o.sleeve/1000,Length:o.lengthM})
          root('RELFILLSELEMENT',name+'/fill',null,bore+','+sleeve)
        }
      }
    }
    for(const s of crawlspaces(model))if(s.floor===f)for(const {vent:v,index,mesh} of crawlDucts(s)){
      const id="Crawlspace/"+s.id+"/"+v.id+"/"+index
      const part=product("DUCTSEGMENT",id,place(base),bodyMesh(mesh),".RIGIDSEGMENT.")
      properties(id,part,{Zone:v.from,To:v.to??"outside",Mount:v.mode,Diameter:v.diameter/1000,Status:v.open?"open":"obstructed"})
    }
    for(const s of ventilation(model))if(s.floor===f){
      for(const p of airGeometry(s)){
        const id='Ventilation/'+s.id+'/'+p.id
        const d=p.duct
        const type=d?'DUCTSEGMENT':p.role==='unit'?(s.kind==='double'?'UNITARYEQUIPMENT':'FAN'):p.role==='junction'?'DUCTFITTING':'AIRTERMINAL'
        const part=product(type,id,place(base),bodyMesh(p.mesh),d?'.RIGIDSEGMENT.':'.NOTDEFINED.')
        properties(id,part,{System:s.id,Role:p.role,...(d?{From:d.from,To:d.to,Length:d.lengthM,FlowM3h:d.flow,Mount:d.mode,Host:d.host??undefined,Clearance:d.clearance/1000,...(d.height?{Width:d.width/1000,Height:d.height/1000}:{Diameter:d.width/1000})}:{Room:s.nodes.find(n=>n.id===p.id)?.room??undefined})})
      }
    }
    for(const n of stormwater(model))if(n.floor===f){
      const prefix='Stormwater/'+n.spec.roof+'/'
      for(const p of n.pipes){
        const id=prefix+p.from+'/'+p.to
        const part=product('PIPESEGMENT',id,place(base),bodyMesh(p.mesh),'.RIGIDSEGMENT.')
        properties(id,part,{Host:n.spec.roof,From:p.from,To:p.to,Length:p.lengthM,Diameter:p.mm/1000,...(p.installation && p.installation.mode!=='unspecified'?{
          RouteId:p.installation.id,Mount:p.installation.mode,RouteHost:p.installation.host,Clearance:p.installation.clearance/1000
        }:{}),ContributingArea:p.areaM2,Role:p.kind})
      }
      for(const q of n.components){
        const id=prefix+q.id
        const detail=n.boxes.find(d=>d.id===q.id)
        const [type,tag]=q.kind==='gully'?['WASTETERMINAL','.GULLYSUMP.']:q.kind==='trap'?['DISTRIBUTIONCHAMBERELEMENT','.SUMP.']:q.kind==='chamber'?['DISTRIBUTIONCHAMBERELEMENT','.INSPECTIONCHAMBER.']:q.kind==='overflow'?['WASTETERMINAL','.ROOFDRAIN.']:['BUILDINGELEMENTPROXY','.NOTDEFINED.']
        const part=product(type!,id,place(base),bodyMesh(q.mesh),tag!)
        properties(id,part,{Host:n.spec.roof,Role:q.kind,...(detail?{Rim:detail.spec.rim/1000,Bottom:detail.spec.bottom/1000,OutletInvert:detail.outlet/1000,SumpDepth:detail.sump/1000,StorageM3:detail.storageL/1000,InletArea:detail.spec.areaM2??0,Ports:detail.ports.map(p=>p.other+'='+p.invert).join('|')}: {})})
      }
    }
    const lights=skylights(model).filter(l=>l.floor===f)
    function addLight(l:typeof lights[number],host:string,slab=false){
      const id='Skylight/'+l.spec.id
      const hole=voidHost(host,id+(slab&&l.depth?'/shaft':'/void'),place(base),
        slab?shape(solid(l.ring,l.slab+.02,floor.height-.01)):bodyMesh(l.voidMesh))
      if(slab&&l.depth)return
      if(!l.spec.open){
        const panels=l.parts.filter(p=>p.kind==='frame'||p.kind==='glass')
        const fill=product('WINDOW',id,place(base),bodyMesh(...panels.map(p=>p.mesh)),
          real(l.spec.length/1000)+','+real(l.spec.width/1000)+',.SKYLIGHT.,.NOTDEFINED.,$')
        root('RELFILLSELEMENT',id,null,hole+','+fill)
        properties(id,fill,{Host:l.host,GlassArea:l.glassM2,OpeningArea:l.planM2})
      }
      for(const p of l.parts)if(p.kind!=='glass'&&p.kind!=='frame'){
        const tag=id+'/'+p.kind
        const part=product('BUILDINGELEMENTPROXY',tag,place(base),bodyMesh(p.mesh),'.USERDEFINED.',true,text(p.kind))
        properties(tag,part,{Host:l.host,Role:p.kind})
      }
    }
    for(const c of catchments(model))if(c.spec.floor===f){
      const id='Catchment/'+c.spec.id
      for(const p of c.planes){
        const key=id+'/plane/'+p.face
        const part=product('ROOF',key,place(base),bodyMesh(grossRoof.get(p)??p.mesh),'.FREEFORM.')
        const cuts=lights.filter(l=>l.host===key)
        for(const l of cuts)addLight(l,part)
        properties(key,part,{Host:c.spec.id,PlanArea:p.planM2-cuts.reduce((a,l)=>a+l.planM2,0),SurfaceArea:p.surfaceM2-cuts.reduce((a,l)=>a+l.surfaceM2,0),SlopePercent:p.slope})
      }
      for(const p of c.terminals){
        const key=id+'/outlet/'+p.n
        const part=product('WASTETERMINAL',key,place(base),bodyMesh(p.mesh),'.ROOFDRAIN.')
        properties(key,part,{Host:c.spec.id,ContributingArea:c.basins.find(b=>b.target==='outlet/'+p.n)!.planM2})
      }
    }
    for(const d of drainage(model))if(d.floor===f)for(const [i,p] of d.parts.entries()){
      const key='Drainage/'+d.roof+'/'+i
      const part=product(p.kind==='outlet'?'WASTETERMINAL':'PIPESEGMENT',key,place(base),bodyMesh(p.mesh),p.kind==='outlet'?'.ROOFDRAIN.':p.kind==='gutter'?'.GUTTER.':'.RIGIDSEGMENT.')
      properties(key,part,{Host:d.roof,Length:p.length,Role:p.kind})
    }
    for(const run of runs(model))if(run.floor===f)for(const p of run.pieces){
      const key='Membrane/'+run.id+'/'+p.strip+'/'+p.segment
      const pos=place(base,p.x,p.y,p.z-floor.elevation)
      const part=product('COVERING',key,p.mesh?place(base):pos,p.mesh?bodyMesh(p.mesh):shape(solid(rectangle(0,0,p.width,p.depth),p.height)),'.MEMBRANE.')
      const volume=p.volume??p.width*p.depth*p.height
      properties(key,part,{Run:run.id,Role:run.role,HostWall:run.wall,Thickness:run.mm/1000,GrossArea:volume*1000/run.mm,GrossVolume:volume})
      root('RELASSOCIATESMATERIAL',key,null,'('+part+'),'+materials.get(run.material))
    }
    function voidHost(host: string, key: string, pos: string, geometry: string) {
      const opening = product('OPENINGELEMENT', key, pos, geometry, '.OPENING.', false)
      root('RELVOIDSELEMENT', key, null, host + ',' + opening)
      return opening
    }
    const formRefs=new Map<string,string>()
    for(const form of floor.forms??[]){
      const key=f+'.'+form.id
      const pos=place(base)
      const ref=product(form.role.toUpperCase(),key,pos,bodyMesh(formMesh(form)),form.pitch?(form.pitch.kind==='hip'?'.HIP_ROOF.':'.FREEFORM.'):'.NOTDEFINED.')
      for(const [i,part] of roofDrainage(form).entries()){
        const name=key+'.'+part.kind+i
        const item=product('PIPESEGMENT',name,place(pos),bodyMesh(part.mesh),part.kind==='gutter'?'.GUTTER.':'.RIGIDSEGMENT.')
        properties(name,item,{Host:key,Length:part.length})
      }
      formRefs.set(form.id,ref)
      for(const join of form.detailing?.joins??[])root("RELCONNECTSELEMENTS",key+"."+join.side,null,"$,"+formRefs.get(join.host)+","+ref)
      for(const {opening:o,fill:f,voidMesh,frame,panel,lintel} of hostedParts(form)){
        const id=key+'.'+o.id,type=f.kind.toUpperCase()
        const hole=voidHost(ref,id+'.void',place(pos),bodyMesh(voidMesh))
        const fill=product(type,id,place(pos),bodyMesh(...frame,panel),real(o.head-o.sill)+','+real(f.width)+',.'+type+'.,.NOTDEFINED.,$')
        root('RELFILLSELEMENT',id,null,hole+','+fill)
        properties(id,fill,{Host:key,Frame:f.frame,Sill:o.sill,Depth:f.depth,Swing:f.swing})
        if(lintel){
          const lintelKey=id+'.lintel'
          const beam=product('BEAM',lintelKey,place(pos),bodyMesh(lintel),'.LINTEL.')
          properties(lintelKey,beam,{Host:key,Bearing:f.bearing,Height:f.lintel})
        }
      }
      properties(key,ref,{NetVolume:form.volume,...(form.detailing?{Assembly:form.detailing.assembly,Openings:String(form.detailing.openings.length)}: {})})
      if(form.detailing)root('RELASSOCIATESMATERIAL',key,null,'('+ref+'),'+layers.get(form.detailing.assembly))
    }
    for (const { geometry: plate, thickness, id } of slabs(floor)) {
      const key = f + '.' + id
      const pos = place(base, 0, 0, -thickness)
      const slab = product('SLAB', key, pos, shape(solid(plate.boundary, thickness)), '.FLOOR.')
      properties(key, slab, { Thickness: thickness, NetArea: plate.netArea })
      plate.voids.forEach((ring, index) =>
        voidHost(
          slab,
          key + '.void' + (index + 1),
          place(pos, 0, 0, -0.01),
          shape(solid(ring, thickness + 0.02)),
        ),
      )
    }
    for (const r of floor.rooms) {
      const key = f + '.' + r.name
      const space = root(
        'SPACE',
        key,
        key,
        [
          '$',
          place(base),
          shape(solid(r.boundary, floor.height)),
          '$',
          '.ELEMENT.',
          '.SPACE.',
          '$',
        ].join(','),
      )
      spaces.push(space)
      spaceRefs.set(r.name, space)
      properties(key, space, {
        Kind: r.kind,
        PlanArea: r.area,
        Finish: r.finish,
        Ceiling: r.ceiling,
      })
      if (!floor.construction) {
        const slabPos = place(base, 0, 0, -floor.slab - (r.kind === 'pool' ? 0.06 : 0))
        const slab = product(
          'SLAB',
          key + '.slab',
          slabPos,
          shape(solid(r.boundary, floor.slab)),
          '.FLOOR.',
        )
        properties(key + '.slab', slab, { Thickness: floor.slab, Finish: r.finish })
        const s = floor.stair
        if (s && s.room === r.name)
          voidHost(
            slab,
            key + '.well',
            place(slabPos, s.x, s.y, -0.01),
            shape(solid(rectangle(0, 0, s.width, s.depth), floor.slab + 0.02)),
          )
      }
      if (r.kind === 'room' && floor.roofThickness) {
        const t = floor.roofThickness
        const roof = product(
          'SLAB',
          key + '.roof',
          place(base, 0, 0, floor.height),
          shape(solid(r.boundary, t)),
          '.ROOF.',
        )
        properties(key + '.roof', roof, { Thickness: t })
        for(const l of lights)if(l.room===r.name)addLight(l,roof,true)
      }
    }
    aggregate('spaces:' + f, storey, spaces)
    for (const w of floor.walls) {
      const key = f + '.' + w.id,
        t = w.thickness
      const dx = w.to[0] - w.from[0],
        dy = w.to[1] - w.from[1],
        len = Math.hypot(dx, dy)
      const pos = place(base, ...w.from, w.baseOffset ?? 0, direction(dx / len, dy / len, 0))
      const mapped = infill(w)
      const flip = /[.](north|west)$/.test(w.sides[0] ?? '') ? -1 : 1
      // IFC openings remain relational voids. Only remove the frame and cavities here.
      const body = mapped ? shape(...mapped.gross.map(p => solid(rectangle(
        p.x/1000, flip*((p.y+p.depth/2)/1000-t/2)-p.depth/2000,
        p.width/1000, p.depth/1000), p.height/1000, p.z/1000))) : shape(solid(wallProfile(w), w.height))
      const wall = product('WALL', key, pos, body, '.NOTDEFINED.')
      properties(key, wall, { Thickness: t, NetArea: w.netArea, Assembly: w.assembly,
        MasonryRole: mapped?.report.spec.role, FrameMembers: mapped?.report.spec.frame.join(','),
        MasonryVolume: mapped?.report.layers.reduce((n,l)=>n+(['thermal','brick'].includes(l.kind)?l.volumeM3:0),0) })
      if (w.assembly) {
        const usage = add(
          'MATERIALLAYERSETUSAGE',
          layers.get(w.assembly) + (mapped && flip<0 ? ',.AXIS2.,.NEGATIVE.,' : ',.AXIS2.,.POSITIVE.,') + real(mapped && flip<0 ? t/2 : -t/2) + ',$',
        )
        root('RELASSOCIATESMATERIAL', key, null, '(' + wall + '),' + usage)
      }
      for (const s of floor.sills ?? []) {
        if (s.wall !== w.id) continue
        const id = f + '.' + s.id
        const at = place(pos, s.offset, 0, s.top - s.thickness)
        // A window sill replaces masonry. A door sill lies in the floor build-up.
        if (s.embedded)
          voidHost(
            wall,
            id + '.bed',
            at,
            shape(solid(rectangle(0, -t / 2 - 0.01, s.width, t + 0.02), s.thickness)),
          )
        const [stone,...folds]=sillSolids(w,s)
        for(const fold of folds){
          const tag=id+'.'+fold.kind
          const trim=product('BUILDINGELEMENTPROXY',tag,place(base),bodyMesh(fold.mesh),'.USERDEFINED.',true,text(fold.kind))
          properties(tag,trim,{Host:id,Kind:fold.kind})
        }
        const element = product(
          'COVERING',
          id,
          stone?place(base):at,
          stone?bodyMesh(stone.mesh):shape(solid(rectangle(0, s.across - s.depth / 2, s.width, s.depth), s.thickness)),
          '.USERDEFINED.',
          true,
          text(s.embedded ? 'WINDOW_SILL' : 'DOOR_SILL'),
        )
        properties(id, element, {
          Kind: 'sill',
          Host: f + '.' + s.host,
          Width: s.width,
          Depth: s.depth,
          Thickness: s.thickness,
          Top: s.top,
        })
        if (s.materialId)
          root(
            'RELASSOCIATESMATERIAL',
            id,
            null,
            '(' + element + '),' + materials.get(s.materialId),
          )
      }
      for (const s of floor.shutters ?? []) {
        const o = w.openings.find((o) => o.id === s.host)
        if (s.wall !== w.id || !o) continue
        const id = f + '.' + s.id
        const at = place(pos, o.offset, 0, o.sill)
        if (s.mount === 'wall')
          voidHost(
            wall,
            id + '.recess',
            place(at, 0, 0, s.height),
            shape(solid(mapped?rectangle(0,s.boxOffset-s.boxDepth/2,s.width,s.boxDepth):rectangle(0, -t / 2 - 0.01, s.width, t + 0.02), s.boxHeight)),
          )
        const travel=placement(o)?.shutters.find(q=>q.id===s.id)
        const core=travel?travel.coreDepthMm/1000:s.boxDepth, hatch=(travel?.lining?.hatch??0)/1000
        const parts = [
          solid(
            rectangle(0, (travel?.coreOffset??s.boxOffset) - core / 2, s.width, core),
            s.boxHeight-hatch,
            s.height+hatch,
          ),
        ]

        const drop = travel?travel.dropMm/1000:(s.height * s.closed) / 100
        const curtainWidth=travel?travel.widthMm/1000:s.width
        if (drop > 1e-6)
          parts.push(
            solid(
              rectangle((s.width-curtainWidth)/2, (travel?.laneOffset??curtainOffset(s, t)) - CURTAIN / 2, curtainWidth, CURTAIN),
              drop,
              s.height - drop,
            ),
          )
        const element = product('SHADINGDEVICE', id, at, shape(...parts), shutterClasses[s.shutterType])
        properties(id, element, {
          Kind: 'shutter',
          Host: f + '.' + s.host,
          Type: s.shutterType,
          Mount: s.mount,
          BoxHeight: s.boxHeight,
          BoxDepth: s.boxDepth,
          Closed: s.closed + ' %',
          Motor: s.motor ? f + '.' + s.motor : undefined,
          CurtainArea: curtainWidth*(travel?travel.travelMm/1000:s.height),
          TravelMm:travel?.travelMm,DropMm:travel?.dropMm,
        })
        if (s.materialId)
          root(
            'RELASSOCIATESMATERIAL',
            id,
            null,
            '(' + element + '),' + materials.get(s.materialId),
          )
      }
      for (const o of w.openings) {
        const id = f + '.' + o.id,
          op = place(pos, o.offset, 0, o.sill)
        const hole = voidHost(
          wall,
          id + '.void',
          op,
          shape(solid(rectangle(0, -t / 2 - 0.01, o.width, t + 0.02), o.height)),
        )
        const type = o.kind.toUpperCase()
        const set=placement(o)
        for(const [i,p] of (set?.pieces??[]).entries()){
          const tag=id+'.'+p.kind+'.'+i
          const x=p.x/1000,y=flip*((p.y+p.depth/2)/1000-t/2)-p.depth/2000
          const trim=product('BUILDINGELEMENTPROXY',tag,place(op),shape(solid(rectangle(x,y,p.width/1000,p.depth/1000),p.height/1000,p.z/1000)),'.USERDEFINED.',true,text(p.kind))
          properties(tag,trim,{Host:id,Kind:p.kind})
        }
        const junction=junctions.get(f+'/'+w.id)?.openings.find(item=>item.id===o.id)
        const fillShape = () => {
          const d = mapped ? renderFrame(w,o).depth : t * 0.85,
            width = o.width,
            h = o.height
          const piece = (x: number, z: number, b: number, height: number, depth = d) =>
            solid(rectangle(x, -depth / 2, b, depth), height, z)
          if (!mapped && ((!floor.construction && !o.family) || !o.frame)) return shape(piece(0, 0, width, h))
          const { frame: r, clearWidth: c, clearHeight: y } = openingDetail(o)
          const parts = [
            piece(0, 0, r, h),
            piece(width - r, 0, r, h),
            piece(r, h - r, width - 2 * r, r),
          ]
          if (o.kind === 'window') {
            parts.push(piece(r, 0, width - 2 * r, r))
            if (o.family === 'single') parts.push(piece(r, r, c, y, d * 0.23))
            else {
              parts.push(piece((width - r) / 2, r, r, y))
              for (const x of [r, (width + r) / 2]) parts.push(piece(x, r, c / 2, y, d * 0.23))
            }
          } else if (o.family === 'double') {
            for (const x of [r, width / 2]) parts.push(piece(x, 0, c / 2, y, Math.min(d, 0.04)))
          } else parts.push(piece(r, 0, c, y, Math.min(d, 0.04)))
          return shape(...parts)
        }
        const fill = product(
          type,
          id,
          place(op,0,flip*(set?.centreMm??0)/1000,0),
          fillShape(),
          real(o.height) + ',' + real(o.width) + ',.' + type + '.,.NOTDEFINED.,$',
        )
        root('RELFILLSELEMENT', id, null, hole + ',' + fill)
        properties(id, fill, {
          Host: key,
          Sill: o.sill,
          Offset: o.offset,
          Frame: o.frame,
          Swing: o.swing,
          Family: o.family,
          ExteriorRevealMm:set?.outerMm,InteriorRevealMm:set?.innerMm,ProfileDepthMm:set?.spec.depthMm,
          Lintel: junction?.lintel?.beam,
          StartProjectionMm: junction?.lintel?.startMm,
          EndProjectionMm: junction?.lintel?.endMm,
          HeadGapMm: junction?.lintel?.gapMm,
          SillElement: junction?.sill?.id,
          RoughArea: o.width * o.height,
          ClearArea: openingDetail(o).netArea,
        })
      }
    }
    for (const m of floor.members ?? []) {
      const key = f + '.' + m.id
      const [type, usage] = memberClass(m)
      const radius = pipeDiameter(m) / 2,
        rise = axisRise(m),
        length = runLength(m)
      // Pipe ends relative to the member origin, on its axis.
      const startZ = m.vertical ? 0 : radius + Math.max(-rise, 0)
      const ends = {
        start: [m.alongX ? 0 : radius, m.alongX || m.vertical ? radius : 0, startZ],
        end: [
          m.alongX ? length : radius,
          m.alongX || m.vertical ? radius : length,
          m.vertical ? length : startZ + rise,
        ],
      }
      let geometry: string
      if (m.kind === 'pipe' && m.vertical) {
        const profile = add('CIRCLEPROFILEDEF', '.AREA.,$,$,' + real(radius))
        geometry = shape(
          add('EXTRUDEDAREASOLID', [profile, axis(radius, radius), up, real(length)].join(',')),
        )
      } else if (m.kind === 'pipe') {
        const profile = add('CIRCLEPROFILEDEF', '.AREA.,$,$,' + real(radius))
        const origin = point(...ends.start)
        const normal = m.alongX ? east : direction(0, 1, 0)
        const rotation = add('AXIS2PLACEMENT3D', [origin, normal, up].join(','))
        // The local X axis points up. A fall shears the run and keeps both ends vertical.
        const span = Math.hypot(length, rise)
        const along = rise ? direction(rise / span, 0, length / span) : up
        geometry = shape(
          add('EXTRUDEDAREASOLID', [profile, rotation, along, real(span)].join(',')),
        )
      } else geometry = shape(solid(rectangle(0, 0, m.width, m.depth), m.height))
      const element = product(type, key, place(base, m.x, m.y, m.elevation), geometry, lintels.has(key)?".LINTEL.":usage)
      properties(key, element, {
        Kind: m.kind,
        Discipline: ['beam', 'column', 'deck'].includes(m.kind)
          ? 'Structure'
          : serviceDiscipline(m),
        System: m.systems?.join(', '),
        BoxType: m.boxType,
        PointType: m.pointType,
        Circuit: m.circuit,
        FedFrom: m.fedFrom,
        Controls: m.controls?.join(', '),
        Diameter: m.diameter,
        Insulation: m.insulation,
        Fall: m.fall,
        Downhill: m.downhill,
        Elevation: m.elevation,
        Height: m.height,
        Width: m.width,
        Depth: m.depth,
      })
      elementRefs.set(key, element)
      if (m.circuit && m.fedFrom) {
        const circuit = m.fedFrom + '/' + m.circuit
        const group = circuits.get(circuit) ?? { refs: [], points: [] }
        group.refs.push(element)
        group.points.push(m)
        circuits.set(circuit, group)
      }
      for (const system of m.systems ?? [])
        services.set(system, [...(services.get(system) ?? []), element])
      if (m.materialId)
        root(
          'RELASSOCIATESMATERIAL',
          key,
          null,
          '(' + element + '),' + materials.get(m.materialId),
        )
      for (const [end, to] of [
        ['start', m.startsAt],
        ['end', m.endsAt],
      ] as const)
        if (to) {
          const [x, y, z] = ends[end] as [number, number, number]
          joints.push({
            from: key,
            to,
            key: key + '.' + end,
            pos: place(base, m.x + x, m.y + y, m.elevation + z),
            system: m.systems![0]!,
          })
        }
    }
    for (const s of floor.slats ?? []) {
      const key = f + '.' + s.id
      const member = product(
        'MEMBER',
        key,
        place(base),
        shape(
          ...slatPieces(s).map((p) =>
            solid(rectangle(p.x, p.y, p.width, p.depth), s.height, s.base),
          ),
        ),
        '.USERDEFINED.',
        true,
        text('SLATS'),
      )
      properties(key, member, {
        Kind: 'slats',
        Count: s.count,
        Slat: s.slat,
        Gap: s.gap,
        Height: s.height,
        Base: s.base,
        Length: s.length,
      })
      if (s.materialId)
        root('RELASSOCIATESMATERIAL', key, null, '(' + member + '),' + materials.get(s.materialId))
    }
    for (const c of floor.ceilings ?? []) {
      const key = f + '.' + c.id
      const panel = product(
        'COVERING',
        key,
        place(base, 0, 0, c.height),
        shape(solid(c.boundary, c.thickness)),
        '.CEILING.',
      )
      properties(key, panel, {
        Kind: 'ceiling',
        Room: f + '.' + c.room,
        Height: c.height,
        Thickness: c.thickness,
        NetArea: c.area,
      })
      root('RELCOVERSSPACES', key, null, spaceRefs.get(c.room) + ',(' + panel + ')')
      if (c.materialId)
        root('RELASSOCIATESMATERIAL', key, null, '(' + panel + '),' + materials.get(c.materialId))
    }
    for (const u of floor.underfloor ?? []) {
      const key = f + '.' + u.id
      const pipe = product(
        'PIPESEGMENT',
        key,
        place(base, 0, 0, u.elevation),
        serpentine(u.path, u.pipeDiameter / 2, u.pipeDiameter / 2),
        '.FLEXIBLESEGMENT.',
      )
      properties(key, pipe, {
        Kind: 'underfloor',
        Discipline: 'HVAC',
        System: 'heating_flow, heating_return',
        Room: f + '.' + u.room,
        Manifold: u.manifold,
        Diameter: u.pipeDiameter,
        Spacing: u.spacing,
        Length: u.length,
        Elevation: u.elevation,
        HeatedArea: u.area,
      })
      for (const system of ['heating_flow', 'heating_return'] as const)
        services.set(system, [...(services.get(system) ?? []), pipe])
      if (u.materialId)
        root('RELASSOCIATESMATERIAL', key, null, '(' + pipe + '),' + materials.get(u.materialId))
    }
    const s = floor.stair
    if (s) {
      const rise = s.rise / s.steps,
        run = s.depth / s.steps
      const steps = Array.from({ length: s.steps }, (_, i) =>
        solid(rectangle(0, i * run, s.width, run), rise, i * rise),
      )
      const flight = product(
        'STAIRFLIGHT',
        f + '.' + s.id,
        place(base, s.x, s.y, -s.rise),
        shape(...steps),
        [s.steps, s.steps, real(rise), real(run), '.STRAIGHT.'].join(','),
      )
      properties(f + '.' + s.id, flight, { Rise: s.rise })
    }
    if (elements.length)
      root('RELCONTAINEDINSPATIALSTRUCTURE', f, null, list(elements) + ',' + storey)
  }
  aggregate('building', building, storeys)
  const ports = new Map<string, string[]>()
  for (const j of joints) {
    const [a, b] = [j.from, j.to].map((owner, i) => {
      const id = j.key + (i ? '.target' : '')
      const port = root(
        'DISTRIBUTIONPORT',
        id,
        id,
        ['$', j.pos, '$', '.NOTDEFINED.', '.NOTDEFINED.', '.' + networks[j.system] + '.'].join(','),
      )
      ports.set(owner, [...(ports.get(owner) ?? []), port])
      return port
    })
    root('RELCONNECTSPORTS', j.key, null, a + ',' + b + ',$')
  }
  for (const [owner, refs] of ports)
    root('RELNESTS', owner, null, elementRefs.get(owner) + ',' + list(refs))
  for (const [system, refs] of services) {
    const key = 'system:' + system
    const group = root('DISTRIBUTIONSYSTEM', key, system, '$,$,.' + networks[system] + '.')
    root('RELASSIGNSTOGROUP', key, null, list(refs) + ',$,' + group)
    root('RELSERVICESBUILDINGS', key, null, group + ',(' + building + ')')
  }
  const members = new Map(
    model.floors.flatMap((f) => (f.members ?? []).map((m) => [f.name + '.' + m.id, m] as const)),
  )
  for (const [circuit, { refs, points }] of circuits) {
    const key = 'circuit:' + circuit
    const system = circuitSystem(members.get(circuit.slice(0, circuit.lastIndexOf('/'))), points)
    const group = root('DISTRIBUTIONCIRCUIT', key, circuit, '$,$,.' + networks[system] + '.')
    root('RELASSIGNSTOGROUP', key, null, list(refs) + ',$,' + group)
    root('RELSERVICESBUILDINGS', key, null, group + ',(' + building + ')')
  }
  await Promise.all(ids)
  return [
    'ISO-10303-21;',
    'HEADER;',
    "FILE_DESCRIPTION(('Arqon coordination export'),'2;1');",
    'FILE_NAME(' +
      text(model.building + '.ifc') +
      ',' +
      text(timestamp) +
      ",('Arqon'),('Arqon'),'Arqon','Arqon Studio','');",
    "FILE_SCHEMA(('IFC4'));",
    'ENDSEC;',
    'DATA;',
    ...rows,
    'ENDSEC;',
    'END-ISO-10303-21;',
    '',
  ].join('\n')
}
