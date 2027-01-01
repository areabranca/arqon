import { useMemo, useState } from 'react'
import { foundationEarthworks } from '../sdk/excavation'
import { editExcavation } from '../sdk/grading-edit'
import type { Model, Result } from '../sdk/model'
import type { BuildView } from '../web/construction-view'
import { locale, t } from '../web/locale'
import { Numeric } from './PadNumeric'

type Clearances = [number, number, number]
const fmt = (n: number) =>
  n.toLocaleString(locale() === 'pt' ? 'pt-PT' : 'en-GB', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }) + ' m³'
export function Excavation({
  model,
  source,
  view,
  change,
  disabled,
  compile,
  save,
}: {
  model: Model
  source: string
  view: BuildView
  change: (v: BuildView) => void
  disabled: boolean
  compile: (s: string) => Result
  save: (s: string) => void
}) {
  const grid = model.routingMm!.terrain!
  const original: Clearances = grid.excavation ?? [0, 0, 0]
  const [values, set] = useState<Clearances>(original)
  const [error, warn] = useState('')
  const changed = values.some((v, i) => v !== original[i])
  const result = useMemo(() => {
    try {
      if (changed && !values.every((v) => Number.isSafeInteger(v) && v >= 0)) return null
      return foundationEarthworks(
        changed
          ? {
              ...model,
              routingMm: { ...model.routingMm!, terrain: { ...grid, excavation: values } },
            }
          : model,
      )?.report
    } catch {
      return null
    }
  }, [model, grid, values, changed])
  const modes = [
    ['excavation', t('Excavation', 'Escavação')],
    ['shared', t('Overlap', 'Sobreposição')],
    ['backfill', t('Backfill', 'Reaterro')],
  ] as const
  const phase = modes.find(([mode]) => mode === view.surface)
  return (
    <details data-excavation className="earth-panel" open={!!phase}>
      <summary>{t('Footings and trenches', 'Sapatas e valas')} · 3D</summary>
      <div className="earth-modes">
        {modes.map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            data-earth={mode}
            aria-pressed={mode === view.surface}
            onClick={() => change({ ...view, surface: mode })}
          >
            {label}
          </button>
        ))}
      </div>
      <small>
        {t(
          'Temporary volumes below proposed grade, separate from general cut and fill.',
          'Volumes temporários abaixo da proposta, separados da terraplenagem geral.',
        )}
      </small>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!result || !changed || disabled) return
          try {
            const next = editExcavation(source, grid, values)
            const r = compile(next)
            if (!r.success) throw Error(r.diagnostics[0]?.message ?? 'Invalid terrain')
            if (JSON.stringify(r.model.routingMm?.terrain?.excavation) !== JSON.stringify(values))
              throw Error('Check excavation dimensions')
            if (!foundationEarthworks(r.model)) throw Error('Check terrain')
            save(next)
            change({ ...view, surface: phase?.[0] ?? 'excavation' })
          } catch (err) {
            warn((err as Error).message)
          }
        }}
      >
        <b>{t('Working clearances · mm', 'Folgas de execução · mm')}</b>
        <div className="earth-inputs">
          {[t('Footings', 'Sapatas'), t('Trenches', 'Valas'), t('Below', 'Fundo')].map(
            (label, i) => (
              <Numeric
                key={i}
                name={['footing-space', 'trench-space', 'bottom-space'][i]!}
                label={label}
                min={0}
                step={1}
                value={values[i]!}
                update={(n) => {
                  const next: Clearances = [...values]
                  next[i] = n
                  set(next)
                  warn('')
                }}
              />
            ),
          )}
        </div>
        <small>
          {t(
            'Per side and end. Extra depth applies to both.',
            'Por lado e por extremo. A profundidade adicional aplica-se a ambos.',
          )}
        </small>
        {result ? (
          <div data-excavation-totals>
            {changed && (
              <strong>
                {t('Preview · 3D still shows the draft', 'Pré-visualização · 3D ainda no rascunho')}
              </strong>
            )}
            {(
              [
                [t('Footings · gross', 'Sapatas · bruto'), result.footingM3],
                [t('Trenches · gross', 'Valas · bruto'), result.trenchM3],
                [t('Overlap deducted', 'Sobreposição deduzida'), -result.overlapM3],
                [t('Net excavation', 'Escavação líquida'), result.excavationM3],
                [t('Buried volume', 'Volume ocupado'), -result.occupiedM3],
                [t('Backfill', 'Reaterro'), result.backfillM3],
              ] as const
            ).map(([label, v]) => (
              <div key={label}>
                <span>{label}</span>
                <b>{fmt(v || 0)}</b>
              </div>
            ))}
            {result.outside && (
              <p data-issue role="alert">
                {t(
                  'Partial quantities. Outside proposed terrain',
                  'Medições parciais. Fora do terreno proposto',
                )}{' '}
                ·{' '}
                {result.sources
                  .filter((s) => s.outside)
                  .map((s) => s.id)
                  .join(', ')}
              </p>
            )}
            {view.surface === 'shared' && result.overlapM3 < 1e-9 && (
              <small>{t('No overlapping volumes.', 'Sem volumes sobrepostos.')}</small>
            )}
          </div>
        ) : (
          <p data-issue role="alert">
            {t(
              'Review dimensions and complexity. Use non-negative whole mm.',
              'Reveja as dimensões e a complexidade. Use milímetros inteiros não negativos.',
            )}
          </p>
        )}
        <button className="primary" data-apply-earth disabled={disabled || !result || !changed}>
          {t('Apply to draft', 'Aplicar ao rascunho')}
        </button>
        {changed && (
          <button
            type="button"
            onClick={() => {
              set(original)
              warn('')
            }}
          >
            {t('Reset', 'Repor')}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  )
}
