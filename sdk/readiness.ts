import type { XY } from './planning.js'
import { fingerprint, importField, type InputFile } from './field.js'
import { editionMatches } from './evidence.js'
import { planningReport } from './planning.js'
import { compareAssessment } from './validation.js'
import { decisionEdit, type Decision } from './field-review.js'
import type { Result } from './model.js'

const roles = ['boundary', 'controls', 'zones'] as const
export type Originals = Partial<Record<(typeof roles)[number], InputFile>>
export type ReadinessInput = { files: Originals; assessment?: unknown }
type Compiler = (s: string) => Result

// Different JS engines vary by sub-nanometres in inverse trigonometric projection.
// Only projected coordinates get numerical slack. Source bytes and IDs stay exact.
function sameXY(a: XY, b: XY) {
  return Math.abs(a[0] - b[0]) <= 1e-8 && Math.abs(a[1] - b[1]) <= 1e-8
}
function sameItems<T>(a: T[], b: T[], same: (x: T, y: T) => boolean) {
  return a.length === b.length && a.every((x, i) => same(x, b[i]!))
}
function sameRing(a: XY[], b: XY[]) {
  return sameItems(a, b, sameXY)
}

// Deliberately omit coordinates, file names, reference text and the decision journal.
export async function checkReadiness(
  source: string,
  compile: Compiler,
  { files, assessment }: ReadinessInput,
) {
  const plan = await planningReport(source, compile)
  const review = plan.fieldReview,
    s = plan.survey
  if (!s || !review) throw Error('A georeferenced survey is required.')
  const ev = s.evidence,
    record = ev.record
  const verified = await Promise.all(
    roles.map(async (kind) => {
      const original = files[kind],
        entry = record?.files.find((x) => x.kind === kind)
      if (original && original.bytes.length > 1048576) throw Error('Original exceeds 1 MiB.')
      const hash = original ? await fingerprint(original) : null
      return {
        kind,
        sha256: hash,
        status: !entry
          ? 'unrecorded'
          : !original
            ? 'missing'
            : hash === entry.sha256
              ? 'match'
              : 'changed',
      }
    }),
  )
  let replay = false
  if (record && verified.every((f) => f.status === 'match')) {
    const input = (kind: (typeof roles)[number]) => ({
      name: record.files.find((f) => f.kind === kind)!.name,
      bytes: files[kind]!.bytes,
    })
    try {
      const restored = await importField(
        { boundary: input('boundary'), controls: input('controls'), zones: input('zones') },
        {
          mode: ev.mode,
          reference: ev.reference,
          positionToleranceM: ev.positionToleranceM,
          areaToleranceM2: ev.areaToleranceM2,
          ...(ev.zoneReference ? { zoneReference: ev.zoneReference } : {}),
        },
        {
          acquired: record.acquired,
          ...(record.layer ? { layer: record.layer } : {}),
          ...(record.edition ? { edition: record.edition } : {}),
          ...(record.authority ? { authority: record.authority } : {}),
        },
      )
      replay =
        sameRing(restored.boundary, ev.boundary) &&
        sameItems(
          restored.controls,
          ev.controls,
          (a, b) =>
            a.id === b.id &&
            a.local[0] === b.local[0] &&
            a.local[1] === b.local[1] &&
            sameXY(a.observed, b.observed),
        ) &&
        sameItems(
          restored.zones,
          ev.zones,
          (a, b) => a.code === b.code && sameRing(a.ring, b.ring),
        ) &&
        sameItems(
          restored.record!.context,
          record.context,
          (a, b) =>
            a.id === b.id && a.date === b.date && a.label === b.label && sameRing(a.ring, b.ring),
        ) &&
        restored.record!.edition === record.edition &&
        restored.record!.authority === record.authority
    } catch {
      replay = false
    }
  }
  const result = assessment === undefined ? null : await compareAssessment(plan, review, assessment)
  const professional = result?.kind === 'professional' && !!record && result.day >= record.acquired
  const checks = [
    {
      id: 'originals',
      ok: verified.every((f) => f.status === 'match'),
      label: 'Three matching originals',
      pt: 'Três originais conferidos',
    },
    {
      id: 'replay',
      ok: replay,
      label: 'Reimport reproduces stored geometry',
      pt: 'Geometria reproduzida na importação',
    },
    {
      id: 'documented',
      ok: ev.mode === 'documented',
      label: 'Documented survey',
      pt: 'Levantamento documentado',
    },
    {
      id: 'edition',
      ok: editionMatches(record),
      label: 'Feira plan edition matches',
      pt: 'Edição do PDM de Feira compatível',
    },
    {
      id: 'survey',
      ok:
        s.positionWithin &&
        s.areaWithin &&
        s.controls.length >= 2 &&
        s.controls.every((c) => c.within),
      label: 'Boundary and control checks',
      pt: 'Limites e pontos de controlo',
    },
    {
      id: 'zone',
      ok: !!s.proposedZone && !review.blocked.length,
      label: 'Consistent zoning and declarations',
      pt: 'Enquadramento e declarações coerentes',
    },
    {
      id: 'comparison',
      ok: result?.status === 'agreement',
      label: 'Complete comparison in tolerance',
      pt: 'Comparação completa dentro das tolerâncias',
    },
    {
      id: 'professional',
      ok: professional,
      label: 'Dated professional assessment',
      pt: 'Avaliação profissional datada',
    },
  ]
  const eligible = checks.every((c) => c.ok)
  // Only the latest uninterrupted sequence counts. A return resets both decisions.
  const decisions = review.history.filter((e) => e.current && e.decision !== 'note')
  const latest = decisions.at(-1)
  const surveyor =
    latest?.role === 'architect' && latest.decision === 'approve' ? decisions.at(-2) : latest
  const bound = (entry: typeof latest, role: Decision['role']) =>
    !!result &&
    entry?.decision === 'approve' &&
    entry.role === role &&
    entry.assessmentDigest === result.assessmentDigest &&
    entry.day >= result.day
  const first = bound(surveyor, 'surveyor')
  const second = first && bound(latest, 'architect') && review.status === 'reviewed'
  checks.push(
    {
      id: 'surveyor',
      ok: first,
      label: 'Surveyor accepted this assessment',
      pt: 'Avaliação aceite pelo topógrafo',
    },
    {
      id: 'architect',
      ok: second,
      label: 'Architect accepted after surveyor',
      pt: 'Aceitação posterior pelo arquiteto',
    },
  )
  const status = !eligible
    ? 'blocked'
    : !first
      ? 'awaiting-surveyor'
      : !second
        ? 'awaiting-architect'
        : 'record-complete'
  return {
    format: 'arqon.readiness/1',
    status,
    basis: review.basis,
    revision: plan.revision,
    reviewStatus: review.status,
    mode: ev.mode,
    files: verified,
    checks,
    comparison: result
      ? {
          kind: result.kind,
          day: result.day,
          digest: result.assessmentDigest,
          agreed: result.agreed,
          differences: result.differences,
          missing: result.missing,
        }
      : null,
    externalVerificationRequired: true as const,
  }
}
export type Readiness = Awaited<ReturnType<typeof checkReadiness>>
export async function acceptanceEdit(
  source: string,
  compile: Compiler,
  input: ReadinessInput,
  d: Omit<Decision, 'decision' | 'assessmentDigest'>,
) {
  const r = await checkReadiness(source, compile, input)
  if (!r.comparison || r.status !== 'awaiting-' + d.role || d.day < r.comparison.day)
    throw Error('Evidence, assessment date or review order prevents acceptance.')
  return decisionEdit(source, { ...d, decision: 'approve', assessmentDigest: r.comparison.digest })
}
export function readinessHTML(r: Readiness) {
  const escape = (v: unknown) =>
    String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const text: Record<string, string> = {
    blocked: 'Bloqueado',
    'awaiting-surveyor': 'Aguarda topógrafo',
    'awaiting-architect': 'Aguarda arquiteto',
    'record-complete': 'Registos completos',
  }
  return `<!doctype html><html lang="pt"><meta charset="utf-8"><title>Arqon · Evidência de campo</title>
 <style>body{font:16px system-ui;color:#203341;max-width:760px;margin:36px auto;padding:16px;overflow-wrap:anywhere}h1,.ok{color:#006454}div{display:flex;justify-content:space-between;border-top:1px solid #d5e0dc;padding:10px 0;gap:12px}b{color:#9e3b18}small{display:block;margin:10px 0}strong{letter-spacing:.07em}</style>
 <strong>ARQON / 1.0.0-rc.18.8.1 · ${r.mode === 'simulation' ? 'SIMULAÇÃO' : 'DADOS DECLARADOS'}</strong>
 <p><a href="https://areabranca.pt">by Areabranca</a></p>
 <h1>Evidência de campo · ${text[r.status]}</h1>
 <p>${r.comparison ? (r.comparison.kind === 'gis' ? 'Cálculo SIG' : 'Avaliação profissional declarada') + ' · ' + escape(r.comparison.agreed) + ' concordantes · ' + escape(r.comparison.differences) + ' divergências · ' + escape(r.comparison.missing) + ' em falta' : 'Sem avaliação'}</p>
 ${r.checks.map((c) => '<div>' + escape(c.pt) + (c.ok ? '<b class="ok">OK</b>' : '<b>Pendente</b>') + '</div>').join('')}
 <p>As verificações são locais. A identidade e as habilitações dos intervenientes, os documentos e o enquadramento municipal exigem confirmação externa. Este relatório não constitui aprovação.</p>
 <small>Revisão SHA-256 · ${escape(r.revision)}</small><small>Avaliação · ${escape(r.comparison?.digest ?? '—')}</small>
 ${r.files.map((f) => '<small>' + escape(f.kind) + ' · ' + escape(f.status) + ' · ' + escape(f.sha256 ?? '—') + '</small>').join('')}</html>`
}
