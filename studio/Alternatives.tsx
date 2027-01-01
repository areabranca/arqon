import { Quality } from './Quality'
import { useState, useLayoutEffect, useRef } from 'react'
import { assess, record, type Action, type Briefing } from '../sdk/briefing.js'
import type { Model, Result } from '../sdk/model.js'
import { t } from '../web/locale'
import demo from '../examples/briefing.json?raw'
type Props = {
  compile: (s: string) => Result
  show: (m: Model | null) => void
  close: () => void
  sample: boolean
}
type Data = Awaited<ReturnType<typeof assess>> & { input: Briefing }
function download(name: string, value: unknown) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }),
  )
  a.download = name + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
const actionName = (type: Action['type']) =>
  type === 'present'
    ? t('Presented', 'Apresentada')
    : type === 'approve'
      ? t('Approved', 'Aprovada')
      : t('Rejected', 'Rejeitada')
export function Alternatives({ compile, show, close, sample }: Props) {
  const [data, setData] = useState<Data>(),
    [selected, pick] = useState(''),
    [error, fail] = useState('')
  const [actor, setActor] = useState(''),
    [reference, setReference] = useState(''),
    [busy, wait] = useState(false)
  const ticket = useRef(0)
  async function load(raw: string | File) {
    const id = ++ticket.current
    wait(true)
    fail('')
    try {
      if (typeof raw !== 'string' && raw.size > 4194304) throw Error('Maximum 4 MiB')
      const input: Briefing = JSON.parse(typeof raw === 'string' ? raw : await raw.text())
      const result = await assess(input, compile)
      if (id !== ticket.current) return
      setData({ ...result, input })
      pick(result.report.base)
      setActor('')
      setReference('')
      show(result.models.get(result.report.base)!)
    } catch (e) {
      if (id === ticket.current) fail((e as Error).message)
    } finally {
      if (id === ticket.current) wait(false)
    }
  }
  useLayoutEffect(() => {
    if (sample) void load(demo)
    return () => {
      ticket.current++
      show(null)
    }
  }, [])
  const r = data?.report
  const option = r?.options.find((o) => o.id === selected)
  const presentation = r?.presentations[selected]
  async function log(type: Action['type']) {
    if (!data || !r || !option || busy) return
    const id = ++ticket.current
    wait(true)
    fail('')
    try {
      const input = await record(
        data.input,
        {
          type,
          actor: actor.trim(),
          reference: reference.trim(),
          option: selected,
          at: new Date().toISOString(),
          subject: option.subject,
          previous: r.head,
          ...(type !== 'present' && presentation ? { presentation } : {}),
        },
        compile,
      )
      const next = await assess(input, compile)
      if (id !== ticket.current) return
      setData({ ...next, input })
      setReference('')
      download(input.project + '-' + next.report.head.slice(0, 10), input)
    } catch (e) {
      if (id === ticket.current) fail((e as Error).message)
    } finally {
      if (id === ticket.current) wait(false)
    }
  }
  return (
    <div className="review alternatives">
      <h3>Briefing · {t('Options', 'Alternativas')}</h3>
      <div className="actions">
        <button onClick={close}>{t('Back', 'Voltar')}</button>
        <button disabled={busy} onClick={() => load(demo)}>
          {t('Example', 'Exemplo')}
        </button>
      </div>
      <label>
        {t('Open comparison JSON', 'Abrir comparação JSON')}
        <input
          type="file"
          accept=".json"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void load(f)
            e.target.value = ''
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {r && option && data && (
        <>
          <p>
            {r.project} · LegUp {r.latest} · {t('Approved', 'Aprovada')}{' '}
            <b data-approved>{r.approved ?? '—'}</b>
            <br />
            {t('Target reduction', 'Redução pretendida')} {r.goalM2} m² ·{' '}
            {t('Candidates', 'Candidatas')} {r.candidates.join(', ') || '—'}
          </p>
          <div className="optionList">
            {r.options.map((o) => (
              <button
                key={o.id}
                disabled={busy}
                aria-pressed={selected === o.id}
                data-option={o.id}
                onClick={() => {
                  pick(o.id)
                  show(data.models.get(o.id)!)
                  setReference('')
                  fail('')
                }}
              >
                <b>
                  {o.id} · {o.label}
                </b>
                <b>{o.area} m²</b>
                <span>
                  {o.version} ·{' '}
                  {o.eligible
                    ? t('Required checks passed', 'Obrigatórios cumpridos')
                    : t('Blocked', 'Bloqueada') + ' · ' + o.blockers.join(', ')}
                </span>
                <span>
                  {o.id === r.base
                    ? t('Base', 'Base')
                    : (o.reductionM2 > 0 ? '−' : o.reductionM2 < 0 ? '+' : '') +
                      Math.abs(o.reductionM2) +
                      ' m²'}
                </span>
              </button>
            ))}
          </div>
          <h4>
            {option.label} · {option.version}
          </h4>
          <p>
            {t('Listed walls', 'Paredes medidas')} {option.listedWallM3 ?? '—'} m³ · Δ{' '}
            {option.wallDeltaM3 ?? '—'} m³
            <br />
            {t('Priced items', 'Artigos com preço')} {option.pricedEUR ?? '—'} € · Δ{' '}
            {option.pricedDeltaEUR ?? '—'} €<br />
            {t(
              'Partial cost only. Preview leaves source unchanged.',
              'Custo parcial. A pré-visualização mantém a fonte original.',
            )}
          </p>
          <Quality q={option.quality} />
          {!!option.roomChanges.length && (
            <details open>
              <summary>{t('Room changes', 'Diferenças por compartimento')} · m²</summary>
              {option.roomChanges.map((v) => (
                <div key={v.target} className="roomDiff">
                  <span>{v.target}</span>
                  <b>
                    {v.before ?? '—'} → {v.after ?? '—'}
                  </b>
                  <span>
                    {v.delta > 0 ? '+' : ''}
                    {v.delta}
                  </span>
                </div>
              ))}
            </details>
          )}
          <details open>
            <summary>{t('Requirements', 'Requisitos')}</summary>
            {option.checks.map((c) => (
              <p key={c.id} data-check={c.id} data-result={c.status}>
                <b>
                  {c.status === 'unknown'
                    ? t('Review', 'Por avaliar')
                    : c.status === 'fail'
                      ? t('Failed', 'Falha')
                      : t('Met', 'Cumpre')}
                </b>{' '}
                · {c.label}
                {c.value !== null && c.metric !== 'exists' && ' · ' + c.value}
                {c.priority === 'preference' && t(' · preference', ' · preferência')}
              </p>
            ))}
          </details>
          <button onClick={() => download(r.project + '-report', r)}>
            {t('Export comparison', 'Exportar comparação')}
          </button>
          <details className="decisions">
            <summary>
              {t('Presentations and decisions', 'Apresentações e decisões')} · {r.history.length}
            </summary>
            {r.history.map((e) => (
              <p key={e.id}>
                {e.at.slice(0, 10)} · {e.option} · {actionName(e.type)} · {e.actor} · {e.reference}
              </p>
            ))}
            <p>
              {t(
                'Save the downloaded case to retain the history. No remote writes.',
                'Guarde o JSON descarregado para preservar o histórico. Sem envio ao LegUp.',
              )}
            </p>
            <label>
              {t('Recorded by', 'Responsável')}
              <input maxLength={120} value={actor} onChange={(e) => setActor(e.target.value)} />
            </label>
            <label>
              {t('Meeting or evidence reference', 'Referência da reunião ou decisão')}
              <input
                maxLength={180}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </label>
            <button
              data-event="present"
              disabled={busy || !actor.trim() || !reference.trim()}
              onClick={() => log('present')}
            >
              {t('Record presentation', 'Registar apresentação')} · {selected}
            </button>
            {presentation && (
              <div className="actions">
                {(['reject', 'approve'] as const).map((type) => (
                  <button
                    key={type}
                    data-event={type}
                    disabled={
                      busy ||
                      !actor.trim() ||
                      !reference.trim() ||
                      (type === 'approve' && !option.eligible)
                    }
                    onClick={() => log(type)}
                  >
                    {type === 'approve'
                      ? t('Record approval', 'Registar aprovação')
                      : t('Record rejection', 'Registar rejeição')}
                  </button>
                ))}
              </div>
            )}
          </details>
          <button onClick={() => download(r.project + '-case', data.input)}>
            {t('Save case and models', 'Guardar histórico e modelos')}
          </button>
        </>
      )}
    </div>
  )
}
