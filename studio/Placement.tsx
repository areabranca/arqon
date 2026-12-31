import { useState } from 'react'
import { placement, type PlacementSpec } from '../sdk/placement'
import type { Model, Result } from '../sdk/model'
import { t } from '../web/locale'
const fields = {
  setbackMm: t('Setback', 'Recuo'),
  depthMm: t('Profile depth', 'Profundidade do aro'),
  subframeMm: t('Subframe', 'Pré-aro'),
  sealMm: t('Seal', 'Vedante'),
  flashingMm: t('Sheet thickness', 'Espessura do rufo'),
  projectionMm: t('Projection', 'Projeção exterior'),
  dripMm: t('Drip', 'Pingadeira'),
}
function lookup(m: Model, target: string) {
  const [floor, wall, id] = target.split('/')
  const w = m.floors.find((f) => f.name === floor)?.walls.find((w) => w.id === wall)
  const o = w?.openings.find((o) => o.id === id)
  return { width: Math.round((w?.thickness ?? 0) * 1000), row: o && placement(o) }
}
export function Placement({
  model,
  source,
  save,
  compile,
  disabled,
  target,
}: {
  model: Model
  source: string
  save: (s: string) => void
  compile: (s: string) => Result
  disabled: boolean
  target: string
}) {
  const { width, row } = lookup(model, target)
  const depth = Math.min(width, 85)
  const [spec, update] = useState<PlacementSpec>(
    row?.spec ?? {
      target,
      face: 'exterior',
      setbackMm: Math.floor((width - depth) / 2),
      depthMm: depth,
    },
  )
  const [error, warn] = useState('')
  const [preview, set] = useState<{ next: string; info: NonNullable<typeof row> }>()
  const result = preview?.info ?? row
  function change(value: PlacementSpec) {
    update(value)
    set(undefined)
    warn('')
  }
  function review() {
    const lines = source.split('\n'),
      line = '// @placement ' + JSON.stringify(spec)
    if (row) lines[row.line - 1] = line
    else lines.push(line)
    const next = lines.join('\n'),
      r = compile(next)
    if (!r.success) return warn(r.diagnostics[0]?.message ?? 'Error')
    const info = lookup(r.model, target).row
    if (info) set({ next, info })
    else warn(target)
  }
  return (
    <details className="placement" open={!!row}>
      <summary>{t('Frame placement', 'Posição da caixilharia')}</summary>
      <fieldset disabled={disabled} style={{ padding: 0, border: 0, minWidth: 0 }}>
        <label>
          {t('Face', 'Face')}
          <select
            data-ref="face"
            value={spec.face}
            onChange={(e) =>
              change({
                ...spec,
                face: e.target.value as PlacementSpec['face'],
                setbackMm: width - spec.depthMm - spec.setbackMm,
              })
            }
          >
            <option value="exterior">Exterior</option>
            <option value="interior">Interior</option>
          </select>
        </label>
        {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => (
          <label key={k}>
            {fields[k]} (mm)
            <input
              type="number"
              min={0}
              data-ref={k}
              value={spec[k] ?? 0}
              onChange={(e) => change({ ...spec, [k]: Number(e.target.value) })}
            />
          </label>
        ))}
        <button data-ref="review" onClick={review}>
          {t('Preview dimensions', 'Pré-visualizar cotas')}
        </button>
        {error && <div role="alert">{error}</div>}
        {result && (
          <div data-ref="dimensions">
            <strong>{preview ? t('Preview', 'Proposta') : t('Current', 'Atual')}</strong> ·{' '}
            {result.outerMm} + {result.spec.depthMm} + {result.innerMm} = {width} mm
            <svg
              viewBox={`0 0 ${width} 31`}
              width="100%"
              aria-label={t('Exterior on left', 'Exterior à esquerda')}
            >
              <rect width={width} height="20" fill="#e1e9e6" />
              <rect x={result.outerMm} width={result.spec.depthMm} height="20" fill="#345459" />
              <rect
                x={result.stopMm}
                width={result.outerMm - result.stopMm}
                height="20"
                fill="#ce9451"
              />
            </svg>
            {result.shutters.map((s) => (
              <div key={s.id}>
                {s.id} ·{' '}
                {s.review
                  ? t('Review interference', 'Rever interferência')
                  : t('Clear in projection', 'Livre em projeção')}{' '}
                · {s.curtainClearanceMm} mm
              </div>
            ))}
          </div>
        )}
        {preview && (
          <button data-ref="apply" onClick={() => save(preview.next)}>
            {t('Apply placement', 'Aplicar posição')}
          </button>
        )}
      </fieldset>
    </details>
  )
}
