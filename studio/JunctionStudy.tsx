import { useState } from 'react'
import type { Model } from '../sdk/model'
import { junction, diagrams, detailBook, rows } from '../sdk/junctions'
import { t } from '../web/locale'
export function JunctionStudy({ model, disabled }: { model: Model; disabled: boolean }) {
  const [index, pick] = useState(0),
    [detail, show] = useState(0),
    [error, setError] = useState('')
  const choices = rows(model)
  const row = choices[index] ?? choices[0]
  if (!row) return null
  const data = junction(model, row.f, row.w, row.o?.id),
    views = diagrams(data)
  function save() {
    try {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([detailBook(model)], { type: 'text/html' }))
      a.download = 'details.html'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      setError('')
    } catch (e) {
      setError(String(e))
    }
  }
  return (
    <details>
      <summary>{t('Construction details', 'Pormenores construtivos')}</summary>
      <select
        aria-label="Wall / opening"
        value={choices[index] ? index : 0}
        style={{ width: '100%' }}
        onChange={(e) => {
          pick(+e.target.value)
          show(0)
        }}
      >
        {choices.map(({ f, w, o }, i) => (
          <option value={i} key={i}>
            {[f.name, w.id, o?.id].filter(Boolean).join(' / ')}
          </option>
        ))}
      </select>
      <select
        aria-label="Detail"
        value={views[detail] ? detail : 0}
        style={{ width: '100%' }}
        onChange={(e) => show(+e.target.value)}
      >
        {views.map((v, i) => (
          <option key={i} value={i}>
            {v.title}
          </option>
        ))}
      </select>
      <img
        style={{ width: '100%' }}
        alt="Pormenor"
        src={
          'data:image/svg+xml;charset=utf-8,' + encodeURIComponent((views[detail] ?? views[0]!).svg)
        }
      />
      <small>
        {t(
          'Concept study · wall profiles and visual frames',
          'Estudo conceptual · perfis de parede e aros visuais',
        )}
      </small>
      <button type="button" disabled={disabled} onClick={save}>
        {t('Download details', 'Descarregar pormenores')} HTML
      </button>
      {error && <small role="alert">{error}</small>}
    </details>
  )
}
