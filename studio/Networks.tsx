import { useRef, useState } from 'react'
import type { Model } from '../sdk/model.js'
import { serviceSchedule, type ServiceRow } from '../sdk/services.js'
import { locale, t } from '../web/locale'
import { systemColors } from '../web/view'
import { boxLabel, systemLabel } from './services'

export function Networks({ model, disabled }: { model: Model; disabled: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [rows, setRows] = useState<ServiceRow[]>()
  const metres = (n: number) =>
    n.toLocaleString(locale() === 'pt' ? 'pt-PT' : 'en-GB', { maximumFractionDigits: 2 })
  const kind = (r: ServiceRow) =>
    r.kind === 'pipe'
      ? t('Pipe', 'Tubo')
      : r.kind === 'duct'
        ? t('Duct', 'Conduta')
        : boxLabel(r.type!)
  function save() {
    if (!rows) return
    const lines = [
      'Floor,Systems,Kind,Type,Material,Size_mm,Insulation_mm,Count,Length_m,Elements',
      ...rows.map((r) =>
        [
          r.floor,
          r.systems.join(' '),
          r.kind,
          r.type ?? '',
          r.material ?? '',
          r.sizeMm.join('x'),
          r.insulationMm ?? '',
          r.count,
          r.lengthM ?? '',
          r.elements.join(' '),
        ].join(','),
      ),
    ]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv' }))
    a.download = model.building + '-networks.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <>
      <button
        className="space-check"
        disabled={disabled}
        onClick={() => {
          setRows(serviceSchedule(model))
          dialog.current?.showModal()
        }}
      >
        {t('Networks', 'Redes')}
      </button>
      <dialog
        className="space-study"
        aria-label={t('Service networks', 'Redes e instalações')}
        ref={dialog}
        onClose={() => setRows(undefined)}
      >
        {rows && (
          <>
            <div className="tools">
              <h2>{t('Service networks', 'Redes e instalações')}</h2>
              <button onClick={save}>{t('Save CSV', 'Guardar CSV')}</button>
              <button onClick={() => dialog.current?.close()}>{t('Close', 'Fechar')}</button>
            </div>
            <div style={{ overflow: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    {[
                      t('System', 'Sistema'),
                      t('Floor', 'Piso'),
                      t('Element', 'Elemento'),
                      t('Material', 'Material'),
                      t('Size', 'Dimensão') + ' mm',
                      t('Insulation', 'Isolamento') + ' mm',
                      t('Count', 'Quantidade'),
                      t('Length', 'Comprimento') + ' m',
                    ].map((h) => (
                      <th key={h} style={h === t('System', 'Sistema') ? { textAlign: 'left' } : {}}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.elements[0]}>
                      <td
                        style={{
                          textAlign: 'left',
                          borderLeft:
                            '6px solid #' +
                            systemColors[r.systems[0]!].toString(16).padStart(6, '0'),
                        }}
                      >
                        {r.systems.map(systemLabel).join(', ')}
                      </td>
                      <td>{r.floor}</td>
                      <td>{kind(r)}</td>
                      <td>{r.material ?? '—'}</td>
                      <td>{(r.kind === 'pipe' ? 'Ø ' : '') + r.sizeMm.join(' × ')}</td>
                      <td>{r.insulationMm ?? '—'}</td>
                      <td>{r.count}</td>
                      <td>{r.lengthM === null ? '—' : metres(r.lengthM)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              {t(
                'Axis lengths of the declared runs. Fittings, waste and prices are not included. Sizes and falls need a professional design.',
                'Comprimentos pelo eixo dos troços declarados. Não inclui acessórios, desperdícios nem preços. As dimensões e pendentes exigem projeto de um técnico.',
              )}
            </p>
          </>
        )}
      </dialog>
    </>
  )
}
