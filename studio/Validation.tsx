import { useState } from 'react'
import type { Planning } from '../sdk/planning.js'
import type { fieldReview } from '../sdk/field-review.js'
import {
  blankAssessment,
  compareAssessment,
  comparisonHTML,
  discrepancyGeoJSON,
  type Comparison,
} from '../sdk/validation.js'
import fixture from '../examples/field.gis.json?raw'
const reference = JSON.parse(fixture)
function save(name: string, v: unknown) {
  const html = name.endsWith('.html')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([html ? String(v) : JSON.stringify(v, null, 2)], {
      type: html ? 'text/html' : 'application/json',
    }),
  )
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export function Validation({
  plan,
  review,
}: {
  plan: Planning
  review: Awaited<ReturnType<typeof fieldReview>>
}) {
  const [result, setResult] = useState<Comparison>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const demo = reference.basis === review.basis
  async function run(file?: File) {
    setBusy(true)
    setResult(undefined)
    setError('')
    try {
      if (file && file.size > 1048576) throw Error('Use an assessment under 1 MiB.')
      const input = file ? JSON.parse(await file.text()) : reference
      setResult(await compareAssessment(plan, review, input))
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="geoPanel" style={{ overflowWrap: 'anywhere' }}>
      <strong>Independent comparison</strong>
      <small>
        Compare this revision with separate measurements. Agreement can include failed site checks.
        Review status stays unchanged.
      </small>
      {demo && (
        <button disabled={busy} onClick={() => run()}>
          Run independent GIS checks
        </button>
      )}
      <details>
        <summary>External assessment</summary>
        <small>
          Send the blank template to a reviewer. Enter independently measured values in expected.
          Use null for missing data. References and notes remain local.
        </small>
        <button onClick={() => save('assessment-template.json', blankAssessment(plan, review))}>
          Export blank template
        </button>
        <label>
          Assessment JSON
          <input
            disabled={busy}
            type="file"
            accept=".json"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void run(file)
              e.target.value = ''
            }}
          />
        </label>
      </details>
      {error && <small role="alert">{error}</small>}
      {result && (
        <>
          <strong>
            {result.mode === 'simulation' ? 'SIMULATION' : 'Declared data'} ·{' '}
            {result.kind === 'gis' ? 'GIS' : 'Professional assessment'}
          </strong>
          <small>
            {result.reference} · {result.day}
          </small>
          <strong>
            {result.agreed} agree · {result.differences} differ · {result.missing} missing
          </strong>
          <small>Review · {result.reviewStatus} · No automatic acceptance</small>
          {result.rows
            .filter((x) => x.status !== 'agree')
            .map((x) => (
              <small className="fail" key={x.key}>
                {x.key} · {x.status} · reference {String(x.expected ?? '—')} / Arqon{' '}
                {String(x.actual ?? '—')} {x.unit}
              </small>
            ))}
          <details>
            <summary>All measurements</summary>
            <small>Reference / Arqon · tolerance</small>
            {result.rows.map((x) => (
              <p key={x.key}>
                <b>{x.key}</b>
                <br />
                {String(x.expected ?? '—')} / {String(x.actual ?? '—')} {x.unit} · ±{x.tolerance}
              </p>
            ))}
          </details>
          <button onClick={() => save('comparison.html', comparisonHTML(result))}>
            Relatório de comparação
          </button>
          <button onClick={() => save('comparison.json', result)}>Export comparison JSON</button>
          <small>GeoJSON includes precise coordinates and source references.</small>
          <button onClick={() => save('differences.geojson', discrepancyGeoJSON(plan, review))}>
            Export disputed areas
          </button>
        </>
      )}
    </div>
  )
}
