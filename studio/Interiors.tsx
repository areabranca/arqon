import { useRef, useState } from 'react'
import type { Model } from '../sdk/model.js'
import { interiorSchedule, type CeilingRow, type InteriorSchedule } from '../sdk/interior.js'
import { locale, t } from '../web/locale'

const left = { textAlign: 'left' } as const

export function Interiors({ model, disabled }: { model: Model; disabled: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [data, setData] = useState<InteriorSchedule>()
  const format = (n: number, digits = 2) =>
    n.toLocaleString(locale() === 'pt' ? 'pt-PT' : 'en-GB', { maximumFractionDigits: digits })
  const notes = (c: CeilingRow) =>
    [
      [t('Cuts the ceiling', 'Atravessa o teto'), c.crossing] as const,
      [t('Hidden above', 'Escondido acima'), c.hidden] as const,
      [t('Opening above the ceiling', 'Vão acima do teto'), c.openings] as const,
    ]
      .filter(([, ids]) => ids.length)
      .map(([label, ids]) => label + ': ' + ids.join(', '))
      .join(' · ')
  function save() {
    if (!data) return
    const lines = [
      'Kind,Element,Floor,Room,Material,Area_m2,Height_m,Thickness_mm,Void_mm,Above,Crossing,Hidden,Openings,Manifold,Diameter_mm,Spacing_mm,Loop_m,Leads_m,Total_m',
      ...data.ceilings.map((c) =>
        [
          'ceiling',
          c.element,
          c.floor,
          c.room,
          c.material ?? '',
          c.areaM2,
          c.heightM,
          c.thicknessMm,
          c.voidMm,
          c.above.join(' '),
          c.crossing.join(' '),
          c.hidden.join(' '),
          c.openings.join(' '),
          ...Array<string>(6).fill(''),
        ].join(','),
      ),
      ...data.underfloor.map((u) =>
        [
          'underfloor',
          u.element,
          u.floor,
          u.room,
          u.material ?? '',
          u.areaM2,
          ...Array<string>(7).fill(''),
          u.manifold,
          u.diameterMm,
          u.spacingMm,
          u.loopM,
          u.leadM,
          u.totalM,
        ].join(','),
      ),
    ]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv' }))
    a.download = model.building + '-interiors.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const title = t('Suspended ceilings and underfloor heating', 'Tetos falsos e piso radiante')
  return (
    <>
      <button
        className="space-check"
        disabled={disabled}
        onClick={() => {
          setData(interiorSchedule(model))
          dialog.current?.showModal()
        }}
      >
        {t('Ceilings and floors', 'Tetos e pisos')}
      </button>
      <dialog
        className="space-study"
        aria-label={title}
        ref={dialog}
        onClose={() => setData(undefined)}
      >
        {data && (
          <>
            <div className="tools">
              <h2>{title}</h2>
              <button onClick={save}>{t('Save CSV', 'Guardar CSV')}</button>
              <button onClick={() => dialog.current?.close()}>{t('Close', 'Fechar')}</button>
            </div>
            <div style={{ overflow: 'auto' }}>
              {data.ceilings.length > 0 && (
                <table>
                  <thead>
                    <tr>
                      <th style={left}>{t('Ceiling', 'Teto')}</th>
                      <th style={left}>{t('Material', 'Material')}</th>
                      <th>{t('Area', 'Área')} m²</th>
                      <th>{t('Height', 'Altura')} m</th>
                      <th>{t('Void', 'Vazio')} mm</th>
                      <th style={left}>{t('To review', 'A rever')}</th>
                      <th style={left}>{t('Above the ceiling', 'Acima do teto')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.ceilings.map((c) => (
                      <tr key={c.element}>
                        <td style={left}>{c.element}</td>
                        <td style={left}>{c.material ?? '—'}</td>
                        <td>{format(c.areaM2)}</td>
                        <td>{format(c.heightM, 3)}</td>
                        <td>{c.voidMm}</td>
                        <td style={{ ...left, whiteSpace: 'normal' }}>{notes(c) || '—'}</td>
                        <td style={{ ...left, whiteSpace: 'normal' }}>
                          {c.above.join(', ') || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {data.underfloor.length > 0 && (
                <table style={{ marginTop: 24 }}>
                  <thead>
                    <tr>
                      <th style={left}>{t('Loop', 'Circuito')}</th>
                      <th style={left}>{t('Manifold', 'Coletor')}</th>
                      <th>{t('Area', 'Área')} m²</th>
                      <th>Ø mm</th>
                      <th>{t('Spacing', 'Espaçamento')} mm</th>
                      <th>{t('Loop', 'Serpentina')} m</th>
                      <th>{t('Leads', 'Ligações')} m</th>
                      <th>Total m</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.underfloor.map((u) => (
                      <tr key={u.element}>
                        <td style={left}>{u.element}</td>
                        <td style={left}>{u.manifold}</td>
                        <td>{format(u.areaM2)}</td>
                        <td>{u.diameterMm}</td>
                        <td>{u.spacingMm}</td>
                        <td>{format(u.loopM, 1)}</td>
                        <td>{format(u.leadM, 1)}</td>
                        <td>{format(u.totalM, 1)}</td>
                      </tr>
                    ))}
                    {data.manifolds.map((m) => (
                      <tr key={m.manifold}>
                        <td style={left}>
                          <b>
                            {t('Total', 'Total')} · {m.loops}
                          </b>
                        </td>
                        <td style={left}>{m.manifold}</td>
                        <td>{format(m.areaM2)}</td>
                        <td colSpan={4} />
                        <td>
                          <b>{format(m.totalM, 1)}</b>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <p>
              {t(
                'Loops are laid from the declared zone and spacing. Leads are estimated along x and y. Heat output, flow and balancing need a professional design.',
                'As serpentinas são geradas a partir da zona e do espaçamento declarados. As ligações são estimadas ao longo de x e y. Potência, caudais e equilíbrio exigem projeto de um técnico.',
              )}
            </p>
          </>
        )}
      </dialog>
    </>
  )
}
