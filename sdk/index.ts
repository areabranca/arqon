export {designRequest,designPrompt,compareDesign,type DesignProgram,type DesignRequest,type DesignReply,type DesignComparison} from "./design.js"
export {structuralImpact,type SupportImpact,type SupportOption,type ImpactReference} from './support-impact.js'
export {coordinateStructure,analysisTemplate,engineeringRequest,structuralTypes,type EngineeringReport,type EngineeringReference,type EngineeringOptions} from './engineering.js'
export {compareStructure} from './structural-review.js'
export {municipalPacks,readMunicipal,municipalEdit,packFor,type MunicipalEvidence} from './municipal.js'
export {prepareLicensing,readLicensing,licensingEdit,type Settings as LicensingSettings,type Dossier as LicensingDossier} from './licensing.js'
export {foundationEarthworks} from './excavation.js'
export {surveyDxfLayers,type SurveyLayer} from './survey-dxf.js'
import {inspectSurvey, type TerrainSurvey} from './survey-import.js'
export type {TerrainSurvey} from './survey-import.js'
export {readSurveyPoints,sampleContourLines} from './survey-points.js'
export type {SurveyUnit,SurveyFrame} from './survey-points.js'
export function previewTerrainSurvey(source:string,options:TerrainSurvey){return inspectSurvey(source,options,compile)}
export {terrainReview} from './terrain.js'
export {perimeterReview} from './perimeter.js'
export * from './studies.js'
export { assembleProject, type ProjectFiles } from './modules.js'
import { compileProject as assembleAndCompile, type ProjectFiles } from './modules.js'
export function compileProject(project: ProjectFiles) {
  return assembleAndCompile(project, compile)
}
export * from './storey.js'
export * from './reference.js'
export * from './selective.js'
export * from './contracts.js'
import { findClashes, suggestElevation } from './coordination.js'
export * from './coordination.js'
export * from './services.js'
export * from './interior.js'
export * from './installation.js'
export * from './surfaces.js'
export * from './bill.js'
export * from './slats.js'
export * from './circuits.js'
import { exportIFC } from './ifc.js'
export { exportIFC, type IfcOptions } from './ifc.js'
import { Project } from './project.js'
export { ProjectError, type Project, type Dependency, type ElementKind } from './project.js'
export * from './units.js'
import {withReturns} from './returns.js'
import { createCompiler } from './runtime.js'
import type { Result } from './model.js'
export type * from './model.js'

const url = new URL('./arqon.wasm', import.meta.url)
const bytes =
  url.protocol === 'file:' && typeof window === 'undefined'
    ? new Uint8Array(await (await import('node:fs/promises')).readFile(url))
    : new Uint8Array(await (await fetch(url)).arrayBuffer())

export const compile: (source: string) => Result = withReturns(await createCompiler(bytes))

export const project = (source: string): Project => new Project(compile(source))
export const Arqon = Object.freeze({
  compile,
  compileProject,
  project,
  proposeRoomEdit,
  revision,
  reviewChanges,
  exportIFC,
  findClashes,
  suggestElevation,
  checkSource,
  pinLanguage,
})
export * from './details.js'
export * from './render.js'
import { roomTarget, proposeEdit, type RoomValues } from './room-edit.js'
export type { RoomValues, Dimension, TextEdit } from './room-edit.js'
export function proposeRoomEdit(source: string, key: string, changes: Partial<RoomValues>) {
  const result = compile(source)
  if (!result.success) throw Error(result.diagnostics[0]?.message ?? 'Invalid source')
  const target = roomTarget(source, result.model, key)
  if (!target) throw Error('Expected a rectangular room or room instance')
  return proposeEdit(target, changes, compile)
}
import { review, revision, type ChangeRequest } from './review.js'
export { revision, type ChangeRequest, type EditOperation } from './review.js'
export function reviewChanges(source: string, request: ChangeRequest) {
  return review(source, request, compile)
}

export async function checkSource(source: string) {
  return (await import('./language.js')).inspectSource(source, compile)
}
export async function pinLanguage(source: string) {
  return (await import('./language.js')).pinEdition(source, compile)
}
export * from './dimensions.js'
export { assignOwner, compareTeam, type TeamSnapshot } from './ownership.js'
export type { ImportLink } from './modules.js'
import { inspectTeam } from './ownership.js'
export function inspectProject(project: ProjectFiles) {
  return inspectTeam(project, compile)
}
import { appendInstance, type InstancePlacement } from './ownership.js'
export type { InstancePlacement } from './ownership.js'
export function placeInstance(project: ProjectFiles, input: InstancePlacement) {
  return appendInstance(project, input, compile)
}
import { coordinateTeam, previewParts } from './multidisciplinary.js'
export function coordinateProject(project: ProjectFiles) {
  return coordinateTeam(project, compile)
}
export function previewProjectChanges(project: ProjectFiles, request: ChangeRequest) {
  return previewParts(project, request, compile)
}
export * from './building.js'
export * from './forms.js'
export * from './profiles.js'
export * from './connections.js'
export * from './authoring.js'
export * from './operation.js'

/** Rebuild derived meshes for a trusted, serialized native model. Legacy directives still require their source. */
export function restorePhysical(model: import('./model.js').Model, source = ''): Result {
  return withReturns(() => ({ success: true, model: structuredClone(model), diagnostics: [] }))(source)
}
export { ventilation } from './ventilation.js'
export { crawlspaces } from './crawlspace.js'
export {foundations} from './foundations.js'
export {reviewDesign,maxRefinements,type DesignReview,type DesignStudy,type RefinementRequest,type RefinementGoal,type RefinementStep,type RefinementResult} from './refinement.js'
