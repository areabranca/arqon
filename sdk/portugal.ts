import type { Model, Result } from './model.js'
import type { EditOperation } from './review.js'
import { revision } from './review.js'
import { roomTarget } from './room-edit.js'

export const portugalPack = Object.freeze({
  id: 'PT.DL163.dwelling',
  version: '0.1.0',
  country: 'PT',
  scope: 'new-dwelling',
  instrument: 'Decreto-Lei n.º 163/2006, de 8 de agosto · Anexo',
  effectiveFrom: '2007-02-08',
  checkedOn: '2026-12-24',
  source: 'https://diariodarepublica.pt/dr/legislacao-consolidada/decreto-lei/2006-108253479',
  original: 'https://diariodarepublica.pt/dr/detalhe/decreto-lei/163-2006-538624',
})
export type PTContext = { country: string; municipality: string; scope: string }
export type PTRecord = { target: string; reference?: string; lossMm?: number } & (
  | { kind: 'corridor'; across: 'width' | 'depth'; lateralDoors?: boolean }
  | { kind: 'single-door'; headLossMm?: number }
  | { kind: 'review' }
)
export type PTStatus = 'pass' | 'fail' | 'missing' | 'review'
export interface Finding {
  target: string
  clause: string
  check: string
  status: PTStatus
  reason: string
  nominalMm?: number
  clearMm?: number
  minimumMm?: number
  reference?: string
  proposal?: EditOperation
}
type Entry = PTContext | PTRecord
function validate(v: unknown): Entry {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('Expected an object')
  const o = v as Record<string, unknown>
  function only(keys: string[]) {
    if (Object.keys(o).some((k) => !keys.includes(k))) throw Error('Unknown evidence field')
  }
  if ('country' in o) {
    only(['country', 'municipality', 'scope'])
    if ([o.country, o.municipality, o.scope].some((x) => typeof x !== 'string'))
      throw Error('Expected country, municipality and scope strings')
  } else {
    if (typeof o.target !== 'string' || !/^\w+\.\w+$/.test(o.target))
      throw Error('Expected Floor.Element')
    if (o.kind === 'corridor') {
      only(['target', 'kind', 'reference', 'lossMm', 'across', 'lateralDoors'])
      if (!['width', 'depth'].includes(String(o.across)) || typeof o.across !== 'string')
        throw Error('Expected across width or depth')
      if ('lateralDoors' in o && typeof o.lateralDoors !== 'boolean')
        throw Error('Expected a boolean for lateralDoors')
    } else if (o.kind === 'single-door')
      only(['target', 'kind', 'reference', 'lossMm', 'headLossMm'])
    else if (o.kind === 'review') only(['target', 'kind', 'reference'])
    else throw Error('Expected corridor, single-door or review')
    if ('reference' in o && typeof o.reference !== 'string')
      throw Error('Expected an evidence reference')
    for (const k of ['lossMm', 'headLossMm'])
      if (k in o && (!Number.isSafeInteger(o[k]) || Number(o[k]) < 0))
        throw Error('Losses must be nonnegative whole millimetres')
  }
  return v as Entry
}
const annotations = /^[ \t]*\/\/[ \t]*@pt\b([^\r\n]*)/gm
export function readPT(source: string) {
  let context: PTContext | undefined
  const records: PTRecord[] = []
  const seen = new Set<string>()
  for (const m of source.matchAll(annotations)) {
    try {
      const e = validate(JSON.parse(m[1]!))
      const key = 'target' in e ? e.target : '@context'
      if (seen.has(key)) throw Error('Duplicate ' + key)
      seen.add(key)
      if ('target' in e) records.push(e)
      else context = e
    } catch (err) {
      throw Error(
        'PT line ' + source.slice(0, m.index).split('\n').length + ' · ' + (err as Error).message,
      )
    }
  }
  return { context, records }
}
export function evidenceEdit(source: string, entry: Entry) {
  const value = validate(entry)
  const key = 'target' in value ? value.target : undefined
  readPT(source)
  const line = '// @pt ' + JSON.stringify(value)
  for (const m of source.matchAll(annotations)) {
    if (JSON.parse(m[1]!).target === key)
      return { start: m.index, end: m.index + m[0].length, text: line }
  }
  const nl = source.includes('\r\n') ? '\r\n' : '\n'
  return {
    start: source.length,
    end: source.length,
    text: (source.endsWith('\n') ? '' : nl) + line + nl,
  }
}
export function screenPortugal(source: string, model: Model) {
  const { context, records } = readPT(source)
  const findings: Finding[] = []
  const add = (target: string, clause: string, check: string, status: PTStatus, reason: string) =>
    findings.push({ target, clause, check, status, reason })
  const municipality = context?.municipality.trim()
  if (!context || context.country !== 'PT' || context.scope !== 'new-dwelling') {
    add(
      model.building,
      'Art. 2.º',
      'Scope',
      context ? 'review' : 'missing',
      context
        ? 'This pilot covers new Portuguese dwellings only.'
        : 'Declare the country and project scope.',
    )
  } else {
    const doors = model.floors.flatMap((f) =>
      f.walls.flatMap((w) =>
        w.openings
          .filter((o) => o.kind === 'door')
          .map((o) => ({ target: f.name + '.' + o.id, o })),
      ),
    )
    for (const { target } of doors)
      if (!records.some((r) => r.target === target))
        add(
          target,
          '3.3.8',
          'Door scope',
          'missing',
          'Identify the opening and supply its clear passage evidence.',
        )
    if (!doors.length) add(model.building, '3.3.8', 'Doors', 'missing', 'No door openings found.')
    if (!records.some((r) => r.kind === 'corridor'))
      add(
        model.building,
        '3.3.2',
        'Circulation',
        'missing',
        'Identify circulation segments or have the designer confirm their absence.',
      )
    for (const r of records) {
      const { target } = r
      const door = doors.find((d) => d.target === target)?.o
      const floor = model.floors.find((f) => target.startsWith(f.name + '.'))
      const room = floor?.rooms.find((a) => floor.name + '.' + a.name === target)
      if (r.kind === 'review') {
        add(
          target,
          '3.3',
          'Applicability',
          'review',
          r.reference || 'Review use, exceptions and applicability.',
        )
        continue
      }
      if ((r.kind === 'corridor' && !room) || (r.kind === 'single-door' && !door)) {
        add(
          target,
          '3.3',
          'Evidence target',
          'missing',
          'Target absent or of the wrong kind. Check the source ID.',
        )
        continue
      }
      function dimension(
        check: string,
        clause: string,
        field: 'width' | 'height' | 'depth',
        nominal: number,
        loss: number | undefined,
        minimum: number,
        exception?: { length: number; lateral?: boolean },
      ) {
        const gross = Math.round(nominal * 1000)
        const base = {
          target,
          clause,
          check,
          nominalMm: gross,
          minimumMm: minimum,
          reference: r.reference ?? '',
        }
        if (!r.reference?.trim() || loss === undefined || loss >= gross) {
          findings.push({
            ...base,
            status: 'missing',
            reason: 'Supply a detail reference and a valid deduction from the nominal dimension.',
          })
          return
        }
        const clearMm = gross - loss
        if (exception && exception.length <= 1500 && exception.lateral === false && clearMm < 900) {
          minimum = 900
          base.minimumMm = 900
        }
        if (
          exception &&
          clearMm >= 900 &&
          clearMm < 1100 &&
          exception.length <= 1500 &&
          exception.lateral !== true
        ) {
          if (exception.lateral === undefined) {
            findings.push({
              ...base,
              clearMm,
              status: 'missing',
              reason: 'Confirm whether this short segment gives lateral access to room doors.',
            })
            return
          }
          findings.push({
            ...base,
            minimumMm: 900,
            clearMm,
            status: 'pass',
            reason:
              'Short segment exception · ' + exception.length + ' mm with no lateral room doors.',
          })
          return
        }
        if (clearMm >= minimum) {
          findings.push({
            ...base,
            clearMm,
            status: 'pass',
            reason: 'Meets this dimension under the declared assumptions.',
          })
          return
        }
        const value = (minimum + loss) / 1000
        const proposal: EditOperation =
          r.kind === 'corridor'
            ? { kind: 'room', target, changes: { [field]: value } }
            : { kind: 'opening', target, changes: { [field]: value } }
        findings.push({
          ...base,
          clearMm,
          status: 'fail',
          proposal,
          reason:
            'Short by ' + (minimum - clearMm) + ' mm. Recheck adjacent geometry and deductions.',
        })
      }
      if (r.kind === 'single-door' && door) {
        dimension('Clear width', '3.3.8 / 4.9.1', 'width', door.width, r.lossMm, 770)
        dimension('Clear height', '3.3.8 / 4.9.2', 'height', door.height, r.headLossMm, 2000)
      } else if (r.kind === 'corridor' && room && floor) {
        if (!roomTarget(source, model, target)) {
          add(
            target,
            '3.3.2',
            'Corridor',
            'review',
            'Only rectangular, constant-width segments are supported.',
          )
          continue
        }
        const side = r.across === 'width' ? ['east', 'west'] : ['north', 'south']
        const detected = floor.walls.some(
          (w) =>
            w.sides.some((s) => side.some((d) => s === room.name + '.' + d)) &&
            w.openings.some((o) => o.kind === 'door'),
        )
        const length = Math.round(room[r.across === 'width' ? 'depth' : 'width'] * 1000)
        dimension('Clear corridor', '3.3.2', r.across, room[r.across], r.lossMm, 1100, {
          length,
          ...(detected
            ? { lateral: true }
            : r.lateralDoors === undefined
              ? {}
              : { lateral: r.lateralDoors }),
        })
      }
    }
  }
  add(
    model.building,
    'Local',
    'Municipality',
    municipality ? 'review' : 'missing',
    municipality
      ? municipality + ' · municipal rules and planning constraints have not been evaluated.'
      : 'Record the municipality and check local requirements.',
  )
  add(
    model.building,
    'Art. 3.º / Annex',
    'Professional review',
    'review',
    'Confirm applicable law, exceptions, full route coverage, turning space, jamb depth, door operation and all remaining licensing requirements.',
  )
  return {
    pack: portugalPack,
    building: model.building,
    context: context ?? null,
    evidence: records,
    findings,
    professionalReviewRequired: true as const,
    summary: {
      pass: findings.filter((f) => f.status === 'pass').length,
      fail: findings.filter((f) => f.status === 'fail').length,
      missing: findings.filter((f) => f.status === 'missing').length,
      review: findings.filter((f) => f.status === 'review').length,
    },
  }
}
export async function portugalReport(source: string, compile: (s: string) => Result) {
  const result = compile(source)
  if (!result.success) throw Error(result.diagnostics[0]?.message ?? 'Invalid source')
  return {
    ...screenPortugal(source, result.model),
    revision: await revision(source),
    generatedAt: new Date().toISOString(),
  }
}

/** Standalone Portuguese review sheet. All project values are rendered as text. */
export function portugalHTML(report: Awaited<ReturnType<typeof portugalReport>>) {
  const esc = (s: string) =>
    s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;')
  const names = new Map(
    Object.entries({
      'Clear width': 'Largura útil da porta',
      'Clear height': 'Altura útil da porta',
      'Clear corridor': 'Largura livre do corredor',
      'Professional review': 'Validar o projeto e a legislação aplicável',
      'Door scope': 'Identificar a porta e documentar a passagem útil',
      Municipality: 'Verificar os planos e regulamentos municipais',
      Scope: 'Confirmar o âmbito da intervenção',
      'Evidence target': 'Confirmar o elemento de referência',
      Corridor: 'Verificar a geometria do corredor',
      Circulation: 'Identificar os troços de circulação',
      Doors: 'Identificar as portas',
      Applicability: 'Confirmar a aplicação da regra',
    }),
  )
  const label = {
    pass: 'Cumpre a dimensão',
    fail: 'A corrigir',
    missing: 'Faltam dados',
    review: 'Revisão técnica',
  }
  const order = ['fail', 'missing', 'review', 'pass'] as const
  const rows = order
    .flatMap((k) =>
      report.findings
        .filter((f) => f.status === k)
        .map((f) => {
          const note =
            f.status === 'fail'
              ? 'Faltam ' + (f.minimumMm! - f.clearMm!) + ' mm'
              : f.reason.startsWith('Short segment')
                ? 'Troço curto sem acesso lateral a portas'
                : f.reason.startsWith('Confirm whether')
                  ? 'Confirmar acessos laterais'
                  : f.reason.startsWith('Supply a detail')
                    ? 'Confirmar pormenor e dedução'
                    : ''
          return (
            '<tr><td><strong>' +
            esc(f.target) +
            '</strong><small>' +
            esc(names.get(f.check) ?? f.check) +
            '</small></td><td>' +
            esc(f.clause.replace('Annex', 'Anexo')) +
            '<small>' +
            esc(f.reference || '') +
            '</small></td><td>' +
            esc(String(f.nominalMm ?? '—')) +
            '</td><td>' +
            esc(String(f.clearMm ?? '—')) +
            '</td><td>' +
            esc(String(f.minimumMm ?? '—')) +
            '</td><td class="' +
            k +
            '"><strong>' +
            label[k] +
            '</strong><small>' +
            esc(note) +
            '</small></td></tr>'
          )
        }),
    )
    .join('')
  return `<!DOCTYPE html><html lang="pt-PT"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Arqon · ${esc(report.building)}</title>
 <style>@page{size:A4;margin:14mm}*{box-sizing:border-box}body{max-width:980px;margin:4% auto;padding:0 3%;font:14px/1.5 system-ui;color:#183541}header{border-top:5px solid #097664;padding-top:15px;display:flex;justify-content:space-between;color:#086958}h1{font-size:26px;margin:24px 0 0;letter-spacing:-.7px}p{margin:5px 0 18px}section{display:flex;gap:14px;margin:22px 0;flex-wrap:wrap}section div{flex:1;background:#f3f6f6;border-radius:6px;padding:12px;min-width:120px}b{font-size:23px;display:block}main{overflow:auto}table{border-collapse:collapse;font-size:13px;width:100%;text-align:left}th,td{padding:10px 6px;border-bottom:1px solid #d5dfe0;overflow-wrap:anywhere}tr{break-inside:avoid}th{background:#e8f1ef}small{display:block;color:#546873;overflow-wrap:anywhere}a,.pass{color:#087562}.fail{color:#a53420}.missing{color:#835600}.review{color:#3f5172}footer{margin-top:24px;break-inside:avoid}code{overflow-wrap:anywhere} @media print{body{padding:0;margin:0;font-size:10pt}table{font-size:9pt}main{overflow:visible}section{gap:4px}section div{min-width:0;padding:6px}th,td{padding:6px 4px}}</style>
 <header><strong>ARQON · PT</strong><span>Pré-verificação de acessibilidade</span></header>
 <h1>${esc(report.building)} · ${esc(report.context?.municipality || 'Município por identificar')}</h1>
 <p>${report.context?.country === 'PT' && report.context.scope === 'new-dwelling' ? 'Habitação nova · Portugal' : 'Âmbito por confirmar'} · ${esc(report.generatedAt.slice(0, 10))}</p>
 <section>${order.map((k) => '<div class="' + k + '"><b>' + esc(String(report.summary[k])) + '</b>' + label[k] + '</div>').join('')}</section>
 <main><table><thead><tr><th>Elemento</th><th>Regra / prova</th><th>Nominal</th><th>Útil</th><th>Mín.</th><th>Resultado</th></tr></thead><tbody>${rows}</tbody></table></main>
 <footer><p>Dimensões em mm. A medida útil resulta da dimensão nominal menos a dedução declarada. Confirme os pormenores, a continuidade dos percursos e as exceções aplicáveis.</p>
 <p><strong>Revisão técnica obrigatória no fluxo Arqon.</strong> Esta análise parcial não certifica a conformidade do projeto nem verifica os regulamentos municipais.</p>
 <a href="${portugalPack.source}">Decreto-Lei n.º 163/2006 · Anexo</a> · Consulta ${portugalPack.checkedOn} · PT ${esc(report.pack.version)}
 <small>Revisão SHA-256 · <code>${esc(report.revision)}</code></small></footer></html>`
}
