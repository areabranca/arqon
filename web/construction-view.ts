import { assemblySystem, wallParts } from '../sdk/physical.js'
import type { Model, Wall } from '../sdk/model.js'
export type BuildMode =
  | 'architecture'
  | 'structure'
  | 'physical'
  | 'insulation'
  | 'junctions'
  | 'masonry'
  | 'rainfall'
  | 'siteWalls'
  | 'terrain'
  | 'perimeter'
  | 'foundation'
  | 'crawlspace'
  | 'ventilation'
  | 'stormwater'
  | 'catchments'
  | 'drainage'
  | 'waterproofing'
  | 'services'
  | 'exploded'
  | 'sequence'
export type BuildView = { mode: BuildMode; contourMm?:number; surface?:'excavation'|'backfill'|'shared'|'existing'|'proposed'|'both'|'off'; route?:string; gate?:number; phase: number; gap: number; junctionHost?: string; leaf?:number; travel?:{target:string,percent:number} }
export const standardView: BuildView = { mode: 'architecture', phase: 3, gap: 100 }
export function shown(material: string, ids: Set<string>, view: BuildView) {
  const insulated =
    ids.has(material) || /^(ArqX*)?(FacadeEPS|CorkBoard|EPS|XPS|MineralWool)$/i.test(material)
  const membrane = /imperme|waterproof|membran|epdm/i.test(material)
  const core = /Core|StudZone|Block|Concrete|CrossLaminated|Brick|Steel/i.test(material)
  if(view.mode==='terrain'||view.mode==='perimeter'||view.mode==='foundation'||view.mode==='crawlspace'||view.mode==='ventilation'||view.mode==='rainfall'||view.mode==='stormwater'||view.mode==='drainage'||view.mode==='catchments')return false
  if (view.mode === 'waterproofing') return membrane
  if (view.mode === 'insulation') return insulated
  if (view.mode === 'structure') return core && !insulated && !membrane
  return (
    view.mode !== 'sequence' ||
    view.phase >= (insulated || membrane ? 2 : core ? 0 : /board|sheathing/i.test(material) ? 1 : 3)
  )
}
export function components(model: Model, w: Wall, view: BuildView, remaining: number) {
  if (
    !['structure', 'physical', 'sequence'].includes(view.mode) ||
    w.sides.length !== 1 ||
    w.mitre ||
    !/[.](north|south|east|west)$/.test(w.sides[0]!)
  )
    return
  const system = assemblySystem(model, w)
  if (!system) return
  const parts = wallParts(w, system, remaining)
  const phase = view.mode === 'structure' ? 0 : view.mode === 'sequence' ? view.phase : 3
  return parts.filter((p) => p.phase <= phase)
}
