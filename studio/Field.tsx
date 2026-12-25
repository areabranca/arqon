import { Validation } from './Validation'
import type { Planning } from '../sdk/planning.js'
import { useEffect, useState, type FormEvent } from 'react'
import { decisionEdit, fieldReview, type Decision } from '../sdk/field.js'
import type { TextEdit } from '../sdk/room-edit.js'
import { t } from '../web/locale'
export function FieldReview({
  source,
  commit,
  plan,
}: {
  source: string
  plan: Planning
  commit: (s: string, e: TextEdit[]) => void
}) {
  const [review, setReview] = useState<Awaited<ReturnType<typeof fieldReview>>>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    fieldReview(source)
      .then((v) => {
        if (active) setReview(v)
      })
      .catch((e) => {
        if (active) setError(String(e))
      })
    return () => {
      active = false
    }
  }, [source])
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    try {
      const data = new FormData(e.currentTarget)
      const d: Decision = {
        role: data.get('role') as Decision['role'],
        decision: data.get('decision') as Decision['decision'],
        day: String(data.get('day')),
        reviewer: String(data.get('reviewer')),
        reason: String(data.get('reason')),
      }
      commit(source, [await decisionEdit(source, d)])
    } catch (e) {
      setError(String(e))
    }
  }
  return (
    <div className="geoPanel" style={{ overflowWrap: 'anywhere' }}>
      {review && (
        <>
          <strong>{t('Professional review', 'Revisão profissional')} · {review.status}</strong>
          {review.blocked.map((s) => (
            <small key={s}>{s}</small>
          ))}
          {review.history.map((h, i) => (
            <small key={i}>
              {h.current ? t('Current', 'Atual') : t('Stale', 'Desatualizado')} · {h.day} · {h.role} · {h.reviewer} · {h.decision} ·{' '}
              {h.reason}
            </small>
          ))}
          <Validation plan={plan} review={review} />
          <details>
            <summary>{t('Record decision', 'Registar decisão')}</summary>
            <small>
              {t(
                'For acceptance use Field readiness. Local record only. Identities are self-declared. No digital signature or municipal approval. Reviewer details are saved in the project.',
                'Para aceitação use Prontidão de campo. Apenas registo local. As identidades são autodeclaradas. Sem assinatura digital nem aprovação municipal. Os dados do revisor ficam no projeto.',
              )}
            </small>
            <form onSubmit={save}>
              <label>
                {t('Role', 'Função')}
                <select name="role">
                  <option value="surveyor">{t('Surveyor', 'Topógrafo')}</option>
                  <option value="architect">{t('Architect', 'Arquiteto')}</option>
                </select>
              </label>
              <label>
                {t('Reviewer', 'Revisor')}
                <input required name="reviewer" />
              </label>
              <label>
                {t('Review date', 'Data da revisão')}
                <input
                  required
                  name="day"
                  type="date"
                  defaultValue={new Date().toISOString().slice(0, 10)}
                />
              </label>
              <label>
                {t('Decision', 'Decisão')}
                <select name="decision">
                  <option value="note">{t('Note', 'Nota')}</option>
                  <option value="return">{t('Return for changes', 'Devolver para alterações')}</option>
                </select>
              </label>
              <label>
                {t('Reason', 'Motivo')}
                <input name="reason" required />
              </label>
              <button type="submit">{t('Save decision', 'Guardar decisão')}</button>
            </form>
          </details>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
