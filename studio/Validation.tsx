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
import { t } from '../web/locale'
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
      <strong>{t('Independent comparison', 'Comparação independente')}</strong>
      <small>
        {t(
          'Compare this revision with separate measurements. Agreement can include failed site checks. Review status stays unchanged.',
          'Compare esta revisão com medições separadas. A concordância pode incluir verificações de terreno falhadas. O estado de revisão mantém-se.',
        )}
      </small>
      {demo && (
        <button disabled={busy} onClick={() => run()}>
          {t('Run independent GIS checks', 'Executar verificações GIS independentes')}
        </button>
      )}
      <details>
        <summary>{t('External assessment', 'Avaliação externa')}</summary>
        <small>
          {t(
            'Send the blank template to a reviewer. Enter independently measured values in expected. Use null for missing data. References and notes remain local.',
            'Envie o modelo em branco a um revisor. Introduza valores medidos de forma independente em expected. Use null para dados em falta. Referências e notas ficam locais.',
          )}
        </small>
        <button onClick={() => save('assessment-template.json', blankAssessment(plan, review))}>
          {t('Export blank template', 'Exportar modelo em branco')}
        </button>
        <label>
          {t('Assessment JSON', 'JSON de avaliação')}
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
            {result.mode === 'simulation' ? t('SIMULATION', 'SIMULAÇÃO') : t('Declared data', 'Dados declarados')} ·{' '}
            {result.kind === 'gis' ? 'GIS' : t('Professional assessment', 'Avaliação profissional')}
          </strong>
          <small>
            {result.reference} · {result.day}
          </small>
          <strong>
            {result.agreed} {t('agree', 'concordam')} · {result.differences} {t('differ', 'diferem')} · {result.missing} {t('missing', 'em falta')}
          </strong>
          <small>{t('Review', 'Revisão')} · {result.reviewStatus} · {t('No automatic acceptance', 'Sem aceitação automática')}</small>
          {result.rows
            .filter((x) => x.status !== 'agree')
            .map((x) => (
              <small className="fail" key={x.key}>
                {x.key} · {x.status} · {t('reference', 'referência')} {String(x.expected ?? '—')} / Arqon{' '}
                {String(x.actual ?? '—')} {x.unit}
              </small>
            ))}
          <details>
            <summary>{t('All measurements', 'Todas as medições')}</summary>
            <small>{t('Reference / Arqon · tolerance', 'Referência / Arqon · tolerância')}</small>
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
          <button onClick={() => save('comparison.json', result)}>{t('Export comparison JSON', 'Exportar JSON de comparação')}</button>
          <small>{t('GeoJSON includes precise coordinates and source references.', 'O GeoJSON inclui coordenadas precisas e referências de origem.')}</small>
          <button onClick={() => save('differences.geojson', discrepancyGeoJSON(plan, review))}>
            {t('Export disputed areas', 'Exportar áreas disputadas')}
          </button>
        </>
      )}
    </div>
  )
}
