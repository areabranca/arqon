import { displayNames, finishKey, nameEdits } from './element-names'
import { patternEdits, tilePatterns } from './tile-patterns'
import { TilePlanner } from './TilePlanner'
import { billOfQuantities } from '../sdk/bill'
import { NameEditor, Rename } from './ElementName'
import { materialLabel } from '../web/labels.js'
import {DesignAssistant} from './DesignAssistant'
import designHouse from '../examples/design-house.arq?raw'
import type { ImpactReference } from '../sdk/support-impact'
import supportImpactExample from '../examples/support-impact.arq?raw'
import {Engineering, type EngineeringOverlay} from './Engineering'
import {StructuralReview} from './StructuralReview'
import {launchProject} from './launch'
import multiSlopeExample from '../examples/terrain-multislope.arq?raw'
import wallExample from '../examples/terrain-walls.arq?raw'
import excavationExample from '../examples/terrain-excavation.arq?raw'
import wallDetailsExample from '../examples/terrain-wall-details.arq?raw'
import polygonExample from '../examples/terrain-polygon.arq?raw'
import gradingExample from '../examples/terrain-grading.arq?raw'
import terrainTinExample from '../examples/terrain-tin.arq?raw'
import terrainExample from '../examples/terrain.arq?raw'
import perimeterExample from '../examples/perimeter.arq?raw'
import foundationExample from '../examples/foundations.arq?raw'
import crawlExample from '../examples/crawlspace.arq?raw'
import singleExample from '../examples/single-flow.arq?raw'
import airExample from '../examples/ventilation.arq?raw'
import fanExample from '../examples/wc-extraction.arq?raw'
import routingExample from '../examples/route-installation.arq?raw'
import briefingExample from '../examples/briefing-a.arq?raw'
import decisionExample from '../examples/decision-impact.arq?raw'
import insulatedExample from '../examples/insulated-box.arq?raw'
import sillExample from '../examples/sill-drainage.arq?raw'
import placementExample from '../examples/placement.arq?raw'
import frameExample from '../examples/frame-junctions.arq?raw'
import masonryExample from '../examples/masonry.arq?raw'
import rainExample from '../examples/native-rainfall.arq?raw'
import boundariesExample from '../examples/native-site-walls.arq?raw'
import boxStudy from '../examples/native-gullies.arq?raw'
import stormExample from '../examples/native-stormwater.arq?raw'
import skyExample from '../examples/native-skylights.arq?raw'
import catchExample from '../examples/native-catchments.arq?raw'
import drainExample from '../examples/native-drainage.arq?raw'
import waterproofing from '../examples/waterproofing.arq?raw'
import constructionExample from '../examples/construction.arq?raw'
import {ConstructionPanel,modes} from './ConstructionPanel'
import {standardView,type BuildView} from '../web/construction-view'
import lounge from '../examples/lounge.arq?raw'
import {withReturns} from '../sdk/returns'
import returnsExample from '../examples/returns.arq?raw'
import junctions from '../examples/junctions.arq?raw'
import portico from '../examples/portico.arq?raw'
import cedar from '../examples/cedar.arq?raw'
import parametric from '../examples/parametric.arq?raw'
import {Authoring} from './Authoring'
import {Connections} from './Connections'
import connections from '../examples/connections.arq?raw'
import roofs from '../examples/roofs.arq?raw'
import detailing from '../examples/detailing.arq?raw'
import advanced from '../examples/advanced.arq?raw'
import {Profiles} from './Profiles'
import {Issues} from './Issues'
import { Studies } from './Studies'
import { FilePanel, team, readParts } from './ProjectFiles'
import { assembleProject } from '../sdk/modules.js'
import {Storey} from './Storey'
import { ImportIFC } from './ImportIFC'
import type {Imported} from './ifc-reader'
import { alignReference,alignXY,origin,type Alignment,attachReference, readReference, referenceDraft, mapReference, mapCandidates } from '../sdk/reference.js'
import {AuthorIFC} from './AuthorIFC'
import {authoredIds} from '../sdk/selective.js'
import {loadReference,remaining,reviewWalls} from './reference'
import envelope from '../examples/envelope.arq?raw'
import { EnvelopeStudy } from './EnvelopeStudy'
import { Networks } from './Networks'
import { Points } from './Points'
import { Interiors } from './Interiors'
import { Bill } from './Bill'
import { Circuits } from './Circuits'
import { Visibility } from './Visibility'
import { serviceDisciplines } from '../sdk/services.js'
import { circuitUse } from '../sdk/circuits.js'
import clip from 'polygon-clipping'
import physical from '../examples/physical.arq?raw'
import panel from '../examples/panel.arq?raw'
import hosts from '../examples/hosts.arq?raw'
import { SpaceStudy } from './SpaceStudy'
import schependomlaan from '../examples/schependomlaan.arq?raw'
import { Language } from './Language'
import { diagnosticHint } from '../sdk/language.js'
import field from '../examples/field.arq?raw'
import survey from '../examples/survey.arq?raw'
import surveyB from '../examples/survey-b.arq?raw'
import cadastro from '../examples/cadastro.arq?raw'
import ovar from '../examples/pdm-ovar.arq?raw'
import gaia from '../examples/pdm-gaia.arq?raw'
import porto from '../examples/pdm-porto.arq?raw'
import licensing from '../examples/licensing.arq?raw'
import feira from '../examples/feira.arq?raw'
import feiraB from '../examples/feira-revised.arq?raw'
import smaller from '../examples/parcel-revised.arq?raw'
import parcel from '../examples/parcel.arq?raw'
import { Site } from './Site'
import { planning } from '../sdk/planning.js'
import accessibility from '../examples/accessibility.arq?raw'
import portugal from '../examples/portugal.arq?raw'
import coordination from '../examples/coordination.arq?raw'
import networks from '../examples/networks.arq?raw'
import points from '../examples/points.arq?raw'
import wallZones from '../examples/wall-zones.arq?raw'
import systems from '../examples/systems.arq?raw'
import interiors from '../examples/interiors.arq?raw'
import circuitsExample from '../examples/circuits.arq?raw'
import shutters from '../examples/shutters.arq?raw'
import sills from '../examples/sills.arq?raw'
import slats from '../examples/slats.arq?raw'
import { findClashes, isService } from '../sdk/coordination.js'
import type { Layers } from '../web/view.js'
const allLayers: Layers = { architecture: true, structure: true, services: true, tubes: true }
import { exportIFC } from '../sdk/ifc.js'
import { renderBrief } from '../sdk/render.js'
import { revision } from '../sdk/review.js'
import { Review } from './Review'
import { RoomTools } from './RoomTools'
import { roomTarget, type TextEdit } from '../sdk/room-edit.js'
import { StrictMode, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Sparkles,
  ArrowUpRight,
  Boxes,
  Box,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleAlert,
  CodeXml,
  Download,
  FileCode2,
  FolderOpen,
  Layers3,
  Library,
  Plus,
  Redo2,
  RotateCcw,
  Undo2,
  X,
  PanelRight,
  DoorOpen,
  PanelsTopLeft,
  BrickWall,
  House,
  SquareDashed,
  Eye,
  EyeOff,
  ListTree,
  LocateFixed,
  MousePointer2,
} from 'lucide-react'
import { createCompiler } from '../sdk/runtime.js'
import type { Result } from '../sdk/model.js'
import { mount, type ViewerHandle } from '../web/view.js'
import wasm from '../arqon.wasm?url'
import studios from '../examples/components.arq?raw'
import quinta from '../examples/materials.arq?raw'
import courtyard from '../examples/courtyard.arq?raw'
import house from '../examples/house.arq?raw'
import quintaPlain from '../examples/quinta.arq?raw'
import { createEditor, explicitCursor } from './editor'
import { indexProject, atOffset, placement, type Entry, type Span } from './navigation'
import {version} from '../package.json'
import {Workspace,useLayout} from './Workspace'
import { Cad } from './Cad'
import { Viewport } from './Viewport'
import { applyLocale, diagnosticHintText, setLocale, t, locale } from '../web/locale'
import './style.css'
import './cad.css'

applyLocale()

const compile = withReturns(await createCompiler(new Uint8Array(await (await fetch(wasm)).arrayBuffer())))
const examples: Record<string, string> = {
  'Studios.arq': studios,
  'Advanced.arq':advanced,
  'Detailing.arq': detailing,
  'Connections.arq': connections,
  'Cedar.arq': cedar,
  'Portico.arq': portico,
  'DesignHouse.arq': designHouse,
  'SupportImpact.arq': supportImpactExample,
  'InsulatedBox.arq':insulatedExample,
  'SillDrainage.arq':sillExample,
  'Placement.arq':placementExample,
  'FrameJunctions.arq':frameExample,
  'Masonry.arq':masonryExample,
  'Rainfall.arq':rainExample,
  'SiteWalls.arq':boundariesExample,
  'Briefing.arq':briefingExample,
  'DecisionImpact.arq':decisionExample,
  'Gullies.arq':boxStudy,
  'SingleFlow.arq':singleExample,
  'Terrain.arq':terrainExample,
  'Terrain-TIN.arq':terrainTinExample,
  'Terrain-Grading.arq':gradingExample,
  'Terrain-Polygon.arq':polygonExample,
  'Terrain-MultiSlope.arq':multiSlopeExample,
  'Terrain-Walls.arq':wallExample,
  'Terrain-Excavation.arq':excavationExample,
  'Terrain-WallDetails.arq':wallDetailsExample,
  'Perimeter.arq':perimeterExample,
  'Foundations.arq':foundationExample,
  'Crawlspace.arq':crawlExample,
  'Ventilation.arq':airExample,
  'WC.arq':fanExample,
  'Downpipes.arq':routingExample,
  'Stormwater.arq':stormExample,
  'Skylights.arq':skyExample,
  'Catchments.arq':catchExample,
  'Drainage.arq':drainExample,
  'Waterproofing.arq': waterproofing,
  'Construction.arq': constructionExample,
  'Returns.arq': returnsExample,
  'Junctions.arq': junctions,
  'Lounge.arq': lounge,
  'Parametric.arq':parametric,
  'Roofs.arq':roofs,
  'Team.arq': assembleProject(team).source,
  'Envelope.arq': envelope,
  'Physical.arq': physical,
  'Panel.arq': panel,
  'Hosts.arq': hosts,
  'Schependomlaan.arq': schependomlaan,
  'Cadastro.arq': cadastro,
  'Field.arq': field,
  'Survey.arq': survey,
  'Survey-B.arq': surveyB,
  'Licenciamento.arq': licensing,
  'PDM-Ovar.arq': ovar,
  'PDM-Gaia.arq': gaia,
  'PDM-Porto.arq': porto,
  'Feira.arq': feira,
  'Feira-B.arq': feiraB,
  'Parcel.arq': parcel,
  'Parcel-B.arq': smaller,
  'Portugal.arq': portugal,
  'Accessibility.arq': accessibility,
  'Coordination.arq': coordination,
  'Networks.arq': networks,
  'Points.arq': points,
  'WallZones.arq': wallZones,
  'Systems.arq': systems,
  'Interiors.arq': interiors,
  'Circuits.arq': circuitsExample,
  'Shutters.arq': shutters,
  'Sills.arq': sills,
  'Slats.arq': slats,
  'Quinta.arq': quinta,
  'Quinta-Plain.arq': quintaPlain,
  'House.arq': house,
  'Courtyard.arq': courtyard,
}
const storage = 'arqon.studio.v1'
type DocumentState = { name: string; source: string; good: string }
const initial: DocumentState = { name: 'Studios.arq', source: studios, good: studios }
function restore(): DocumentState {
  try {
    const item = JSON.parse(localStorage.getItem(storage) ?? 'null')
    if (
      typeof item?.source === 'string' &&
      typeof item.name === 'string' &&
      typeof item.good === 'string' &&
      compile(item.good).success
    )
      return item
  } catch {}
  return initial
}
const launchURL = new URL(location.href)
let launchIssue=''
const received=await launchProject(launchURL,examples,compile).catch(error=>{
  launchIssue=t('Project link rejected. Restored local draft.', 'Projeto recusado. Rascunho local reposto.')+' '+String(error)
  return null
})
if(launchURL.hash.startsWith('#arq=')){
  try{ history.replaceState(null,'',location.pathname+location.search) }catch{}
}
const start = received??restore()
function result(source: string): Result {
  try {
    return compile(source)
  } catch (error) {
    return { success: false, diagnostics: [{ code: 'Size', line: 1, message: String(error) }] }
  }
}
const icons: Record<string, typeof Box> = {
  door: DoorOpen,
  window: PanelsTopLeft,
  wall: BrickWall,
  roof: House,
  room: SquareDashed,
}
const elementKinds: Record<string, string> = {
  door: t('Door', 'Porta'),
  window: t('Window', 'Janela'),
  wall: t('Wall', 'Parede'),
  slab: t('Slab', 'Laje'),
  ceiling: t('Ceiling', 'Teto'),
  finish: t('Floor finish', 'Pavimento'),
  tiling: t('Wall finish', 'Revestimento'),
  room: t('Room', 'Compartimento'),
  roof: t('Roof', 'Cobertura'),
}
const elementKind = (kind: string) => elementKinds[kind] ?? kind
const covering = (e: Entry) => e.kind === 'slab' || e.kind === 'ceiling'
function Explorer({
  entries,
  labels,
  rename,
  disabled,
  choose,
  selected,
  hidden,
  hide,
}: {
  entries: Entry[]
  labels: Map<string,string>
  rename: (key:string, name:string)=>void
  disabled: boolean
  choose: (e: Entry) => void
  selected: string
  hidden: string[]
  hide: (keys: string[], off: boolean) => void
}) {
  const [editing, edit] = useState('')
  const byKey = new Map(entries.map(e=>[e.key,e]))
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [filter, setFilter] = useState('')
  useEffect(() => {
    const row = document.querySelector<HTMLElement>('.tree .active')
    row?.scrollIntoView({ block: 'nearest' })
  }, [selected])
  const groups = new Map<string, Entry[]>()
  const category = (e: Entry) =>
    e.kind==='finish' ? t('Floor finishes','Pavimentos') :
    e.key.includes(".@terrain/")? t("Terrain","Terreno e redes"):
    e.key.includes(".@foundation/")? t("Foundations","Fundações"):
    e.key.includes(".@crawlspace/")? t("Crawl spaces","Desvãos sanitários"):
    e.key.includes(".@ventilation/")? t("Ventilation","Ventilação e VMC"):
    e.kind==="shaft"? t("Shafts","Courettes"):
    e.kind==="siteWall"?t("Site walls and fences","Muros e vedações"):
    ["skylight","catchment","roofSheet"].includes(e.kind)?t("Roof elements","Coberturas e claraboias"):
    /\.@(drainage|stormwater)\//.test(e.key)?t("Stormwater","Águas pluviais"):
    ['beam', 'column', 'deck'].includes(e.kind)
      ? t('Structure', 'Estrutura')
      : e.kind === 'slab' ? t('Slabs', 'Lajes')
      : e.kind === 'ceiling' ? t('Suspended ceilings', 'Tetos falsos')
      : e.kind === 'tiling' ? t('Wall finishes', 'Revestimentos')
      : ['duct', 'pipe', 'box', 'point', 'underfloor'].includes(e.kind)
        ? t('Services', 'Instalações')
        : e.kind === 'wall' || e.kind === 'slats'
          ? t('Walls', 'Paredes')
          : e.kind === 'window' || e.kind === 'door' || e.kind === 'shutter' || e.kind === 'sill'
            ? t('Openings', 'Vãos')
            : ['room', 'pool', 'terrace'].includes(e.kind)
              ? t('Spaces', 'Espaços')
              : t('Other', 'Outros')
  const floorFinishes = entries.filter(e=>e.kind==='room'||e.kind==='terrace').map(e=>({
    ...e,key:finishKey(e.key),kind:'finish',name:e.name+(e.facts.Finish && e.facts.Finish!=='—'?' · '+materialLabel(e.facts.Finish):'')
  }))
  for (const e of [...entries,...floorFinishes]) {
    if (
      !labels.get(e.key)?.toLowerCase().includes(filter.toLowerCase()) &&
      !e.key.toLowerCase().includes(filter.toLowerCase()) &&
      !e.name.toLowerCase().includes(filter.toLowerCase()) &&
      !elementKind(e.kind).toLowerCase().includes(filter.toLowerCase()) &&
      !category(e).toLowerCase().includes(filter.toLowerCase()) && !e.kind.toLowerCase().includes(filter.toLowerCase())
    )
      continue
    const key = e.floor + ' / ' + category(e)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(e)
  }
  const floors = new Set(entries.map((e) => e.floor))
  return (
    <>
      <input
        className="filter"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder={t('Find an element…', 'Procurar um elemento…')}
        aria-label={t('Find an element', 'Procurar um elemento')}
      />
      <div className="tree">
        {Array.from(groups, ([key, rows]) => {
          const name = key.split(' / ')[1]!
          const open =
            !!filter ||
            (expanded[key] ?? (name !== t('Walls', 'Paredes') || rows.some((r) => r.key === selected)))
          const cover = rows.filter(covering)
          const coverOff = cover.length > 0 && cover.every((e) => hidden.includes(e.key))
          const title = floors.size > 1 ? key : name
          return (
            <div key={key}>
              <div className="groupline">
                <button
                  className="group"
                  aria-expanded={open}
                  onClick={() => {
                    setExpanded({ ...expanded, [key]: !open })
                  }}
                >
                  {open ? <ChevronDown /> : <ChevronRight />}
                  {title}
                  <span>{rows.length}</span>
                </button>
                {cover.length > 0 && (
                  <button
                    className="hide"
                    aria-pressed={coverOff}
                    aria-label={
                      coverOff
                        ? t('Show ', 'Mostrar ') + title
                        : t('Hide ', 'Ocultar ') + title
                    }
                    title={coverOff ? t('Show', 'Mostrar') : t('Hide', 'Ocultar')}
                    onClick={() => hide(cover.map((e) => e.key), !coverOff)}
                  >
                    {coverOff ? <EyeOff /> : <Eye />}
                  </button>
                )}
              </div>
              {open &&
                rows.map((e) => {
                  const Icon = e.kind==='finish'?Layers3:icons[e.kind] ?? Box
                  const linked = e.kind==='finish'?byKey.get(e.key.slice('finish:'.length))!:e
                  if(!disabled && editing===e.key) return <NameEditor key={e.key} id={e.key}
                    value={labels.get(e.key)??''} close={()=>edit('')} save={name=>rename(e.key,name)}/>
                  const off = hidden.includes(e.key)
                  return (
                    <div
                      key={e.key}
                      className={'row ' + (selected === e.key ? 'active' : '') + (off ? ' off' : '')}
                      data-key={e.key}
                    >
                      <button
                        className="pick"
                        onClick={() => choose(linked)}
                        title={[labels.get(e.key),e.key].filter(Boolean).join(' · ')}
                      >
                        <Icon />
                        <span>{labels.get(e.key)??e.name}</span>
                        <small>{e.facts.Area ?? e.facts['Net area'] ?? elementKind(e.kind)}</small>
                      </button>
                      {!disabled && ['door','window','finish','tiling','slab','ceiling','wall','roof'].includes(e.kind) &&
                        <Rename id={e.key} edit={()=>edit(e.key)}/>}
                      {covering(e) && (
                        <button
                          className="hide"
                          aria-pressed={off}
                          aria-label={
                            (off ? t('Show ', 'Mostrar ') : t('Hide ', 'Ocultar ')) + e.key
                          }
                          title={off ? t('Show', 'Mostrar') : t('Hide', 'Ocultar')}
                          onClick={() => hide([e.key], !off)}
                        >
                          {off ? <EyeOff /> : <Eye />}
                        </button>
                      )}
                    </div>
                  )
                })}
            </div>
          )
        })}
        {!groups.size && <p>{t('No elements found.', 'Nenhum elemento encontrado.')}</p>}
      </div>
    </>
  )
}
function Studio() {
  const host = useRef<HTMLDivElement>(null),
    editorHost = useRef<HTMLDivElement>(null),
    file = useRef<HTMLInputElement>(null)
  const editor = useRef<ReturnType<typeof createEditor> | null>(null),
    viewer = useRef<ViewerHandle | null>(null)
  const doc = useRef(start),
    drafts = useRef(new Map<string, DocumentState>([[start.name, start]]))
  const [docName, setName] = useState(start.name),
    [saved, setSaved] = useState(true)
  const [data, setData] = useState(() => {
    const r = compile(start.good)
    if (!r.success) throw Error('Missing valid snapshot')
    return { model: r.model, ...indexProject(start.good, r.model) }
  })
  const live = useRef(data)
  const [key, setKey] = useState(''),
    activeKey = useRef('')
  const [issue, setIssue] = useState(''),
    invalid = useRef(false)
  const {layout,change}=useLayout()
  const [line, setLine] = useState(1),
    [tab, setTab] = useState(
      start.good===designHouse?'AI':/^[ \t]*\/\/[ \t]*@licensing\b/m.test(start.good) ? 'PT' : /^[ \t]*\/\/[ \t]*@parcel\b/m.test(start.good)
        ? 'Site'
        : ['Coordination.arq','Briefing.arq','SupportImpact.arq'].includes(start.name)
          ? 'AI'
          : ['Portugal.arq', 'Accessibility.arq'].includes(start.name)
            ? 'PT'
            : 'Explorer',
    ),
    [pane, selectPane] = useState('View')
  function setPane(next:string){
    selectPane(next)
    if(next==='Inspect') change(n=>n&1)
    if(next==='Code') change(n=>n&2)
  }
  const [undo, setUndo] = useState(false),
    [redo, setRedo] = useState(false)
  const [message, setMessage] = useState(launchIssue || (received?t('Project link · Save .arq before leaving','Projeto por ligação · Guarde .arq antes de sair'):''))
  const [buildView,setBuildView]=useState(standardView)
  const currentView=useRef(standardView)
  function changeBuild(view:BuildView){currentView.current=view;setBuildView(view);viewer.current?.construction?.(view)}
  function openMode(mode:BuildView['mode'],section?:'survey'|'grading'|'excavation'){
    changeBuild({...standardView,mode,...(section==='grading'?{surface:'proposed' as const}:section==='excavation'?{surface:'excavation' as const}:{})})
    setTab('Construction')
    setPane('Inspect')
    if(section)requestAnimationFrame(()=>{
      const panel=document.querySelector<HTMLDetailsElement>('[data-'+section+']')
      if(!panel)return
      panel.open=true
      panel.querySelector('summary')?.focus({preventScroll:true})
      panel.scrollIntoView({block:'start'})
    })
  }
  const [layers, setLayers] = useState(allLayers)
  function updateLayers(value: Layers) {
    setLayers(value)
    viewer.current?.layers(value)
  }
  function focusIssue(keys:string[],guids:string[]){
    updateLayers(allLayers)
    return viewer.current?.focusIssue(keys,guids)??null
  }
  const [proposal, setProposal] = useState<typeof data.model | null>(null)
  const previewing = !!proposal
  const activeModel = proposal ?? data.model
  const routing=activeModel.routingMm
  const hasExcavation=routing?.terrain && (routing.terrain.pads?.some(p=>p.walls.some(w=>w.footing||w.drain)) ||
    routing.foundations?.some(f=>f.perimeter?.length||f.members.some(h=>h.kind==='strip'||h.kind==='pad')))
  const [contextVisible, setContextVisible] = useState(true)
  const [storey,setStorey]=useState<string|null>(null)
  const [focusWalls,focusOn]=useState<Set<string>|null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [parts,setParts]=useState(team)
  const [baseline,setBaseline]=useState<typeof team|null>(team)
  const [filesOpen,showFiles]=useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [sources, setSources] = useState(new Map<string, Imported>())
  const source = doc.current.good
  const labels = useMemo(()=>displayNames(source),[source])
  const patterns = useMemo(() => tilePatterns(source), [source])
  const [tileTarget, setTileTarget] = useState<string | null>(null)
  const [purchase, setPurchase] = useState({ margin: '5', reuse: false, preferMaterial: false })
  const hasTiles = data.model.materials.some((m) => m.tileSize || m.unit!=='m')
  const orderOptions = useMemo(() => {
    const n = Number(purchase.margin.replace(',', '.'))
    const valid = !!purchase.margin.trim() && Number.isFinite(n) && n >= 0 && n <= 100
    return { patterns, valid, reuseCompatibleCuts:purchase.reuse, useMaterialWaste:purchase.preferMaterial, marginPercent:valid?n:5 }
  }, [patterns, purchase])
  const layoutRows = useMemo(() => tileTarget === null ? [] :
    billOfQuantities(data.model, orderOptions), [data.model, tileTarget, orderOptions])
  const [engineering,openEngineering]=useState(false)
  const [overlayIFC,showEngineering]=useState<EngineeringOverlay|null>(null)
  const engineeringView=overlayIFC?.source===source&&!previewing&&!issue?overlayIFC:null
  function coordinate(){
    setTab('AI')
    openEngineering(true)
  }
  const link = useMemo(() => {
    try {
      return readReference(source)
    } catch {
      return null
    }
  }, [source])
  const local = link ? sources.get(link.digest) : undefined
  const mapped = useMemo(() => {
    if (!local || !link) return null
    try {
      const aligned = alignReference(local, link.alignment)
      const indexes = mapReference(activeModel, aligned.levels, link.mapping)
      const groups = local.groups.map((g) => {
        const a = link.alignment ?? origin
        if (!a.x && !a.y && !a.rotation) return { ...g, level: indexes[g.level]! }
        const xyz = g.xyz.slice()
        for (let i = 0; i < xyz.length; i += 3) {
          const [x, y] = alignXY(xyz[i]!, -xyz[i + 2]!, a)
          xyz[i] = x
          xyz[i + 2] = -y
        }
        return { ...g, xyz, level: indexes[g.level]! }
      })
      return {
        groups,names:activeModel.floors.map(f=>f.name),
        catalog: mapCandidates(activeModel, aligned.levels, link.mapping, aligned.catalog),
      }
    } catch {
      return null
    }
  }, [activeModel, local, link])
  useEffect(()=>{focusOn(null);setStorey(null)},[source])
  const bundled =
    !link &&
    data.model.building === 'Schependomlaan' &&
    data.model.floors.length === 4 &&
    data.model.floors.every(
      (f, i) => f.name === 'L' + i && f.elevation === 3 * i && !!f.construction,
    ) &&
    source.includes('DataSetSchependomlaan')
  const hadOverlay=useRef(false)
  const isStudy = (bundled || !!mapped) && !previewing && !engineeringView
  useEffect(() => {
    let cancelled = false
    if(engineeringView){
      const v=viewer.current
      v?.reference(engineeringView.groups)
      const focus=engineeringView.focus
      if(focus)v?.focusIssue([focus.target],[focus.globalId])
    } else if (isStudy && contextVisible)
      (mapped ? Promise.resolve(mapped.groups) : loadReference())
        .then((groups) => {
          if (!cancelled) viewer.current?.reference(focusWalls&&mapped?reviewWalls(groups,focusWalls):remaining(groups, authoredIds(activeModel)))
        })
        .catch(() => {
          if (!cancelled) setMessage(t('IFC reference unavailable', 'Referência IFC indisponível'))
        })
    else if (isStudy || hadOverlay.current) viewer.current?.reference([])
    hadOverlay.current=!!engineeringView
    return () => {
      cancelled = true
    }
  }, [isStudy, contextVisible, activeModel, mapped,focusWalls,engineeringView])
  function applyReference(
    ref: Imported,
    mapping: string[],
    fresh: boolean,
    alignment: Alignment,
    resolved: string,
  ) {
    const aligned = alignReference(ref, alignment)
    const base = fresh ? referenceDraft(aligned.levels) : resolved
    const next = attachReference(base, {
      digest: ref.digest,
      alignment,
      mapping: fresh ? ref.levels.map((_, i) => 'L' + i) : mapping,
    })
    const r = result(next)
    if (!r.success) throw Error(r.diagnostics[0]?.message)
    mapReference(r.model, aligned.levels, readReference(next)!.mapping)
    if (fresh) {
      const stem = importFile!.name.replace(/\.ifc$/i, '') || 'IFC'
      let name = stem + '.arq'
      for (let n = 2; drafts.current.has(name) || Object.hasOwn(examples, name); n++)
        name = stem + '-' + n + '.arq'
      load({ name, source: next, good: next })
    } else if (next !== source) commit(source, [{ start: 0, end: source.length, text: next }])
    setSources((old) => {
      const copy = new Map(old)
      copy.delete(ref.digest)
      copy.set(ref.digest, ref)
      if (copy.size > 2) copy.delete(copy.keys().next().value!)
      return copy
    })
    setContextVisible(true)
    setMessage('')
  }
  const coordinated = !!mapped || activeModel.floors.some((f) => f.members?.length || f.underfloor?.length)
  const clashes = useMemo(() => findClashes(activeModel), [activeModel])
  const disciplines = useMemo(
    () => [
      ...new Set(
        activeModel.floors.flatMap((f) =>
          [
            ...(f.members ?? []).filter(isService).flatMap(serviceDisciplines),
            ...(f.underfloor?.length ? (['HVAC'] as const) : []),
          ],
        ),
      ),
    ],
    [activeModel],
  )
  useEffect(() => {
    if (!coordinated) updateLayers(allLayers)
  }, [coordinated])

  function showPreview(model: typeof data.model | null) {
    const v = viewer.current
    if (!v) return
    setProposal(model)
    if (!model && invalid.current) v.show(result(doc.current.good))
    v.show(model ? { success: true, model, diagnostics: [] } : result(doc.current.source))
    if (model) host.current!.querySelector<HTMLButtonElement>('#takeoff')!.disabled = true
  }
  const [pickedSurface,setSurface]=useState<{key:string|null;xy:[number,number]}|null>(null)
  const [placing, setPlacing] = useState('')
  const selected = data.entries.find((e) => e.key === key)
  const target = useMemo(
    () =>
      !issue && selected?.kind === 'room'
        ? roomTarget(doc.current.good, data.model, key)
        : undefined,
    [key, data, issue, selected],
  )
  function commit(source: string, edits: TextEdit[]) {
    const a = editor.current!
    if (invalid.current || a.model.getValue() !== source)
      throw Error('The source has changed. Select the room again.')
    const updates = edits.map((e) => {
      const from = a.model.getPositionAt(e.start),
        to = a.model.getPositionAt(e.end)
      return {
        text: e.text,
        range: {
          startLineNumber: from.lineNumber,
          startColumn: from.column,
          endLineNumber: to.lineNumber,
          endColumn: to.column,
        },
      }
    })
    a.ed.pushUndoStop()
    if (!a.ed.executeEdits('room', updates)) throw Error('The editor could not apply this change.')
    a.ed.pushUndoStop()
  }
  function select(e: Entry | undefined, mode: 'model' | 'source' | 'tree' | 'restore') {
    if (invalid.current) return
    const id = e?.key ?? ''
    if(e&&(mode==='tree'||mode==='source')){
      const family=id.split('.@')[1]?.split('/')[0]??''
      const views:Record<string,BuildView['mode']>={terrain:'terrain',foundation:'foundation',crawlspace:'crawlspace',ventilation:'ventilation',serviceShaft:'ventilation',siteWall:'siteWalls',skylight:'catchments',catchment:'catchments',stormwater:'stormwater',roofSheet:'drainage',drainage:'drainage'}
      const active=currentView.current.mode
      const next=family==='foundation'&&/\/(membrane|perimeterDrain)\//.test(id)?'perimeter':family==='serviceShaft'&&active==='stormwater'?active:views[family]??(Object.values(views).includes(active)?'architecture':active)
      if(active!==next)changeBuild({...standardView,mode:next})
    }
    activeKey.current = id
    setKey(id)
    if (mode !== 'model')
      viewer.current?.highlight((e?.highlightKey ?? id) || null, mode === 'tree' || mode === 'source')
    if (mode !== 'source') editor.current?.reveal(e?.source, mode !== 'restore')
    else editor.current?.reveal()
    if (mode === 'model' && e?.source) {
      const a = editor.current!
      changing.current = true
      a.ed.setPosition(a.model.getPositionAt(e.source.start))
      changing.current = false
    }
    if (mode === 'model') setTab((t) => (t === 'AI' || t === 'PT' || t === 'Site' || t === 'Studies' || t === 'Construction' ? t : 'Explorer'))
  }
  function navigate(span?: Span) {
    if (!span || invalid.current) return
    setPane('Code')
    const a = editor.current!
    a.ed.setPosition(a.model.getPositionAt(span.start))
    a.reveal(span)
    a.ed.focus()
  }
  function persist() {
    drafts.current.set(doc.current.name, doc.current)
    if(received)return
    try {
      localStorage.setItem(storage, JSON.stringify(doc.current))
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }
  function refresh(text: string, reset = false) {
    const r = result(text),
      a = editor.current!
    invalid.current = !r.success
    doc.current = { ...doc.current, source: text, good: r.success ? text : doc.current.good }
    persist()
    viewer.current?.show(r, text)
    setUndo(a.model.canUndo())
    setRedo(a.model.canRedo())
    if (!r.success) {
      const d = r.diagnostics[0]!
      setIssue(d.code + ' · ' + t('Line', 'Linha') + ' ' + d.line + ' · ' + d.message)
      a.mark(d.line, d.message + ' · ' + diagnosticHintText(diagnosticHint(d.code)))
      a.reveal()
      return
    }
    a.mark(1, '')
    setIssue('')
    const next = { model: r.model, ...indexProject(text, r.model) }
    setPlacing((old) => (next.model.floors.some((f) => f.name === old) ? old : ''))
    live.current = next
    setData(next)
    const target = reset ? undefined : next.entries.find((e) => e.key === activeKey.current)
    select(
      target ??
        next.entries.find(
          (e) =>
            e.kind === 'room' && r.model.floors.find((f) => f.name === e.floor)!.elevation >= 0,
        ) ??
        next.entries[0],
      'restore',
    )
    if (reset) host.current?.querySelector<HTMLButtonElement>('#fit')?.click()
  }
  const changing = useRef(false)
  useEffect(() => {
    const a = createEditor(editorHost.current!, doc.current.source)
    editor.current = a
    const v = mount(compile, doc.current.good, {
      root: host.current!,
      preserveView: true,
      clipRooms: clip.intersection,
      tilePatterns,
      onSurface:(key,xy)=>setSurface({key,xy}),
      onReferencePick:(id)=>{if(!invalid.current)setPicked(id)},
      onPick: (id) =>
        select(
          live.current.entries.find((e) => e.key === id),
          'model',
        ),
    })
    viewer.current = v
    refresh(doc.current.source, true)
    const edit = a.ed.onDidChangeModelContent(() => {
      if (!changing.current) refresh(a.model.getValue())
    })
    const cursor = a.ed.onDidChangeCursorPosition((e) => {
      setLine(e.position.lineNumber)
      if (changing.current || invalid.current || e.reason !== explicitCursor) return
      const target = atOffset(
        live.current.entries,
        a.model.getOffsetAt(e.position),
        activeKey.current,
      )
      if (target) select(target, 'source')
    })
    const keys = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        if (!invalid.current) document.querySelector<HTMLButtonElement>('.primary')?.click()
      }
    }
    window.addEventListener('keydown', keys, true)
    return () => {
      window.removeEventListener('keydown', keys, true)
      edit.dispose()
      cursor.dispose()
      v.dispose()
      a.dispose()
      viewer.current = null
      editor.current = null
    }
  }, [])
  const [overlay, setOverlay] = useState(true)
  const site = useMemo(() => {
    if (tab !== 'Site' || issue || previewing) return null
    try {
      return planning(doc.current.good, data.model)
    } catch {
      return null
    }
  }, [tab, data, issue, previewing])
  useEffect(() => {
    viewer.current?.parcel(overlay ? site : null)
  }, [site, overlay])
  function load(next: DocumentState) {
    showEngineering(null)
    openEngineering(false)
    showStructures(false)
    openDesign(false)
    setSupportProposal('')
    const a = editor.current!
    changing.current = true
    doc.current = next
    a.model.setValue(next.source)
    a.ed.setPosition({ lineNumber: 1, column: 1 })
    changing.current = false
    setOverlay(true)
    setName(next.name)
    changeBuild(standardView)
    updateLayers(allLayers)
    setTab(
      next.good===designHouse?'AI':/^[ \t]*\/\/[ \t]*@licensing\b/m.test(next.good) ? 'PT' : /^[ \t]*\/\/[ \t]*@parcel\b/m.test(next.good)
        ? 'Site'
        : ['Coordination.arq','Briefing.arq','SupportImpact.arq'].includes(next.name)
          ? 'AI'
          : ['Portugal.arq', 'Accessibility.arq'].includes(next.name)
            ? 'PT'
            : 'Explorer',
    )
    setKey('')
    setPlacing('')
    setSurface(null)
    setMessage('')
    const root = host.current!
    const level = root.querySelector<HTMLSelectElement>('#level')!
    level.value = '*'
    root.querySelector<HTMLInputElement>('#roof')!.checked = next.name==='Roofs.arq'
    if (next.good !== next.source) refresh(next.good, true)
    refresh(next.source, true)
    a.ed.setScrollTop(0)
  }
  async function open(event: ChangeEvent<HTMLInputElement>) {
    const list=Array.from(event.target.files??[])
    const f=list[0]
    event.target.value = ''
    if (!f) return
    if(list.length>1){
      try{
        const files=await readParts(list)
        const entry=Object.keys(files).find(k=>/^\s*building\s/m.test(files[k]!))??f.name
        setBaseline({entry,files})
        setParts({entry,files})
        showFiles(true)
      }catch(e){setMessage(String(e))}
      return
    }
    if(/\.ifc$/i.test(f.name)){setImportFile(f);return}
    if (f.size > 262144) {
      setMessage(t('Choose a file up to 256 KiB.', 'Escolha um ficheiro até 256 KiB.'))
      return
    }
    try {
      const source = await f.text()
      if(/^\s*import\b/m.test(source)){setBaseline(null);setParts({entry:f.name,files:{[f.name]:source}});showFiles(true);return}
      const r = result(source)
      if (!r.success) {
        setMessage(t('Could not open ', 'Não foi possível abrir ') + f.name + ' · ' + r.diagnostics[0]?.message)
        return
      }
      let name = f.name
      for (let i = 2; drafts.current.has(name) || Object.hasOwn(examples, name); i++)
        name = f.name.replace(/\.arq$/i, '') + '-' + i + '.arq'
      load({ name, source, good: source })
    } catch {
      setMessage(t('Could not read the file.', 'Não foi possível ler o ficheiro.'))
    }
  }
  const [supportProposal,setSupportProposal]=useState('')
  const [design,openDesign]=useState<boolean|ImpactReference>(false)
  const [structures,showStructures]=useState<boolean|ImpactReference>(false)
  const [cad,setCad]=useState(false)
  const [exporting, setExporting] = useState(false)
  async function exchange() {
    if (invalid.current || previewing || exporting) return
    const current = live.current
    setExporting(true)
    try {
      const step = await exportIFC(current.model)
      if (current !== live.current || invalid.current)
        throw Error('Project changed during export. Try again.')
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([step], { type: 'application/x-step' }))
      link.download = docName.replace(/\.arq$/i, '') + '.ifc'
      link.click()
      if(isStudy)setMessage(t('Authored elements exported. Reference excluded.','Elementos editáveis exportados. Referência excluída.'))
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      setMessage(t('IFC4 exported · ', 'IFC4 exportado · ') + current.model.floors.length + t(' storey(s)', ' piso(s)'))
    } catch (e) {
      setMessage(t('IFC export failed · ', 'A exportação IFC falhou · ') + (e as Error).message)
    } finally {
      setExporting(false)
    }
  }
  async function brief() {
    if (invalid.current || previewing) return
    const current = live.current
    const shot = viewer.current?.snapshot()
    const payload = {
      ...(await revision(doc.current.good).then((rev) => ({ revision: rev }))),
      ...renderBrief(doc.current.good, current.model),
      view: shot
        ? { eye: shot.eye, direction: shot.direction, up: shot.up, height: shot.height }
        : null,
    }
    const stem = docName.replace(/\.arq$/i, '')
    const json = document.createElement('a')
    json.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }))
    json.download = stem + '-render.json'
    json.click()
    setTimeout(() => URL.revokeObjectURL(json.href), 1000)
    if (shot) {
      const png = document.createElement('a')
      png.href = shot.png
      png.download = stem + '-view.png'
      png.click()
    }
    setMessage(t('Rendering brief exported', 'Briefing de renderização exportado'))
  }
  function download() {
    if (invalid.current) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([doc.current.source], { type: 'text/plain' }))
    a.download = docName
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  function history(action: 'undo' | 'redo') {
    const a = editor.current!
    a.ed.trigger('toolbar', action, null)
    setUndo(a.model.canUndo())
    setRedo(a.model.canRedo())
  }
  function add(name: string) {
    const a = editor.current!
    const floor = placing || selected?.floor || data.model.floors[0]!.name
    const plan = placement(a.model.getValue(), data.model, name, floor)
    const edits = plan.edits.map((e) => {
      const pos = a.model.getPositionAt(e.start)
      return {
        range: {
          startLineNumber: pos.lineNumber,
          startColumn: pos.column,
          endLineNumber: pos.lineNumber,
          endColumn: pos.column,
        },
        text: e.text,
      }
    })
    a.ed.pushUndoStop()
    a.ed.executeEdits('component', edits)
    a.ed.pushUndoStop()
    const item = live.current.entries.find((e) => e.key === plan.key)
    if (item && !invalid.current) {
      select(item, 'tree')
      host.current?.querySelector<HTMLButtonElement>('#fit')?.click()
      setTab('Explorer')
    }
  }
  return (
    <div className="studio" data-pane={pane} data-layout={layout}>
      <header>
        <div className="brand">
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <rect width="32" height="32" rx="8" fill="#087964" />
            <path d="M6 24 15 7h3l8 17h-4L16.4 12 10 24zM12.5 24l3.8-7.5L20 24z" fill="#fff" />
          </svg>
          <div className="brand-text">
            <div>
              Arqon <span>Studio</span>
            </div>
            <a href="https://areabranca.pt" target="_blank" rel="noopener noreferrer">
              {t('by Areabranca', 'por Areabranca')}
            </a>
          </div>
        </div>
        <div className="project">
          <FileCode2 />
          <select
            aria-label={t('Project', 'Projeto')}
            value={docName}
            onChange={(e) => {
              const name = e.target.value
              const source = examples[name]!
              load(drafts.current.get(name) ?? { name, source, good: source })
            }}
          >
            {Array.from(new Set([...Object.keys(examples), ...drafts.current.keys()])).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </div>
        <div className="spacer" />
        <Workspace layout={layout} change={change} actions={[
          ...(!issue&&!previewing?[[t('Tile layout · Walls and floors','Paginação · Revestimentos e pavimentos'),()=>setTileTarget(key),'juntas recortes remates grelha cerâmica tiles grout pattern'] as [string,()=>void,string]]:[]),
          ...(!issue&&!previewing?[['CAD 2D · DXF · Drawings',()=>setCad(true)] as [string,()=>void]]:[]),
          [t('Terrain · Import survey DXF / XYZ / CSV','Terreno · Importar levantamento DXF / XYZ / CSV'),()=>openMode('terrain','survey')],
          ...(activeModel.routingMm?.terrain?[[t('Terrain · Building pads, slopes and retaining walls','Terreno · Plataformas, taludes e muros de suporte'),()=>openMode('terrain','grading'),'cut fill grading pad TIN cota escavação aterro implantação desenhar polígono poligonal inclinada pendente polygon draw slope cotas por vértice multi-slope muro reentrante retaining wall perfil altura variável sapata impermeabilização dreno drenagem brita geotêxtil footing waterproofing drain'] as [string,()=>void,string]]:[]),
          ...(!issue&&!previewing?[[t('Portugal · Prepare licensing documents','Portugal · Preparar processo de licenciamento'),()=>{
            setPane('Inspect')
            setTab('PT')
            requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('[data-open-dossier]')?.click())
          },'memória descritiva quadro sinóptico áreas estimativa custos elementos instrutórios município PIP licença comunicação prévia DOCX XLSX'] as [string,()=>void,string]]:[]),
          [t('Site · Municipal plan','Terreno · Plano diretor municipal'),()=>{
            setTab('Site')
            setPane('Inspect')
            requestAnimationFrame(()=>{
              const section=document.querySelector<HTMLDetailsElement>('[data-municipal]')
              if(section){section.open=true;section.scrollIntoView({block:'center'})}
            })
          },'pdm ovar gaia porto feira índices urbanísticos zoning'],
          ...(!issue&&!previewing?[[t('Codex · Design alternatives','Codex · Alternativas de arquitetura'),()=>openDesign(true),'assistente arquitetura IA briefing terreno orçamento PDM estrutura arquitetura design assistant'] as [string,()=>void,string]]:[]),
          ...(!issue&&!previewing?[[t('Structure · Change impact','Estruturas · Impacto das alterações'),()=>showStructures(true),'engenheiro vigas pilares apoios contactos sapatas estrutura structural contacts comparar revisões compare revisions alternatives alternativas impacto'] as [string,()=>void,string]]:[]),
          ...(!issue&&!previewing?[[t('IFC · Structural engineering coordination','IFC · Coordenação estrutural'),coordinate,'interferências engenheiro cálculo análise ligações colisões minuta structural clashes'] as [string,()=>void,string]]:[]),
          [t('Fit model','Enquadrar modelo'),()=>{setPane('View');host.current?.querySelector<HTMLButtonElement>('#fit')?.click()}],
          [t('Toggle floor plan / 3D','Alternar planta / 3D'),()=>{setPane('View');host.current?.querySelector<HTMLButtonElement>('#plan')?.click()}],
          [t('Source code','Código fonte'),()=>setPane('Code')],
          ...(['Explorer','Library','Studies','AI','PT','Site'] as const).map((name,i):[string,()=>void]=>[
            [t('Explorer','Explorador'),t('Library','Biblioteca'),t('Studies','Estudos'),t('AI review','Revisão IA'),t('Portugal · Licensing','Portugal · Licenciamento'),t('Site','Terreno')][i]!,
            ()=>{setTab(name);setPane('Inspect')}
          ]),
          ...(hasExcavation?[[t('Terrain · Footing and trench excavation','Terreno · Escavação de sapatas e valas'),()=>openMode('terrain','excavation'),'earthworks reaterro sobreposição folgas backfill'] as [string,()=>void,string]]:[]),
          ...Object.entries(modes).map(([m,label]):[string,()=>void]=>[t('Construction','Construção')+' · '+label,()=>openMode(m as BuildView['mode'])]),
          [t('Restore workspace','Repor área de trabalho'),()=>{change(0);setPane('View')}],
        ]}/>
        <span className="saved">{received ? t('Link · Save .arq to keep edits','Ligação · Guarde .arq para manter alterações') : saved ? t('Draft saved locally', 'Rascunho guardado localmente') : t('Storage unavailable', 'Armazenamento indisponível')}</span>
        <div className="locale" role="group" aria-label={t('Language', 'Idioma')}>
          <button type="button" aria-pressed={locale() === 'en'} onClick={() => setLocale('en')}>
            EN
          </button>
          <button type="button" aria-pressed={locale() === 'pt'} onClick={() => setLocale('pt')}>
            PT
          </button>
        </div>
        <input hidden ref={file} multiple type="file" accept=".arq,.ifc" onChange={open} />
        <button className="open" disabled={previewing} title={t("Open .arq or .ifc","Abrir .arq ou .ifc")} onClick={() => file.current?.click()}>
          <FolderOpen />
          {t('Open', 'Abrir')}<span> .arq / IFC</span>
        </button>
        <button className="cad-open" title="CAD 2D · DXF · Drawings" disabled={!!issue||previewing} onClick={()=>setCad(true)}>DXF</button>
        <button
          className="ifc-export"
          aria-label={t('Export IFC', 'Exportar IFC')}
          title={t('Only authored geometry is exported. IFC references are excluded.', 'Só é exportada a geometria editável. As referências IFC ficam excluídas.') + ' ' + t('Export approved model · IFC4 · All storeys', 'Exportar modelo aprovado · IFC4 · Todos os pisos')}
          disabled={!!issue || previewing || exporting || (!!link && data.model.floors.every(f=>!f.walls.length && !f.rooms.length && !f.extraSlabs?.length && !f.stair && !f.members?.length && !f.construction?.boundary.length))}
          onClick={exchange}
        >
          <Boxes />
          <span>{exporting ? '…' : 'IFC'}</span>
        </button>
        <button
          className="ifc-export"
          aria-label={t('Export rendering brief', 'Exportar briefing de renderização')}
          title={t(
            'Download a rendering brief and a PNG of the current view. The brief follows the approved model.',
            'Descarregar um briefing de renderização e um PNG da vista atual. O briefing segue o modelo aprovado.',
          )}
          disabled={!!issue || previewing}
          onClick={() => void brief()}
        >
          {t('Brief', 'Briefing')}
        </button>
        <button className="primary" onClick={download} disabled={!!issue}>
          <Download />
          {t('Save .arq', 'Guardar .arq')}
        </button>
      </header>
      {cad&&<Cad compile={result} open={source=>{
        let name='Converted.arq'
        for(let i=2;drafts.current.has(name)||Object.hasOwn(examples,name)||name===doc.current.name;i++)name='Converted-'+i+'.arq'
        load({name,source,good:source})
        setCad(false)
        setPane('View')
      }} model={data.model} floor={host.current?.querySelector<HTMLSelectElement>('#level')?.value??'*'} close={()=>setCad(false)}/>}
      {filesOpen&&<FilePanel current={source} project={parts} baseline={baseline} checkpoint={setBaseline} change={setParts} compile={compile} close={()=>showFiles(false)} open={(file,source)=>{
        let name=file
        for(let i=2;drafts.current.has(name)||Object.hasOwn(examples,name);i++)name=file.replace(/\.arq$/i,'-'+i+'.arq')
        load({name,source,good:source})
        showFiles(false)
        setTab('Studies');setPane('Inspect')
      }}/>}
      {tileTarget !== null && !issue && !previewing && (
        <TilePlanner key={'tile:'+docName} model={data.model} rows={layoutRows} target={tileTarget} labels={labels} reuse={purchase.reuse}
          source={source}
          commitZones={(edits)=>{
            const next = edits.reduceRight((s,e)=>s.slice(0,e.start)+e.text+s.slice(e.end),source)
            const checked = result(next)
            if(!checked.success) {
              const d = checked.diagnostics[0]!
              return d.code==='C001' ? t('This ID is already in use on this floor.','Este ID já existe neste piso.') : d.code+' · '+d.message
            }
            if(editor.current?.model.getValue()!==source) return t('The draft changed. Reopen the wall.', 'O rascunho mudou. Reabra a parede.')
            commit(source,edits)
            return ''
          }}
          close={() => setTileTarget(null)}
          apply={(changes) => {
            const edits = patternEdits(source, changes)
            const next = edits.reduceRight((s,e) => s.slice(0,e.start) + e.text + s.slice(e.end), source)
            if (!result(next).success || editor.current?.model.getValue() !== source) return false
            commit(source, edits)
            return true
          }}/>
      )}
      <Engineering key={docName} design={openDesign} compare={showStructures} source={source} model={data.model} compile={compile} linked={local} alignment={link?.alignment}
        open={engineering&&!issue&&!previewing} close={()=>openEngineering(false)} show={showEngineering}/>
      {design&&!issue&&<DesignAssistant key={source} source={source} compile={compile} show={showPreview} close={()=>openDesign(false)} ifc={typeof design==='object'?design:undefined}/>}
      {structures&&!issue&&<StructuralReview key={source}
        preview={(request)=>{showStructures(false);setPane('Inspect');setTab('AI');setSupportProposal(request)}}
        demo={docName==='SupportImpact.arq'&&source===supportImpactExample} ifc={typeof structures==='object'?structures:undefined} source={source} compile={compile} close={()=>showStructures(false)}/>}
      {importFile&&<ImportIFC source={source} compile={compile} file={importFile} model={data.model} link={link} baseline={local} apply={applyReference} close={()=>setImportFile(null)}/>}
      <nav className="mobile">
        {(
          [
            ['Code', t('Code', 'Código')],
            ['View', t('View', 'Vista')],
            ['Inspect', t('Inspect', 'Inspecionar')],
          ] as const
        ).map(([p, label]) => (
          <button key={p} onClick={() => setPane(p)} aria-pressed={p === pane}>
            {label}
          </button>
        ))}
      </nav>
      <main>
        <section className="source">
          <div className="bar">
            <CodeXml />
            {t('Source', 'Fonte')}
            <div className="spacer" />
            <button disabled={previewing} onClick={()=>showFiles(true)}>{t('Project files','Ficheiros do projeto')}</button>
            <button aria-label={t('Undo', 'Anular')} title={t('Undo', 'Anular')} disabled={!undo} onClick={() => history('undo')}>
              <Undo2 />
            </button>
            <button aria-label={t('Redo', 'Refazer')} title={t('Redo', 'Refazer')} disabled={!redo} onClick={() => history('redo')}>
              <Redo2 />
            </button>
            {Object.hasOwn(examples, docName) && (
              <button
                aria-label={t('Reset example', 'Repor exemplo')}
                title={t('Reset example (undoable)', 'Repor exemplo (pode anular)')}
                onClick={() => {
                  const a = editor.current!
                  a.ed.pushUndoStop()
                  a.ed.executeEdits('reset', [
                    { range: a.model.getFullModelRange(), text: examples[docName]! },
                  ])
                  a.ed.pushUndoStop()
                }}
              >
                <RotateCcw />
              </button>
            )}
          </div>
          <div className="editor" ref={editorHost} />
          <div className="codebottom">
            <span>Ln {line}</span>
            <span>Arqon · UTF-8</span>
          </div>
        </section>
        <div className="viewer">
          <Viewport host={host}><Visibility drawing={()=>viewer.current?.sectionDrawing()} layers={layers} update={updateLayers} disciplines={disciplines} /></Viewport>
          <div className="view-actions">
            {hasTiles&&!issue&&!previewing&&<button className="study-open" onClick={()=>setTileTarget(key)}>{t('Tile layout','Paginação')}</button>}
            {!issue&&data.model.floors.some(f=>f.forms?.some(g=>g.detailing||g.pitch))&&<Authoring viewer={viewer} host={host} source={source} model={data.model} selected={key} hit={pickedSurface} compile={result} preview={showPreview} commit={commit}/>}
            <button className="study-open" aria-pressed={tab==='Studies'} onClick={()=>{setTab(tab==='Studies'?'Explorer':'Studies');setPane('Inspect')}}>{t('Studies','Estudos')}</button>
            {hasExcavation&&<button className="study-open" data-open-excavation onClick={()=>openMode('terrain','excavation')}>{t('Excavation','Escavação')}</button>}
            {activeModel.routingMm?.terrain&&<button className="study-open" data-open-grading onClick={()=>openMode('terrain','grading')}>{t('Building pads','Plataformas')}</button>}
            <button className="build-open"  aria-pressed={tab==='Construction'} onClick={()=>{setTab(tab==='Construction'?'Explorer':'Construction');setPane('Inspect')}}>{buildView.mode==='architecture'?t('Construction','Construção'):modes[buildView.mode]}</button>
            {coordinated && !issue && (
              <button
                className={'clashBadge ' + (clashes.length ? 'conflict' : '')}
                onClick={() => {
                  setTab('AI')
                  setPane('Inspect')
                }}
              >
                {clashes.length === 0
                  ? t('Services · 0 clashes', 'Instalações · 0 conflitos')
                  : clashes.length +
                    ' ' +
                    t(clashes.length === 1 ? 'clash' : 'clashes', clashes.length === 1 ? 'conflito' : 'conflitos')}
              </button>
            )}
            {previewing && <div className="stale">{t('Proposal · Source unchanged', 'Proposta · Fonte inalterada')}</div>}
            {issue && <div className="stale">{t('Last valid model · Exports paused', 'Último modelo válido · Exportações em pausa')}</div>}
          </div>
        </div>
        <aside className={tab === 'AI' || tab === 'PT' || tab === 'Site' || tab === 'Studies' || tab==='Construction' ? 'reviewing' : ''}>
          <div className="tabs">
            {['Explorer', 'Library', 'AI', 'PT', 'Site'].map((name) => (
              <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
                {name === 'PT' || name === 'Site' ? null : name === 'Explorer' ? (
                  <ListTree />
                ) : name === 'AI' ? (
                  <Sparkles />
                ) : (
                  <Library />
                )}
                {name === 'Explorer'
                  ? t('Explorer', 'Explorador')
                  : name === 'Library'
                    ? t('Library', 'Biblioteca')
                    : name === 'AI'
                      ? t('AI', 'IA')
                      : name === 'Site'
                        ? t('Site', 'Terreno')
                        : name}
              </button>
            ))}
          </div>
          <div className="panel" inert={!!issue}>
            <Studies compile={compile} key={docName} source={source} model={activeModel} selected={key} visible={tab==='Studies'} disabled={previewing||!!issue} viewer={viewer}
              save={next=>{if(next!==source)commit(source,[{start:0,end:source.length,text:next}])}}/>
            {tab==='Construction'?<ConstructionPanel key={docName} source={source} selected={key} host={host} model={activeModel} compile={result} view={buildView} change={changeBuild} disabled={previewing||!!issue} save={next=>commit(source,[{start:0,end:source.length,text:next}])}/>:tab==='Studies'?null:tab === 'Site' ? (
              issue || previewing ? (
                <p>{t('Resolve source errors or finish the proposal to inspect the site.', 'Corrija os erros da fonte ou conclua a proposta para inspecionar o terreno.')}</p>
              ) : (
                <>
                {<button className="primary" data-open-terrain onClick={()=>{
                  changeBuild({...standardView,mode:'terrain'})
                  setTab('Construction')
                }}>{t('Terrain and buried services','Terreno e redes enterradas')}</button>}
                <Site
                  key={doc.current.good}
                  source={doc.current.good}
                  report={site}
                  model={data.model}
                  compile={compile}
                  commit={commit}
                  overlay={overlay}
                  toggle={() => setOverlay(!overlay)}
                />
                </>
              )
            ) : tab === 'AI' || tab === 'PT' ? (
              !issue ? (
                <>
                {tab==='AI'&&!previewing&&<button data-design-open className="primary" onClick={()=>openDesign(true)}>{t('Codex · Design alternatives','Codex · Alternativas de arquitetura')}</button>}
                {tab==='AI'&&!previewing&&<button data-engineering-open onClick={coordinate}>{t('IFC · Structural engineering coordination','IFC · Coordenação estrutural')}</button>}
                {tab==='AI'&&!previewing&&<button data-compare-structure onClick={()=>showStructures(true)}>{t('Structure · Change impact','Estruturas · Impacto das alterações')}</button>}
                <Review
                  key={tab + docName + ':' + doc.current.good}
                  supportProposal={supportProposal}
                  clearSupportProposal={()=>setSupportProposal('')}
                  pt={tab === 'PT' ? data.model : undefined}
                  layers={layers}
                  updateLayers={updateLayers}
                  coordinated={coordinated}
                  clashes={clashes}
                  focus={(target) => {
                    viewer.current?.highlight(target, true)
                    setPane('View')
                  }}
                  source={doc.current.good}
                  sample={doc.current.good === studios || doc.current.good === courtyard}
                  compile={compile}
                  show={showPreview}
                  commit={(source, edits) => {
                    commit(source, edits)
                    setMessage(t('Proposal applied · Undo available', 'Proposta aplicada · Pode anular'))
                  }}
                />
                </>
              ) : (
                <p>{t('Fix source errors to review a proposal.', 'Corrija os erros da fonte para rever uma proposta.')}</p>
              )
            ) : tab === 'Explorer' ? (
              <Explorer key={docName}
                entries={data.entries}
                labels={labels}
                disabled={!!issue||previewing}
                rename={(id,name)=>{
                  const edits=nameEdits(source,id,name)
                  if(!edits.length)return
                  const next=edits.reduceRight((s,e)=>s.slice(0,e.start)+e.text+s.slice(e.end),source)
                  if(!result(next).success){setMessage(t('Could not apply name. Check the source size.','Não foi possível aplicar o nome. Verifique o tamanho da fonte.'));return}
                  commit(source,edits)
                }}
                choose={(e) => select(e, 'tree')}
                selected={key}
                hidden={layers.hiddenKeys ?? []}
                hide={(keys, off) => {
                  const next = new Set(layers.hiddenKeys ?? [])
                  for (const k of keys) off ? next.add(k) : next.delete(k)
                  updateLayers({ ...layers, hiddenKeys: [...next] })
                }}
              />
            ) : (
              <div className="library">
                <h3>{t('Room components', 'Componentes de compartimento')}</h3>
                <label>
                  {t('Place on', 'Colocar em')}
                  <select
                    value={placing || selected?.floor || data.model.floors[0]!.name}
                    onChange={(e) => setPlacing(e.target.value)}
                  >
                    {data.model.floors.map((f) => (
                      <option key={f.name}>{f.name}</option>
                    ))}
                  </select>
                </label>
                {(data.components.length ? data.components : [{ name: 'Studio' }]).map((c) => (
                  <article key={c.name}>
                    <Boxes />
                    <strong>{c.name}</strong>
                    <small>{'kind' in c ? t('Shared definition', 'Definição partilhada') : t('Starter room · 4 × 3 m', 'Compartimento inicial · 4 × 3 m')}</small>
                    {'kind' in c && (
                      <button onClick={() => navigate(c)}>
                        {t('Definition', 'Definição')}
                        <ArrowUpRight />
                      </button>
                    )}
                    <button onClick={() => add(c.name)}>
                      <Plus />
                      {t('Place instance', 'Colocar instância')}
                    </button>
                  </article>
                ))}
              </div>
            )}
          </div>
          {tab !== 'AI' && tab !== 'PT' && tab !== 'Site' && tab !== 'Studies' && tab !== 'Construction' && (
            <section className="properties" inert={!!issue}>
              <h3>
                <PanelRight />
                {t('Properties', 'Propriedades')}
              </h3>
              {selected ? (
                <>
                  <div className="title">
                    <strong title={selected.key}>{labels.get(selected.key)??selected.name}</strong>
                    <small>{elementKind(selected.kind)}</small>
                  </div>
                  <div className="floor">
                    <Layers3 />
                    {selected.floor}
                  </div>
                  {target && (
                    <RoomTools
                      key={key}
                      target={target}
                      viewer={viewer}
                      host={host}
                      commit={commit}
                      compile={compile}
                    />
                  )}
                  {selected.kind === 'room' && !target && !issue && (
                    <p className="locked-room">{t('Polygon · Edit the boundary in source', 'Polígono · Edite o contorno na fonte')}</p>
                  )}
                  <dl>
                    {Object.entries(selected.facts)
                      .filter(([k]) => !target || !['Width', 'Depth'].includes(k))
                      .map(([k, v]) => (
                        <div key={k}>
                          <dt>{({Finish:t('Floor finish','Pavimento'),Ceiling:t('Ceiling','Teto'),Assembly:t('Assembly','Composição'),Layers:t('Layers','Camadas'),Exits:t('Exits','Saídas'),From:t('From','Origem'),To:t('To','Destino'),Flow:t('Flow','Caudal'),Length:t('Length','Comprimento'),Status:t('Status','Estado'),Network:t('Network','Rede'),Access:t('Access','Acesso'),Size:t('Size','Dimensões'),Gates:t('Gates','Portões'),Area:t('Area','Área'),Position:t('Position','Posição'),Family:t('Family','Família'),'Rough area':t('Rough area','Área bruta do vão'),'Clear area':t('Clear area','Área livre'),Volume:t('Volume','Volume'),Voids:t('Voids','Aberturas'),Thickness:t('Thickness','Espessura'),'Net area':t('Net area','Área líquida'),System:t('System','Sistema'),Type:t('Type','Tipo'),Material:'Material',Diameter:t('Diameter','Diâmetro'),Insulation:t('Insulation','Isolamento'),Fall:t('Fall','Desnível'),Slope:t('Slope','Pendente'),Start:t('Start','Início'),End:t('End','Fim'),Circuit:t('Circuit','Circuito'),Panel:t('Panel','Quadro'),Controls:t('Controls','Comanda'),Room:t('Room','Compartimento'),Void:t('Void above','Vazio acima'),Manifold:t('Manifold','Coletor'),Spacing:t('Spacing','Espaçamento'),Mount:t('Mount','Montagem'),Host:t('Host','Vão ou parede'),Width:t('Width','Largura'),Depth:t('Depth','Profundidade'),Height:t('Height','Altura'),Top:t('Top','Cota superior'),Box:t('Box','Caixa'),Closed:t('Closed','Fechado'),Motor:'Motor'} as Record<string,string>)[k] ?? k}</dt>
                          <dd>{k==='Finish'?labels.get(finishKey(selected.key))??materialLabel(v):k==='Material'?materialLabel(v):v}</dd>
                        </div>
                      ))}
                  </dl>
                  {selected.source && (
                    <button onClick={() => navigate(selected.source)}>
                      <LocateFixed />
                      {selected.source.kind === 'instance' ? t('Go to instance', 'Ir para a instância') : t('Go to source', 'Ir para a fonte')}
                    </button>
                  )}
                  {selected.definition && (
                    <button onClick={() => navigate(selected.definition)}>
                      <ArrowUpRight />
                      {t('Shared definition', 'Definição partilhada')}
                    </button>
                  )}
                </>
              ) : (
                <p>
                  <MousePointer2 /> {t('Select an element', 'Selecione um elemento')}
                </p>
              )}
            </section>
          )}
        </aside>
      </main>
      <div className={'status ' + (issue ? 'bad' : '')} role="status">
        {issue ? <CircleAlert /> : <CircleCheck />}
        <span>{issue || message || t('Model valid', 'Modelo válido')}</span>
        {message && (
          <button onClick={() => setMessage('')}>
            <X />
          </button>
        )}
        <div className="spacer" />
        {engineeringView&&<>
          <button className="space-check" data-eng-return onClick={coordinate}>{t('Review structure','Rever estrutura IFC')}</button>
          <button className="space-check" data-eng-hide onClick={()=>showEngineering(null)}>{t('Hide structure','Ocultar estrutura IFC')}</button>
        </>}
        {link&&!local&&<button className="space-check" onClick={()=>file.current?.click()}>{t('Reconnect IFC','Religar IFC')}</button>}
        {link&&local&&!mapped&&<span>{t('Check IFC level mapping','Verificar pisos IFC')}</span>}
        {!issue&&activeModel.floors.some(f=>(f.forms??[]).filter(g=>g.detailing).length>1)&&<Connections source={source} compile={compile} apply={commit}/>}
        {isStudy&&mapped&&local&&!!local.profileIds?.length&&!issue&&<Profiles source={source} digest={local.digest} groups={mapped.groups} profileIds={local.profileIds} compile={compile} apply={(s,next)=>commit(s,[{start:0,end:s.length,text:next}])}/>}
        {isStudy && mapped && (
          <button className="space-check" disabled={!!issue}
            onClick={() => setStorey(host.current?.querySelector<HTMLSelectElement>('#level')?.value ?? '*')}>
            {t('Reconcile storey', 'Reconciliar piso')}
          </button>
        )}
        {isStudy && mapped && storey !== null && !issue && (
          <Storey focus={focusIssue}
            compile={compile}
            source={source}
            initial={storey}
            groups={mapped.groups}
            reasons={local?.unsupportedReasons??{}}
            catalog={mapped.catalog}
            names={mapped.names}
            close={() => setStorey(null)}
            apply={(p) => {
              commit(p.source, [{ start: 0, end: p.source.length, text: p.next }])
              setStorey(null)
              focusOn(null)
              const level = host.current!.querySelector<HTMLSelectElement>('#level')!
              level.value = 'interfaces' in p.report && !('continuity' in p.report) ? '*' : p.report.floor
              level.dispatchEvent(new Event('change'))
              setMessage(
                t('Applied walls · ', 'Paredes aplicadas · ') + p.report.proposed +
                t(' · Review · ', ' · Rever · ') + p.report.unresolved,
              )
            }}
            inspect={(_, ids) => {
              setContextVisible(true)
              updateLayers({ ...layers, architecture: true })
              focusOn(new Set(ids))
              setStorey(null)
            }}
          />
        )}
        {isStudy && focusWalls && (
          <button className="space-check end-review" onClick={() => focusOn(null)}>
            {t('Exit review', 'Sair da revisão')} · {focusWalls.size}
          </button>
        )}
        {isStudy&&<button className="space-check" disabled={!!issue} onClick={()=>setPicked('')}>{t('Author IFC','Editar IFC')}</button>}
        {isStudy&&!issue&&picked!==null&&<AuthorIFC {...(mapped?{catalog:mapped.catalog}:{})} pick={picked} model={data.model} source={doc.current.good} compile={compile}
          close={()=>setPicked(null)} commit={(source,edits,key)=>{
            commit(source,edits)
            setTab('Explorer')
            select(live.current.entries.find(e=>e.key===key),'tree')
          }}/>}
        {isStudy && <button className="space-check" aria-pressed={contextVisible}
          title={t('IFC export excludes reference geometry.','A exportação IFC exclui a referência.')}
          onClick={()=>{focusOn(null);setContextVisible(!contextVisible)}}>
          {contextVisible?t('IFC reference on','Referência IFC ativa'):t('IFC reference off','Referência IFC inativa')}
        </button>}
        {!isStudy && data.model.floors.every((f) => f.construction) && (
          <EnvelopeStudy model={data.model} disabled={!!issue || previewing} />
        )}
        {!issue && !previewing && <Issues focus={focusIssue} source={source} compile={compile}/>}

        {data.model.floors.some((f) => f.members?.some((m) => m.systems?.length)) && (
          <Networks model={data.model} disabled={!!issue || previewing} />
        )}
        {data.model.floors.some((f) => f.members?.some((m) => m.kind === 'point')) && (
          <Points model={data.model} disabled={!!issue || previewing} />
        )}
        {data.model.floors.some((f) => f.members?.some((m) => m.circuit || circuitUse(m))) && (
          <Circuits
            model={data.model}
            source={doc.current.good}
            disabled={!!issue || previewing}
            commit={commit}
          />
        )}
        <Bill key={docName} labels={labels} model={data.model} disabled={!!issue || previewing}
          options={orderOptions} editLayout={setTileTarget} purchase={purchase} setPurchase={setPurchase}/>
        {data.model.floors.some((f) => f.ceilings?.length || f.underfloor?.length) && (
          <Interiors model={data.model} disabled={!!issue || previewing} />
        )}
        {data.model.building === 'Schependomlaan' && (
          <SpaceStudy
            model={data.model}
            disabled={!!issue || previewing}
            open={(id) => {
              setTab('Explorer')
              select(
                data.entries.find((e) => e.key === id),
                'tree',
              )
            }}
          />
        )}
        <Language
          read={() => doc.current.source}
          compile={compile}
          commit={commit}
          disabled={previewing}
        />
        <small>ARQON {version}</small>
      </div>
    </div>
  )
}
createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <Studio />
  </StrictMode>,
)
