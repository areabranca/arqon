import { useState } from 'react'
import { choices, facade, systems, swatches, type System } from '../sdk/facade'
import type { Result } from '../sdk/model'
import { footings } from '../sdk/supports'
import { bearingView } from '../web/bearing-view'
import { revision } from '../sdk/review'
import { thermalView } from '../web/thermal-view'
import { insulation } from '../sdk/thermal'
import { physicalView } from '../web/physical-view'
import { physical } from '../sdk/physical'
import { t } from '../web/locale'

export function FacadeStudy({
  save,
  source,
  compile,
  disabled,
}: {
  save: (next: string) => void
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
    ReinforcedCore: t('Reinforced concrete', 'Betão armado'),
    TimberStudZone: t('Timber frame', 'Estrutura de madeira'),
    Sheathing: t('Sheathing', 'Placa de revestimento'),
    CrossLaminated: 'CLT',
    CastCore: t('Concrete core', 'Núcleo de betão'),
  }
  const layers = systems[system]
  const total = layers.reduce((sum, [, mm]) => sum + mm, 0)
  function compare(areas = false, heat = false) {
    const panel = document.createElement('dialog')
    try {
      const models = heat
        ? ({} as Record<string, import('../sdk/model').Model>)
        : Object.fromEntries(
            choices.map((k) => {
              const r = compile(facade(source, k))
              if (!r.success) throw Error(r.diagnostics[0]?.message)
              if (!physical(r.model).count)
                throw Error(t('No supported walls', 'Sem paredes compatíveis'))
              return [k, r.model]
            }),
          )
      const original = compile(source)
      if (heat && !original.success) throw Error(original.diagnostics[0]?.message)
      if (original.success && (heat || areas || physical(original.model).count))
        models.original = original.model
      panel.style.cssText =
        'padding:0;border:0;border-radius:12px;width:94vw;height:90vh;max-width:96vw;max-height:96vh'
      const close = document.createElement('button')
      close.textContent = t('Close comparison', 'Fechar comparação') + ' ×'
      close.style.cssText =
        'height:38px;width:100%;border:0;background:#173634;color:white;cursor:pointer'
      close.onclick = () => panel.close()
      const host = document.createElement('div')
      host.style.height = 'calc(100% - 38px)'
      panel.append(close, host)
      document.body.append(panel)
      panel.showModal()
      const dispose = heat
        ? thermalView(
            host,
            models,
            'original',
            insulation(source),
            () => revision(source),
            source,
            (next) => {
              const checked = compile(next)
              if (!checked.success) throw Error(checked.diagnostics[0]?.message)
              save(next)
              panel.close()
            },
          )
        : areas
          ? bearingView(host, models, system, footings(source))
          : physicalView(host, models, system, footings(source))
      panel.onclose = () => {
        dispose()
        panel.remove()
      }
      setError('')
    } catch (e) {
      panel.remove()
      setError(String(e))
    }
  }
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
              {k === 'timber'
                ? t('Timber frame', 'Madeira')
                : k === 'concrete'
                  ? t('Reinforced concrete', 'Betão armado')
                  : k === 'masonry'
                    ? t('Masonry', 'Alvenaria')
                    : k.toUpperCase()}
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
      <button type="button" disabled={disabled} onClick={() => compare(false, true)}>
        {t('Thermal continuity', 'Continuidade térmica')}
      </button>
      <button type="button" disabled={disabled} onClick={() => compare(true)}>
        {t('Bearing areas', 'Áreas de apoio')}
      </button>
      <button type="button" disabled={disabled} onClick={() => compare()}>
        {t('Compare in 3D', 'Comparar em 3D')}
      </button>
      <button type="button" disabled={disabled} onClick={download}>
        {t('Download variant', 'Descarregar variante')} .arq
      </button>
      {error && <small role="alert">{error}</small>}
    </details>
  )
}
