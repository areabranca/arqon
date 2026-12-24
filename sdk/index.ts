import { Project } from './project.js'
export { ProjectError, type Project, type Dependency, type ElementKind } from './project.js'
export * from './units.js'
import { createCompiler } from './runtime.js'
import type { Result } from './model.js'
export type * from './model.js'

const url = new URL('./arqon.wasm', import.meta.url)
const bytes =
  url.protocol === 'file:' && typeof window === 'undefined'
    ? new Uint8Array(await (await import('node:fs/promises')).readFile(url))
    : new Uint8Array(await (await fetch(url)).arrayBuffer())

export const compile: (source: string) => Result = await createCompiler(bytes)

export const project = (source: string): Project => new Project(compile(source))
export const Arqon = Object.freeze({ compile, project })
export * from './details.js'
