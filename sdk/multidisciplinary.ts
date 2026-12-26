import { wallContinuity } from './storey.js'
import { findClashes, suggestElevation } from './coordination.js'
import { interiorSchedule } from './interior.js'
import { installationSchedule } from './installation.js'
import { screenCircuits } from './circuits.js'
import { assembleProject, compileProject, type ProjectFiles } from './modules.js'
import { inspectTeam, compareTeam } from './ownership.js'
import { review, revision, type ChangeRequest } from './review.js'
import type { Model, Result } from './model.js'

type Compiler = (s: string) => Result
export async function coordinateTeam(p: ProjectFiles, compile: Compiler) {
  const { result, source } = compileProject(p, compile)
  if (!result.success) throw Error('Fix the project before coordination')
  const team = await inspectTeam(p, compile)
  const byKey = new Map(team.records.map((r) => [r.key, r]))
  function contact(key: string) {
    const row = byKey.get(key)
    if (!row) return []
    const def = row.template ? byKey.get('component:' + row.template) : null
    return [row, ...(def ? [def] : [])].map((r) => ({
      key: r.key,
      file: r.file,
      line: r.line,
      owner: r.owner,
      discipline: team.files.find((f) => f.file === r.file)!.discipline,
    }))
  }
  function contacts(keys: string[]) {
    return [...new Map(keys.flatMap(contact).map((r) => [r.key, r])).values()]
  }
  const model = result.model
  const walls = new Map(
    model.floors.flatMap((f) =>
      f.walls.map(
        (w) =>
          [
            f.name + '.' + w.id,
            [f.name + '.' + w.id, ...w.sides.map((s) => f.name + '.' + s.split('.')[0])],
          ] as const,
      ),
    ),
  )
  const pairs = wallContinuity(model)
  const alignment = pairs.flatMap((pair) =>
    pair.walls.flatMap((w) => {
      const gaps = w.intervals.filter((i) => i.gapMm !== pair.clearanceMm)
      if (!w.unmatchedMm && !gaps.length) return []
      const keys = [w.key, ...w.intervals.map((i) => i.key)]
      return [
        {
          target: w.key,
          lower: pair.lower,
          upper: pair.upper,
          unmatchedMm: w.unmatchedMm,
          gaps,
          contacts: contacts(keys.flatMap((k) => walls.get(k) ?? [])),
        },
      ]
    }),
  )
  const clashes = findClashes(model).map((c) => ({
    ...c,
    contacts: contacts([c.structure, c.service]),
    suggestedElevation: suggestElevation(model, c.service),
  }))
  const checks = buildingChecks(model).map((r) => ({
    ...r,
    contacts: contacts([r.target, ...r.related]),
  }))
  const disciplines = [...new Set(team.files.map((f) => f.discipline))]
    .map((discipline) => {
      const relevant = (r: { contacts: { discipline: string }[] }) =>
        r.contacts.some((c) => c.discipline === discipline)
      return {
        discipline,
        alignment: alignment.filter(relevant),
        clashes: clashes.filter(relevant),
        checks: checks.filter(relevant),
      }
    })
    .filter((d) => d.alignment.length + d.clashes.length + d.checks.length > 0)
  return { revision: await revision(source), pairs, alignment, clashes, checks, disciplines }
}
export async function previewParts(
  project: ProjectFiles,
  request: ChangeRequest,
  compile: Compiler,
) {
  const assembled = assembleProject(project)
  const reviewed = await review(assembled.source, request, compile)
  if (!reviewed.success) throw Error(reviewed.diagnostics[0]?.message ?? 'Invalid proposal')
  const files = { ...project.files }
  const occurrences = new Map<string, number>()
  for (const at of assembled.locations) {
    const id = at.file + ':' + at.line
    occurrences.set(id, (occurrences.get(id) ?? 0) + 1)
  }
  const edits = reviewed.edits.map((e) => {
    const prefix = assembled.source.slice(0, e.start)
    const n = prefix.split('\n').length - 1
    const { file, line } = assembled.locations[n]!
    const lines = files[file]!.split('\n')
    const index = lines.slice(0, line - 1).reduce((a, l) => a + l.length + 1, 0)
    const left = e.start - prefix.lastIndexOf('\n') - 1
    const before = assembled.source.slice(e.start, e.end)
    if (
      occurrences.get(file + ':' + line) !== 1 ||
      lines[line - 1]!.replace(/\r$/, '') !== assembled.source.split('\n')[n] ||
      /[\n\r]/.test(before + e.text)
    )
      throw Error('Edit shared or expanded parameters at their definition')
    return {
      file,
      line,
      start: index + left,
      end: index + left + before.length,
      before,
      text: e.text,
    }
  })
  for (const e of [...edits].sort((a, b) => b.start - a.start)) {
    const raw = files[e.file]!
    files[e.file] = raw.slice(0, e.start) + e.text + raw.slice(e.end)
  }
  const next = { entry: project.entry, files }
  if (assembleProject(next).source !== reviewed.source) throw Error('Source mapping mismatch')
  const impact = compareTeam(await inspectTeam(project, compile), await inspectTeam(next, compile))
  return { request, edits, impact, next, coordination: await coordinateTeam(next, compile) }
}

export function buildingChecks(model: Model) {
  return [
    ...interiorSchedule(model).ceilings.flatMap((c) =>
      ['crossing', 'hidden', 'openings'].flatMap((k) =>
        c[k as 'crossing' | 'hidden' | 'openings'].map((id) => ({
          target: c.element,
          kind: 'ceiling.' + k,
          related: [id],
        })),
      ),
    ),
    ...installationSchedule(model).unrouted.map((r) => ({
      target: r.element,
      kind: 'unrouted.' + r.system,
      related: [] as string[],
    })),
    ...screenCircuits(model)
      .findings.filter((r) => r.status !== 'pass')
      .map((r) => ({
        target: r.target,
        kind: 'circuit.' + r.status + ' · ' + r.check,
        related: r.elements,
      })),
  ]
}
