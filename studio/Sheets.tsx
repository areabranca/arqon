import { useMemo, useState } from 'react'
import { architecturalSheet, type SheetOptions } from '../sdk/drawings'
import type { Model } from '../sdk/model'
import { t } from '../web/locale'

export function Sheets({ model, floor, back }: { model: Model; floor: string; back: () => void }) {
  const [o, set] = useState<SheetOptions>({
    floor,
    view: 'plan',
    paper: 'A3',
    cut: 1.2,
    scale: 100,
    project: model.building,
    number: 'AR-01',
    revision: '00',
    author: 'Arqon',
  })
  const [error, fail] = useState('')
  function update(p: Partial<SheetOptions>) {
    set({ ...o, ...p })
    fail('')
  }
  const sheet = useMemo(() => {
    try {
      return architecturalSheet(model, o)
    } catch (e) {
      return String(e)
    }
  }, [model, o])
  function save(format: 'pdf' | 'svg' | 'dxf') {
    if (typeof sheet === 'string') return
    try {
      const data = format === 'pdf' ? sheet.pdf() : format === 'svg' ? sheet.svg : sheet.dxf()
      const url = URL.createObjectURL(
        new Blob([data], {
          type: { pdf: 'application/pdf', svg: 'image/svg+xml', dxf: 'application/dxf' }[format],
        }),
      )
      const a = document.createElement('a')
      a.href = url
      a.download =
        [o.number, o.floor, o.view].join('-').replace(/[^a-zA-Z0-9_-]/g, '_') + '.' + format
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
    } catch (e) {
      fail(String(e))
    }
  }
  const names = {
    plan: t('Floor plan', 'Planta'),
    x: t('Section X', 'Corte X'),
    y: t('Section Y', 'Corte Y'),
    north: t('North', 'Norte'),
    south: t('South', 'Sul'),
    east: t('East', 'Este'),
    west: t('West', 'Oeste'),
  }
  const fields = {
    project: t('Project', 'Projeto'),
    author: t('Author', 'Autor'),
    number: t('Sheet', 'Folha'),
    revision: t('Revision', 'Revisão'),
  }
  const plan = o.view === 'plan'
  return (
    <section className="sheets">
      <div className="cad-row">
        <strong>{t('Architectural drawings', 'Peças desenhadas')}</strong>
        <button onClick={back}>← CAD 2D</button>
      </div>
      <div className="sheet-layout">
        <div className="sheet-options">
          <label>
            {t('View', 'Vista')}
            <select
              value={o.view}
              onChange={(e) => {
                const view = e.target.value as SheetOptions['view']
                update({ view, cut: view === 'plan' ? 1.2 : 1.5 })
              }}
            >
              {Object.entries(names).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          {plan && (
            <label>
              {t('Floor', 'Piso')}
              <select value={o.floor} onChange={(e) => update({ floor: e.target.value })}>
                {model.floors.map((f) => (
                  <option key={f.name}>{f.name}</option>
                ))}
              </select>
            </label>
          )}
          {(plan || o.view === 'x' || o.view === 'y') && (
            <label>
              {plan ? t('Cut height', 'Altura de corte') : o.view.toUpperCase()} (m)
              <input
                type="number"
                step=".1"
                value={o.cut}
                onChange={(e) => update({ cut: Number(e.target.value) })}
              />
            </label>
          )}
          <label>
            {t('Paper', 'Papel')}
            <select
              value={o.paper}
              onChange={(e) => update({ paper: e.target.value as SheetOptions['paper'] })}
            >
              {['A0', 'A1', 'A2', 'A3', 'A4'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            {t('Scale', 'Escala')}
            <select
              value={o.scale}
              onChange={(e) => update({ scale: +e.target.value as SheetOptions['scale'] })}
            >
              {[50, 100, 200].map((n) => (
                <option key={n} value={n}>
                  1:{n}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Portrait', 'Vertical')}
            <input
              type="checkbox"
              checked={!!o.portrait}
              onChange={(e) => update({ portrait: e.target.checked })}
            />
          </label>
          {Object.entries(fields).map(([key, title]) => (
            <label key={key}>
              {title}
              <input
                maxLength={key === 'number' || key === 'revision' ? 9 : 48}
                value={o[key as keyof typeof fields] ?? ''}
                onChange={(e) => update({ [key]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <div className="sheet-paper">
          {typeof sheet === 'string' ? (
            <p role="alert">{sheet}</p>
          ) : (
            <img
              alt={names[o.view]}
              src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sheet.svg)}
            />
          )}
        </div>
      </div>
      {typeof sheet !== 'string' &&
        sheet.warnings.map((w) => (
          <p className="cad-warning" key={w}>
            {w}
          </p>
        ))}
      {error && <p role="alert">{error}</p>}
      <div className="cad-row">
        <span>
          {t(
            'Review draft · Print at 100% · DXF 1:1 mm',
            'Para revisão · Imprimir a 100% · DXF 1:1 mm',
          )}
        </span>
        {(['pdf', 'svg', 'dxf'] as const).map((f) => (
          <button
            key={f}
            className={f === 'pdf' ? 'primary' : ''}
            disabled={typeof sheet === 'string'}
            onClick={() => save(f)}
          >
            {f.toUpperCase()}
          </button>
        ))}
      </div>
    </section>
  )
}
