// Read-only adapter for existing LegUp revisions. No HTTP, version creation or task mutation.
import { readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual as same } from 'node:util'
import { compile, revision, reviewChanges } from '../dist/sdk/index.js'
import { compareVersions, impact, decide } from '../dist/sdk/impact.js'
const check = (condition, message) => {
  if (!condition) throw Error(message)
}
function read(path) {
  check(path && statSync(path).size <= 4194304, 'Expected input up to 4 MiB')
  return new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path))
}
const json = (path) => JSON.parse(read(path))
const code = (s) => {
  check(
    (typeof s === 'string' || Number.isSafeInteger(s)) &&
      /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(String(s)),
    'Invalid project or version identifier',
  )
  return String(s)
}
function history(path, project, from, to) {
  const input = json(path),
    normalized = input.format === 'arqon.legup.v1'
  const projectId = code(normalized ? input.project : input.project?.code)
  check(projectId === project, 'Wrong project')
  const rows = normalized ? input.revisions : input.versions
  check(
    Array.isArray(rows) && rows.length && rows.length <= 100,
    'Expected 1–100 existing LegUp versions',
  )
  const latest = code(normalized ? input.latest : input.project.currentRevision)
  const versions = new Map()
  for (const row of rows) {
    const id = code(row.id),
      source = normalized ? row.source : row.document?.arq
    const sha256 = normalized ? row.sha256 : row.document?.sha256
    check(!versions.has(id) && typeof source === 'string', 'Duplicate or invalid version')
    check(createHash('sha256').update(source).digest('hex') === sha256, 'LegUp checksum mismatch')
    versions.set(id, source)
  }
  const end = to ?? latest
  check(versions.has(latest) && versions.has(from) && versions.has(end), 'Unknown version')
  return { project, from, to: end, latest, before: versions.get(from), after: versions.get(end) }
}
async function run([action, file, a, b, c, d, ...extra]) {
  check(!extra.length, 'Unexpected arguments')
  if (action === 'preview' || action === 'decide') {
    const source = read(file),
      request = json(a)
    check(!c && !d, 'Unexpected arguments')
    if (action === 'decide') return decide(source, request, json(b), compile)
    check(!b, 'Unexpected arguments')
    const r = await reviewChanges(source, request)
    check(r.success, 'Proposal does not compile')
    return impact(source, r, compile)
  }
  check(
    ['compare', 'link', 'verify'].includes(action),
    'Use preview, decide, compare, link or verify',
  )
  const { before, after, ...versions } = history(file, a, b, action === 'compare' ? c : undefined)
  if (action === 'compare') {
    check(!d && versions.from !== versions.to, 'Choose two distinct existing versions')
    const result = await compareVersions(before, after, a, compile)
    return { format: 'arqon.legup.comparison.v1', versions, result }
  }
  const packet = json(c)
  check(
    same(packet, await decide(before, packet.request, packet.decision, compile)),
    'Decision differs from recomputed impact',
  )
  const result = packet.result
  check(result && result.project === a, 'Decision must include the same @legup project')
  if (action === 'link') {
    check(
      !d && versions.latest === versions.from,
      'LegUp has moved on. Review the current version.',
    )
    return {
      format: 'arqon.legup.link.v1',
      project: a,
      baseVersion: b,
      expectedRevision: result.proposal,
      packet,
    }
  }
  check(versions.latest !== versions.from, 'Waiting for the automatic LegUp version')
  check(compile(after).success, 'Invalid current model')
  const current = await revision(after)
  const matches = current === result.proposal
  const evidence = d ? json(d) : []
  check(Array.isArray(evidence) && evidence.length <= result.tasks.length, 'Invalid evidence list')
  const seen = new Set()
  for (const e of evidence) {
    check(
      matches &&
        e.project === a &&
        e.version === versions.latest &&
        e.revision === current &&
        result.tasks.some((t) => t.key === e.key) &&
        !seen.has(e.key) &&
        [e.reviewer, e.reference].every(
          (v) => typeof v === 'string' && v.trim() && v.length <= 256,
        ),
      'Stale, unknown or incomplete evidence',
    )
    seen.add(e.key)
  }
  return {
    format: 'arqon.legup.verification.v1',
    versions,
    current,
    expected: result.proposal,
    status: matches ? 'model-matched' : 'review-required',
    tasks: result.tasks.map((t) => ({
      key: t.key,
      target: t.target,
      role: t.role,
      status: !matches ? 'recheck' : seen.has(t.key) ? 'evidence-recorded' : 'pending',
      evidence: evidence.find((e) => e.key === t.key) ?? null,
    })),
  }
}
try {
  console.log(JSON.stringify(await run(process.argv.slice(2)), null, 2))
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
