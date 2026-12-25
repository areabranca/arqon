import { useRef, useState } from 'react'
import { reconcileEnvelope } from '../sdk/envelope.js'
import type { Model } from '../sdk/model.js'
import { t } from '../web/locale'

export function EnvelopeStudy({ model, disabled }: { model: Model; disabled: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [report, setReport] = useState<ReturnType<typeof reconcileEnvelope>>()
  const fmt = (n: number | null) =>
    n === null ? '—' : n.toLocaleString(t('en-GB', 'pt-PT'), { maximumFractionDigits: 4 })
  function save() {
    if (!report) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
    )
    a.download = report.building + '-quantities.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <>
      <button
        className="space-check"
        disabled={disabled}
        onClick={() => {
          setReport(reconcileEnvelope(model))
          dialog.current?.showModal()
        }}
      >
        {t('Quantities', 'Quantidades')}
      </button>
      <dialog
        className="space-study"
        aria-label={t('Envelope and quantities', 'Envolvente e quantidades')}
        ref={dialog}
        onClose={() => setReport(undefined)}
      >
        {report && (
          <>
            <div className="tools">
              <h2>{t('Envelope and quantities', 'Envolvente e quantidades')}</h2>
              <button onClick={save}>{t('Save report', 'Guardar relatório')}</button>
              <button onClick={() => dialog.current?.close()}>{t('Close', 'Fechar')}</button>
            </div>
            <p>
              <strong>
                {report.building} ·{' '}
                {report.balanced
                  ? t('Quantities reconciled', 'Quantidades conferidas')
                  : t('Review required', 'Revisão necessária')}
              </strong>
              <br />
              {t('Footprint', 'Implantação')} {fmt(report.footprintM2)} m² ·{' '}
              {t('Gross above datum', 'Área bruta à cota zero ou superior')} {fmt(report.grossM2)}{' '}
              m²
            </p>
            {!report.balanced && (
              <p>
                {t(
                  'Check the declared envelope and flagged elements',
                  'Verifique a envolvente declarada e os elementos assinalados',
                )}{' '}
                · {report.issues.join(', ')}
              </p>
            )}
            <div style={{ overflow: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    {[
                      t('Floor', 'Piso'),
                      t('Gross', 'Bruta') + ' m²',
                      t('Rooms', 'Espaços') + ' m²',
                      t('Net slab', 'Laje útil') + ' m²',
                      t('Slabs', 'Lajes') + ' m³',
                      t('Walls', 'Paredes') + ' m³',
                      t('Openings', 'Vãos') + ' m²',
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.floors.map((f) => (
                    <tr key={f.name}>
                      <td>{f.name}</td>
                      {[f.grossM2, f.roomM2, f.slabM2, f.slabM3, f.wallM3, f.openingM2].map(
                        (n, i) => (
                          <td key={i}>{fmt(n)}</td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {report.openingSchedule.length > 0 && (
              <details>
                <summary>
                  {t('Opening schedule', 'Mapa de vãos')} · {report.openingSchedule.length}
                </summary>
                <table>
                  <thead>
                    <tr>
                      <th>{t('Opening', 'Vão')}</th>
                      <th>{t('Family', 'Família')}</th>
                      <th>{t('Rough', 'Bruta')} m²</th>
                      <th>{t('Clear', 'Livre')} m²</th>
                      <th>{t('Frame', 'Aro')} m²</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.openingSchedule.map((o) => (
                      <tr key={o.id}>
                        <td>{o.id}</td>
                        <td>
                          {o.family === 'single' ? t('Single', 'Simples') : t('Double', 'Duplo')}
                          {!o.detailed ? ' *' : ''}
                        </td>
                        <td>{fmt(o.roughM2)}</td>
                        <td>{fmt(o.clearM2)}</td>
                        <td>{fmt(o.frameM2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {report.openingSchedule.some((o) => !o.detailed) && (
                  <p>
                    {t(
                      '* Assumed frame. Proxy IFC fill.',
                      '* Aro estimado. Preenchimento IFC simplificado.',
                    )}
                  </p>
                )}
              </details>
            )}
            <p>
              {t('Priced wall layers', 'Camadas de parede com preço')} ·{' '}
              {fmt(report.pricedWallLayersEUR)} €<br />
              {report.unpricedLayers} {t('layers without rates', 'camadas sem preço')} ·{' '}
              {report.unlayeredWalls} {t('walls without layers', 'paredes sem camadas')}
            </p>
            <p>
              {t(
                'Gross outlines include voids. Review assumptions before using planning estimates.',
                'Os contornos brutos incluem vazios. Reveja os pressupostos antes de utilizar as estimativas urbanísticas.',
              )}
            </p>
          </>
        )}
      </dialog>
    </>
  )
}
