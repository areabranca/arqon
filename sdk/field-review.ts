import { revision } from './review.js'
import {feiraPack} from './feira.js'
import {readMunicipal} from './municipal.js'
import { readSurvey, reconcile, type SurveyReport } from './survey.js'
import { readParcel } from './planning.js'
import { editionMatches, date } from './evidence.js'
export type Decision = {
  assessmentDigest?: string
  role: 'surveyor' | 'architect'
  reviewer: string
  decision: 'approve' | 'return' | 'note'
  reason: string
  day: string
}
type Entry = Decision & { basis: string; previous: string }
const tag = /^[ \t]*\/\/[ \t]*@fieldReview\b([^\n]*)(?:\n|$)/gm
function validate(d: Entry) {
  if (
    !d ||
    !['surveyor', 'architect'].includes(d.role) ||
    !['approve', 'return', 'note'].includes(d.decision) ||
    !date(d.day) ||
    ![d.reviewer, d.reason].every(
      (x) => typeof x === 'string' && x.trim() && x.length <= 500 && !/[\r\n]/.test(x),
    ) ||
    ![d.basis, d.previous].every((x) => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x)) ||
    ('assessmentDigest' in d &&
      (d.decision !== 'approve' ||
        typeof d.assessmentDigest !== 'string' ||
        !/^[a-f0-9]{64}$/.test(d.assessmentDigest))) ||
    Object.keys(d).length !== ('assessmentDigest' in d ? 8 : 7)
  )
    throw Error('Invalid field decision.')
}
export async function fieldReview(source: string) {
  const normalized = source.replace(/\r\n?/g, '\n')
  const basis = await revision(
    feiraPack.id +
      '@' +
      feiraPack.version +
      '\n' +
      normalized.replace(tag, '').replace(/\n?$/, '\n'),
  )
  const survey = readSurvey(source),
    parcel = readParcel(source),
    pdm = readMunicipal(source)
  const r = survey && parcel ? reconcile(parcel, survey) : null
  const blocked: string[] = []
  if (survey?.record) {
    const { digest, ...record } = survey.record
    if (!digest || digest !== (await revision(JSON.stringify({ ...survey, record }))))
      blocked.push('Imported evidence changed. Reimport files.')
  }
  if (!r || !survey || survey.mode !== 'documented') blocked.push('Documented survey required.')
  if (!editionMatches(survey?.record)) blocked.push('Check the plan publication and municipality.')
  if (
    !(['boundary', 'controls', 'zones'] as const).every((k) =>
      survey?.record?.files.some((f) => f.kind === k),
    )
  )
    blocked.push('Three source fingerprints required.')
  if (!r?.proposedZone) blocked.push('Resolve survey and zoning flags.')
  if (pdm && (pdm.pack!==feiraPack.id || pdm.mode !== 'documented' || pdm.zone !== r?.proposedZone))
    blocked.push('Reconcile the PDM declaration.')
  const history: (Entry & { current: boolean })[] = []
  let previous = '0'.repeat(64),
    surveyor = '',
    architect = '',
    returned = false
  for (const m of normalized.matchAll(tag)) {
    const e: Entry = JSON.parse(m[1]!)
    validate(e)
    if (history.length && e.day < history.at(-1)!.day)
      throw Error('Decision dates must be chronological.')
    if (e.previous !== previous) throw Error('Field review chain mismatch.')
    previous = await revision(JSON.stringify(e))
    const current = e.basis === basis
    history.push({ ...e, current })
    if (!current || e.decision === 'note') continue
    if (e.decision === 'return') {
      surveyor = ''
      architect = ''
      returned = true
      continue
    }
    if (blocked.length || e.day < survey!.record!.acquired)
      throw Error('Ineligible evidence approval.')
    const who = e.reviewer.trim().toLowerCase()
    if (e.role === 'surveyor') {
      surveyor = who
      architect = ''
      returned = false
    } else {
      if (!surveyor || who === surveyor)
        throw Error('A different architect must review after the surveyor.')
      architect = who
    }
  }
  return {
    basis,
    previous,
    history,
    blocked,
    status: returned
      ? 'returned'
      : blocked.length
        ? 'blocked'
        : architect
          ? 'reviewed'
          : surveyor
            ? 'awaiting architect'
            : 'awaiting surveyor',
  }
}
export async function decisionEdit(source: string, d: Decision) {
  const { basis, previous, history } = await fieldReview(source)
  if (history.length && d.day < history.at(-1)!.day)
    throw Error('Decision dates must be chronological.')
  const entry: Entry = { ...d, basis, previous }
  validate(entry)
  const nl = source.includes('\r\n') ? '\r\n' : '\n'
  const text = (source.endsWith('\n') ? '' : nl) + '// @fieldReview ' + JSON.stringify(entry) + nl
  if (new TextEncoder().encode(source + text).length > 262144) throw Error('Source exceeds 256 KiB.')
  await fieldReview(source + text)
  return { start: source.length, end: source.length, text }
}
export function reviewHTML(review: Awaited<ReturnType<typeof fieldReview>>, r?: SurveyReport) {
  const esc = (v: string) =>
    v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const e = r?.evidence.record
  const titles: Record<string, string> = {
    returned: 'Devolvido',
    blocked: 'Bloqueado',
    reviewed: 'Revisto',
    'awaiting architect': 'Aguarda arquiteto',
    'awaiting surveyor': 'Aguarda topógrafo',
  }
  return `<section style="overflow-wrap:anywhere"><h2>Revisão técnica · ${titles[review.status]}</h2>
 <p>Declarações locais sem assinatura digital ou verificação de identidade. Sem aprovação municipal.</p>
 ${
   e
     ? `<p>Recolha · ${e.acquired} · Município ${esc(e.authority ?? '—')} · Publicação ${e.edition ?? '—'} · DXF ${esc(e.layer ?? '—')}</p>
 ${e.files.map((f) => '<p>' + esc(f.name) + ' · SHA-256 ' + f.sha256 + '</p>').join('')}`
     : ''
 }
 ${r?.context.map((c) => '<p>CRUS ' + esc(c.id) + ' · ' + esc(c.label) + ' · ' + c.date + ' · Cadastro ' + c.cadastreM2 + ' m² · Levantamento ' + c.surveyM2 + ' m²</p>').join('') ?? ''}
 ${!editionMatches(e) ? '<p>Confirmar edição e município. Não utilizar a camada para classificar o terreno.</p>' : ''}
 ${r?.provisions.map((p) => '<p>Referência para conferência · ' + p.code + ' · ' + p.name + ' · Art. ' + p.article + ' · índice ' + p.far + ' · pisos ' + p.storeys + '</p>').join('') ?? ''}
 <p>Base SHA-256 · ${review.basis}</p>
 ${review.history.map((h) => '<p>' + h.day + ' · ' + (h.current ? 'Atual' : 'Desatualizada') + ' · ' + (h.role === 'architect' ? 'Arquiteto' : 'Topógrafo') + ' · ' + esc(h.reviewer) + ' · ' + { note: 'Nota', approve: 'Aceite', return: 'Devolvido' }[h.decision] + ' · ' + esc(h.reason) + '</p>').join('')}
 </section>`
}
