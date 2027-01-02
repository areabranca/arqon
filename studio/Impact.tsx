import { useState } from 'react'
import { t } from '../web/locale'
import type { impact } from '../sdk/impact'
import type { ChangeRequest } from '../sdk/review'
type Report = Awaited<ReturnType<typeof impact>>
export function Impact({
  data,
  full,
  selected,
  toggle,
  busy,
  save,
}: {
  data: Report
  full: ChangeRequest
  selected: string[]
  toggle: (id: string) => void
  busy: boolean
  save: (name: string) => void
}) {
  const [name, setName] = useState('')
  const stale = data.deliverables.filter((d) => d.status === 'stale')
  return (
    <section className="impact62">
      <h4>{t('Decision impact', 'Impacto da decisão')}</h4>
      {full.operations.length > 1 && (
        <fieldset disabled={busy}>
          <legend>{t('Include in this proposal', 'Incluir na proposta')}</legend>
          {full.operations.map((op) => (
            <label key={op.target}>
              <input
                type="checkbox"
                checked={selected.includes(op.target)}
                onChange={() => toggle(op.target)}
              />
              {op.target}
            </label>
          ))}
        </fieldset>
      )}
      {data.openings.map((o) => (
        <div key={o.target} className="difference">
          <strong>{o.target}</strong>
          {([
            ['offset', t('Offset', 'Início na parede')],
            ['width', t('Width', 'Largura')],
            ['height', t('Height', 'Altura')],
            ['sill', t('Sill', 'Peitoril')],
          ] as const).map(([field, label]) =>
            o.before[field] !== o.after[field] ? (
              <p key={field}>
                {label} · {o.before[field]} → {o.after[field]} m
              </p>
            ) : null,
          )}
          <p>
            {t('Opening', 'Vão')} {o.openingDeltaM2 > 0 ? '+' : ''}
            {o.openingDeltaM2} m² · {o.after.host} {o.hostDeltaM2 ?? '—'} m²
          </p>
          <p>{[...o.after.rooms, ...o.after.shutters, ...o.after.sills].join(' · ')}</p>
          {!!o.after.near.length && (
            <p>
              {t('Nearby electrical points', 'Pontos elétricos próximos')} ·{' '}
              {o.after.near.join(', ')}
            </p>
          )}
        </div>
      ))}
      <p>
        {t('Priced items only', 'Só artigos com preço')} · {data.pricedDeltaEUR ?? '—'} €<br />
        {t('Total cost unknown', 'Custo total por apurar')}
      </p>
      <details open>
        <summary>
          {t('Drawings to update', 'Peças a atualizar')} · {stale.length}
        </summary>
        {!data.deliverables.length && <p>{t('No drawing register', 'Sem registo de peças')}</p>}
        {data.deliverables.map((d) => (
          <p key={d.id}>
            <strong>{d.id}</strong> ·{' '}
            {d.status === 'stale'
              ? d.reasons.join(', ')
              : d.status === 'unknown'
                ? t('Unknown reference', 'Referência desconhecida')
                : t('Unaffected', 'Sem alteração')}
          </p>
        ))}
      </details>
      <details>
        <summary>
          {t('Proposed tasks', 'Tarefas propostas')} · {data.tasks.length}
        </summary>
        {data.tasks.map((a) => (
          <div key={a.key} className="difference">
            <strong>
              {a.owner ?? a.role} · {a.target}
            </strong>
            <p>{a.action}</p>
            <small>{a.references.join(', ')}</small>
          </div>
        ))}
      </details>
      <label>
        {t('Reviewer', 'Responsável pela decisão')}
        <input type="text" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <button disabled={busy || !name.trim()} onClick={() => save(name.trim())}>
        {t('Export selection · LegUp JSON', 'Exportar seleção · LegUp JSON')}
      </button>
      <small>
        {t(
          'Records the selected decisions locally. No upload or model edit.',
          'Regista a seleção localmente. Não envia dados nem altera o modelo.',
        )}
      </small>
    </section>
  )
}
