import { assembleProject, compileProject, type ProjectFiles } from './modules.js'
import { declarations } from './source.js'
import { readStudy, writeStudy } from './studies.js'
import { revision } from './review.js'
import type { Result } from './model.js'

type Compiler = (s: string) => Result
export function assignOwner(project: ProjectFiles, scope: string, person: string): ProjectFiles {
  const { entry, files } = project
  if (!scope.trim() || !Object.hasOwn(files, entry)) throw Error('Missing scope or entry')
  const current = files[entry]!
  const study = readStudy(current)
  const responsible = { ...study.responsible, [scope]: person.trim() }
  if (!person.trim()) delete responsible[scope]
  const next = {
    entry,
    files: { ...files, [entry]: writeStudy(current, { ...study, responsible }) },
  }
  readStudy(assembleProject(next).source)
  return next
}

export async function inspectTeam(project: ProjectFiles, compile: Compiler) {
  const { source, imports, locations, dependencies, result, diagnostics } = compileProject(
    project,
    compile,
  )
  if (!result.success) throw Error(diagnostics[0]?.message ?? 'Invalid project')
  const { responsible } = readStudy(source)
  function owner(...keys: string[]) {
    const scope = keys.find((k) => Object.hasOwn(responsible, k))
    return scope ? { owner: responsible[scope]!, scope } : { owner: '', scope: '' }
  }
  const files = await Promise.all(
    [project.entry, ...dependencies].map(async (file) => {
      const raw = project.files[file]!
      const tags = Array.from(raw.matchAll(/^[ \t]*\/\/[ \t]*@discipline[ \t]+([^\r\n]+)/gm))
      if (tags.length > 1) throw Error(file + ' · Duplicate @discipline')
      const discipline = tags[0]?.[1]?.trim() || file.slice(0, -4)
      return { file, discipline, ...owner(file, discipline), revision: await revision(raw) }
    }),
  )
  const spans = declarations(source)
  const lineOffsets = [0, ...Array.from(source.matchAll(/\n/g), (m) => m.index + 1)]
  const eligible = spans.filter(
    (s) =>
      s.kind === 'component' ||
      (s.parent?.kind === 'floor' &&
        [
          'instance',
          'beam',
          'column',
          'deck',
          'pipe',
          'duct',
          'box',
          'point',
          'ceiling',
          'underfloor',
          'tiling',
          'shutter',
          'sill',
          'room',
          'wall',
          'form',
          'window',
          'door',
        ].includes(s.kind)),
  )
  let n = 0
  const records = await Promise.all(
    eligible.map(async (span) => {
      while (n + 1 < lineOffsets.length && lineOffsets[n + 1]! <= span.start) n++
      const { file, line } = locations[n]!
      const discipline = files.find((f) => f.file === file)!.discipline
      const key =
        span.kind === 'component' ? 'component:' + span.name : span.parent!.name + '.' + span.name
      const text = source.slice(span.start, span.end)
      const template = span.template ?? ''
      const floor = result.model.floors.find((f) => f.name === span.parent?.name)
      const room = floor?.rooms.find((r) => r.name === span.name)
      const named = (m: { id: string }) => m.id === span.name
      const member =
        floor?.forms?.find(named) ??
        floor?.members?.find(named) ??
        floor?.ceilings?.find(named) ??
        floor?.underfloor?.find(named) ??
        floor?.tiling?.find(named) ??
        floor?.shutters?.find(named) ??
        floor?.sills?.find(named) ??
        floor?.slats?.find(named)
      const openingIds = template
        ? spans
            .filter(
              (s) =>
                s.parent?.kind === 'component' &&
                s.parent.name === template &&
                ['door', 'window'].includes(s.kind),
            )
            .map((s) => span.name + '_' + s.name)
        : []
      const openings = floor?.walls
        .flatMap((w) => w.openings)
        .filter((o) => openingIds.includes(o.id))
      const resolved = room
        ? { room, openings, elevation: floor?.elevation, height: floor?.height }
        : member
      return {
        key,
        kind: span.kind,
        file,
        line,
        template,
        ...owner(key, file, discipline),
        revision: await revision(text),
        resolved: resolved ? await revision(JSON.stringify(resolved)) : null,
      }
    }),
  )
  return { entry: project.entry, files, imports, records }
}
export type TeamSnapshot = Awaited<ReturnType<typeof inspectTeam>>
export function compareTeam(before: TeamSnapshot, after: TeamSnapshot) {
  const changed = new Set<string>()
  const old = new Map(before.files.map((f) => [f.file, f.revision]))
  for (const row of after.files) {
    if (row.revision !== old.get(row.file)) changed.add(row.file)
    old.delete(row.file)
  }
  for (const file of old.keys()) changed.add(file)
  const links = [...before.imports, ...after.imports]
  const a = new Map(before.records.map((r) => [r.key, r])),
    b = new Map(after.records.map((r) => [r.key, r]))
  const changes = []
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const prev = a.get(key),
      next = b.get(key)
    const reasons: string[] = []
    if (!prev || !next) reasons.push(prev ? 'removed' : 'added')
    else {
      if (prev.revision !== next.revision || prev.file !== next.file) reasons.push('source')
      if (prev.resolved !== next.resolved) reasons.push('model')
      if (prev.owner !== next.owner || prev.scope !== next.scope) reasons.push('owner')
      if (
        next.template &&
        a.get('component:' + next.template)?.revision !==
          b.get('component:' + next.template)?.revision
      )
        reasons.push('dependency')
    }
    if (reasons.length) changes.push({ key, reasons, before: prev ?? null, after: next ?? null })
  }
  const review = new Set(changed)
  for (const row of changes)
    for (const record of [row.before, row.after]) if (record) review.add(record.file)
  // The consumer of a changed definition may itself be imported by several parents.
  for (const file of review) for (const edge of links) if (edge.to === file) review.add(edge.from)
  return { changedFiles: [...changed], reviewFiles: [...review], changes }
}

export interface InstancePlacement {
  file: string
  name: string
  component: string
  xMm: number
  yMm: number
  widthMm?: number
  depthMm?: number
}
/** Append only to a floor fragment. The candidate must compile to exactly one new instance. */
export function appendInstance(p: ProjectFiles, input: InstancePlacement, compile: Compiler) {
  const { file, name, component, xMm, yMm, widthMm, depthMm } = input
  if (
    !Object.hasOwn(p.files, file) ||
    ![name, component].every((v) => typeof v === 'string' && /^[A-Za-z][A-Za-z0-9_]*$/.test(v)) ||
    ![xMm, yMm].every(Number.isSafeInteger) ||
    [widthMm, depthMm].some((n) => n !== undefined && (!Number.isSafeInteger(n) || n <= 0))
  )
    throw Error('Expected identifiers and whole millimetres')
  const text =
    'instance ' +
    name +
    ' of ' +
    component +
    ' { at (' +
    xMm +
    ' mm, ' +
    yMm +
    ' mm)' +
    (widthMm ? ' width ' + widthMm + ' mm' : '') +
    (depthMm ? ' depth ' + depthMm + ' mm' : '') +
    ' }'
  const original = p.files[file]!
  const next = {
    entry: p.entry,
    files: { ...p.files, [file]: original + (original.endsWith('\n') ? '' : '\n') + text + '\n' },
  }
  const r = compileProject(next, compile)
  if (!r.result.success) throw Error(r.diagnostics[0]?.message ?? 'Invalid placement')
  if (
    r.imports.filter((e) => e.to === file).length !== 1 ||
    !declarations(r.source).some(
      (d) =>
        d.kind === 'instance' &&
        d.name === name &&
        d.template === component &&
        d.parent?.kind === 'floor',
    )
  )
    throw Error('Choose a floor fragment imported once')
  return next
}
