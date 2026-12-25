import { Validation } from './Validation'
import type { Planning } from '../sdk/planning.js'
import { useEffect, useState, type FormEvent } from 'react'
import { decisionEdit, fieldReview, type Decision } from '../sdk/field.js'
import type { TextEdit } from '../sdk/room-edit.js'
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
          <strong>Professional review · {review.status}</strong>
          {review.blocked.map((s) => (
            <small key={s}>{s}</small>
          ))}
          {review.history.map((h, i) => (
            <small key={i}>
              {h.current ? 'Current' : 'Stale'} · {h.day} · {h.role} · {h.reviewer} · {h.decision} ·{' '}
              {h.reason}
            </small>
          ))}
          <Validation plan={plan} review={review} />
          <details>
            <summary>Record decision</summary>
            <small>
              Local record only. Identities are self-declared. No digital signature or municipal
              approval. Reviewer details are saved in the project.
            </small>
            <form onSubmit={save}>
              <label>
                Role
                <select name="role">
                  <option value="surveyor">Surveyor</option>
                  <option value="architect">Architect</option>
                </select>
              </label>
              <label>
                Reviewer
                <input required name="reviewer" />
              </label>
              <label>
                Review date
                <input
                  required
                  name="day"
                  type="date"
                  defaultValue={new Date().toISOString().slice(0, 10)}
                />
              </label>
              <label>
                Decision
                <select name="decision">
                  <option value="note">Note</option>
                  <option value="return">Return for changes</option>
                  <option disabled={!!review.blocked.length} value="approve">
                    Accept evidence
                  </option>
                </select>
              </label>
              <label>
                Reason
                <input name="reason" required />
              </label>
              <button type="submit">Save decision</button>
            </form>
          </details>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
