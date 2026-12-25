import { useState, type FormEvent } from 'react'
import {
  acceptanceEdit,
  checkReadiness,
  readinessHTML,
  type Readiness,
  type ReadinessInput,
} from '../sdk/readiness.js'
import type { TextEdit } from '../sdk/room-edit.js'
import type { Result } from '../sdk/model.js'
import field from '../examples/field.arq?raw'
import outline from '../examples/field.dxf?raw'
import controls from '../examples/survey-controls.geojson?raw'
import zones from '../examples/feira-crus-2015.geojson?raw'
import assessment from '../examples/field.gis.json?raw'

const fields = ['boundary', 'controls', 'zones', 'assessment'] as const
const labels = ['Survey boundary', 'Control points', 'Zoning layer', 'Assessment JSON']
function demoInput() {
  const file = (name: string, text: string) => ({ name, bytes: new TextEncoder().encode(text) })
  return {
    files: {
      boundary: file('field.dxf', outline),
      controls: file('survey-controls.geojson', controls),
      zones: file('feira-crus-2015.geojson', zones),
    },
    assessment: JSON.parse(assessment),
  }
}
function save(report: Readiness, html: boolean) {
  const a = document.createElement('a')
  a.download = html ? 'readiness.html' : 'readiness.json'
  a.href = URL.createObjectURL(
    new Blob([html ? readinessHTML(report) : JSON.stringify(report, null, 2)], {
      type: html ? 'text/html' : 'application/json',
    }),
  )
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export function ReadinessPanel({
  source,
  compile,
  commit,
}: {
  source: string
  compile: (s: string) => Result
  commit: (s: string, edits: TextEdit[]) => void
}) {
  const [state, setState] = useState<{ report: Readiness; input: ReadinessInput }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const demo = source === field
  async function run(data?: FormData) {
    setError('')
    setState(undefined)
    setBusy(true)
    try {
      const input: ReadinessInput = data ? { files: {} } : demoInput()
      if (data)
        for (const kind of fields) {
          const f = data.get(kind)
          if (!(f instanceof File) || !f.name) continue
          if (f.size > 1048576) throw Error('Each input must be at most 1 MiB.')
          if (kind === 'assessment') input.assessment = JSON.parse(await f.text())
          else input.files[kind] = { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }
        }
      setState({ input, report: await checkReadiness(source, compile, input) })
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }
  async function accept(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!state) return
    const d = new FormData(e.currentTarget)
    try {
      const role = state.report.status === 'awaiting-surveyor' ? 'surveyor' : 'architect'
      const edit = await acceptanceEdit(source, compile, state.input, {
        role,
        reviewer: String(d.get('person')),
        day: String(d.get('date')),
        reason: String(d.get('note')),
      })
      commit(source, [edit])
    } catch (e) {
      setError(String(e))
    }
  }
  const r = state?.report
  return (
    <div className="geoPanel" style={{ overflowWrap: 'anywhere' }}>
      <strong>Field readiness</strong>
      <small>
        Verify the three original files and an assessment against this revision. Files stay local.
      </small>
      {demo && (
        <button disabled={busy} onClick={() => run()}>
          Check public case
        </button>
      )}
      <details>
        <summary>Verify original files</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void run(new FormData(e.currentTarget))
          }}
          onChange={() => {
            setState(undefined)
            setError('')
          }}
        >
          {fields.map((k, i) => (
            <label key={k}>
              {labels[i]}
              <input aria-label={'Original ' + k} name={k} type="file" disabled={busy} />
            </label>
          ))}
          <button type="submit" disabled={busy}>
            Check readiness
          </button>
        </form>
      </details>
      {busy && <small>Checking evidence…</small>}
      {error && <small role="alert">{error}</small>}
      {r && (
        <>
          <strong role="status">
            {r.mode === 'simulation' ? 'SIMULATION' : 'Declared evidence'} · {r.status} ·{' '}
            {r.checks.filter((c) => c.ok).length}/{r.checks.length}
          </strong>
          {r.files.map((f) => (
            <small key={f.kind}>
              {f.kind} · {f.status}
            </small>
          ))}
          {r.comparison && (
            <small>
              {r.comparison.agreed} agree · {r.comparison.differences} differ ·{' '}
              {r.comparison.missing} missing
            </small>
          )}
          {r.checks.map((c) => (
            <small key={c.id} className={c.ok ? 'pass' : 'fail'}>
              {c.ok ? '✓' : 'Pending'} · {c.label}
            </small>
          ))}
          <small>
            Reports contain hashes and status only. Verify identities and documents separately. No
            municipal approval.
          </small>
          <button onClick={() => save(r, true)}>Relatório de prontidão</button>
          <button onClick={() => save(r, false)}>Export readiness JSON</button>
          {r.status.startsWith('awaiting-') && (
            <form onSubmit={accept}>
              <strong>
                {r.status === 'awaiting-surveyor' ? 'Surveyor' : 'Architect'} · accept this
                assessment
              </strong>
              <small>
                Local declaration. Your name and note will be saved in the project. Recheck the
                originals after each decision.
              </small>
              <label>
                Full name
                <input name="person" required />
              </label>
              <label>
                Decision date
                <input name="date" type="date" required min={r.comparison?.day} />
              </label>
              <label>
                Review note
                <input name="note" required />
              </label>
              <button type="submit">Accept reviewed assessment</button>
            </form>
          )}
        </>
      )}
    </div>
  )
}
