import { Project } from './project.js'
import type { Result } from './model.js'

export { Project, ProjectError, type Dependency, type ElementKind } from './project.js'
export type {
  Result,
  Diagnostic,
  Model,
  Floor,
  Room,
  Wall,
  Opening,
  Stair,
  Member,
  MemberKind,
} from './model.js'

export function fromResult(result: Result): Project {
  return new Project(result)
}
export * from './details.js'
