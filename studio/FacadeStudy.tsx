import { useState } from 'react'
import { choices, facade, systems, swatches, type System } from '../sdk/facade'
import type { Result } from '../sdk/model'
import { t } from '../web/locale'

export function FacadeStudy({
  source,
  compile,
  disabled,
}: {
  source: string
  compile: (s: string) => Result
  disabled: boolean
}) {
  const [system, setSystem] = useState<System>('masonry')
  const [error, setError] = useState('')
  const names = {
    RenderCoat: t('Render', 'Reboco'),
    FacadeEPS: 'EPS',
    ClayBlock: t('Clay block', 'Bloco cerâmico'),
    InteriorPlaster: t('Plaster', 'Estuque'),
    CementBoard: t('Cement board', 'Placa cimentícia'),
    SteelStudZone: t('Steel stud zone', 'Zona de perfis de aço'),
    ServiceZone: t('Service cavity', 'Caixa técnica'),
    GypsumBoard: t('Plasterboard', 'Gesso cartonado'),
    CastCore: t('Concrete core', 'Núcleo de betão'),
  }
  const layers = systems[system]
  const total = layers.reduce((sum, [, mm]) => sum + mm, 0)
  function download() {
    try {
      const next = facade(source, system)
      const result = compile(next)
      if (!result.success) throw Error(result.diagnostics[0]?.message)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([next], { type: 'text/plain' }))
      a.download = system + '.arq'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      setError('')
    } catch (e) {
      setError(String(e))
    }
  }
  return (
    <details>
      <summary>
        {t('Exterior walls', 'Paredes exteriores')} · {total} mm
      </summary>
      <label className="study-title">
        {t('System', 'Sistema')}
        <select
          name="facade"
          value={system}
          onChange={(e) => {
            setSystem(e.target.value as System)
            setError('')
          }}
        >
          {choices.map((k) => (
            <option key={k} value={k}>
              {k === 'masonry' ? t('Masonry', 'Alvenaria') : k.toUpperCase()}
            </option>
          ))}
        </select>
      </label>
      <small>{t('Outside → inside', 'Exterior → interior')}</small>
      <div style={{ display: 'flex', height: 44, margin: '8px 0' }}>
        {layers.map(([id, mm], i) => (
          <span
            key={i}
            title={names[id] + ' · ' + mm + ' mm'}
            style={{
              width: mm / 3.2 + '%',
              background: swatches[id],
              border: '1px solid #53656055',
              boxSizing: 'border-box',
            }}
          />
        ))}
      </div>
      {layers.map(([id, mm], i) => (
        <div className="study-title" key={i}>
          <span>{names[id]}</span>
          <span>{mm} mm</span>
        </div>
      ))}
      <small>
        {t(
          'Concept only. Replaces floor exterior defaults in a copy. Check junctions and openings.',
          'Estudo conceptual. Substitui as composições «exterior» dos pisos numa cópia. Verifique encontros e vãos.',
        )}
      </small>
      <button type="button" disabled={disabled} onClick={download}>
        {t('Download variant', 'Descarregar variante')} .arq
      </button>
      {error && <small role="alert">{error}</small>}
    </details>
  )
}
