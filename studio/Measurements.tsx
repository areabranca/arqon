import { useEffect, useState, type RefObject } from 'react'
import { type Anchor, type DimensionAnnotation } from '../sdk/dimensions.js'
import { dimensionLayer, formatMm, type Reading } from './dimensionLayer'
import type { ViewerHandle } from '../web/view.js'
import { t } from '../web/locale'
const empty: DimensionAnnotation[] = []
export function Measurements({
  viewer,
  items = empty,
  visible,
  disabled,
  change,
  source,
  apply,
}: {
  viewer: RefObject<ViewerHandle | null>
  items?: DimensionAnnotation[] | undefined
  visible: boolean
  disabled: boolean
  change: (list: DimensionAnnotation[]) => void
  source: string
  apply: () => void
}) {
  const [active, start] = useState(false),
    [snap, toggle] = useState(true),
    [show, display] = useState(true)
  const [first, begin] = useState<Anchor | null>(null)
  const [results, set] = useState<Reading[]>([]),
    [blocked, block] = useState(false)
  function cancel() {
    begin(null)
    start(false)
  }
  useEffect(() => cancel(), [source, visible, disabled])
  useEffect(() => {
    if (!active) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [active])
  useEffect(() => {
    if (disabled || (!visible && !items.length) || !show) return
    const frame = requestAnimationFrame(() =>
      viewer.current?.annotate(
        dimensionLayer(
          items,
          first,
          snap,
          active && visible,
          (a) => {
            if (!first) {
              begin(a)
              return
            }
            change([
              ...items,
              {
                from: first,
                to: a,
                label: '',
                axis: '3D',
                rule: 'none',
                targetMm: 0,
                toleranceMm: 0,
              },
            ])
            cancel()
          },
          (stop, readings) => {
            block(stop)
            set(readings)
            if (stop) cancel()
          },
        ),
      ),
    )
    return () => {
      cancelAnimationFrame(frame)
      viewer.current?.annotate(null)
    }
  }, [items, active, visible, disabled, show, first, snap, viewer])
  if (!visible) return null
  return (
    <section className="ruler">
      <div className="study-title">
        <strong>{t('Point to point', 'Ponto a ponto')}</strong>
        <button
          aria-pressed={active}
          disabled={disabled || (blocked && show) || items.length >= 100}
          onClick={() => {
            if (active) cancel()
            else {
              display(true)
              start(true)
            }
          }}
        >
          {active ? t('Cancel', 'Cancelar') : t('Measure', 'Medir')}
        </button>
      </div>
      <div className="study-title">
        <label>
          <input type="checkbox" checked={snap} onChange={(e) => toggle(e.target.checked)} />
          {t('Snap', 'Ajustar')}
        </label>
        <label>
          <input
            type="checkbox"
            checked={show}
            onChange={(e) => {
              display(e.target.checked)
              cancel()
            }}
          />
          {t('Annotations', 'Anotações')} ({items.length})
        </label>
      </div>
      {show && blocked ? (
        <small>
          {t(
            'Use 3D without cutaway, ceilings or exploded floors.',
            'Use 3D sem corte, tetos ou pisos separados.',
          )}
        </small>
      ) : active ? (
        <p role="status">
          {first
            ? first.key + ' · ' + t('Pick end point', 'Escolha o fim')
            : t('Pick start point', 'Escolha o início')}{' '}
          · {t('Shift for surface · Esc to cancel', 'Shift para superfície · Esc para cancelar')}
        </p>
      ) : (
        <small>
          {t(
            'Snap to vertices and edge midpoints. Constraints check distances without moving geometry.',
            'Ajuste a vértices e pontos médios. As restrições verificam distâncias sem mover a geometria.',
          )}
        </small>
      )}
      {show &&
        items.map((d, i) => {
          const r = results[i]
          function update(p: Partial<DimensionAnnotation>) {
            change(items.map((item, k) => (k === i ? { ...d, ...p } : item)))
          }
          return (
            <div key={i} className="dimension-card">
              <div className="study-title">
                <strong>{r ? formatMm(r.mm) : t('Unavailable', 'Indisponível')}</strong>
                {r && r.pass !== null && (
                  <b data-pass={r.pass}>
                    {r.pass
                      ? t('Within limit', 'Dentro do limite')
                      : t('Outside limit', 'Fora do limite')}
                  </b>
                )}
                <button onClick={() => change(items.filter((_, k) => k !== i))}>
                  {t('Remove', 'Remover')}
                </button>
              </div>
              <small>
                {d.from.key} → {d.to.key}
              </small>
              <input
                aria-label={t('Annotation', 'Anotação')}
                placeholder={t('Add a note', 'Adicionar nota')}
                maxLength={80}
                value={d.label}
                onChange={(e) => update({ label: e.target.value })}
              />
              <div className="study-grid">
                <select
                  aria-label={t('Distance', 'Distância')}
                  value={d.axis}
                  onChange={(e) => update({ axis: e.target.value as DimensionAnnotation['axis'] })}
                >
                  {['3D', 'X', 'Y', 'Z'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <select
                  aria-label={t('Constraint', 'Restrição')}
                  value={d.rule}
                  onChange={(e) =>
                    update({
                      rule: e.target.value as DimensionAnnotation['rule'],
                      ...(d.rule === 'none' && r ? { targetMm: r.mm } : {}),
                    })
                  }
                >
                  <option value="none">{t('No limit', 'Sem limite')}</option>
                  <option value="min">{t('Minimum', 'Mínimo')}</option>
                  <option value="max">{t('Maximum', 'Máximo')}</option>
                  <option value="equal">{t('Exact', 'Exato')}</option>
                </select>
                {d.rule !== 'none' &&
                  (['targetMm', 'toleranceMm'] as const).map((field) => (
                    <label key={field}>
                      {field === 'targetMm'
                        ? t('Target (mm)', 'Alvo (mm)')
                        : t('Tolerance (mm)', 'Tolerância (mm)')}
                      <input
                        type="number"
                        min={0}
                        step={1}
                        max={1e9}
                        value={d[field]}
                        onChange={(e) => {
                          if (e.target.validity.valid) update({ [field]: Number(e.target.value) })
                        }}
                      />
                    </label>
                  ))}
              </div>
            </div>
          )
        })}
      <button disabled={disabled} onClick={apply}>
        {t('Apply studies to .arq', 'Aplicar estudos ao .arq')}
      </button>
      <small>
        {t(
          'Apply before editing the source, then save the file.',
          'Aplique antes de editar a fonte e guarde o ficheiro.',
        )}
      </small>
    </section>
  )
}
