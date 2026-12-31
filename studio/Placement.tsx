import type { BuildView } from '../web/construction-view'
import { useState } from 'react'
import { placement, type PlacementSpec } from '../sdk/placement'
import type { Model, Result } from '../sdk/model'
import { t } from '../web/locale'
const warnings: Record<string, string> = {
  'guide-box': t('Guide outside box', 'Guia fora da caixa'),
  access: t('Panel obstructed', 'Tampa obstruída'),
  insulation: t('Insulation gap', 'Isolamento interrompido'),
  frame: t('Frame', 'Aro'),
  box: t('Box', 'Caixa'),
  tray: t('Tray', 'Rufo'),
  'end-dam': t('End dam', 'Remate lateral'),
  'jamb-start': t('Start jamb', 'Ombreira inicial'),
  'jamb-end': t('End jamb', 'Ombreira final'),
  head: t('Head', 'Verga'),
  sill: t('Sill', 'Peitoril'),
  threshold: t('Threshold', 'Soleira'),
}
const fields = {
  boxFrontMm: t('Front insulation', 'Isolamento frontal'),
  boxRearMm: t('Rear insulation', 'Isolamento traseiro'),
  railMm: t('Guide profile', 'Perfil da guia'),
  hatchMm: t('Access panel thickness', 'Espessura da tampa inferior'),
  lapMm: t('Head membrane overlap', 'Sobreposição da membrana'),

  slopePct: t('Outward slope', 'Pendente exterior'),
  endDamMm: t('End dams', 'Remates laterais'),
  guideMm: t('Side clearance', 'Folga lateral'),
  stopGapMm: t('Bottom stop', 'Folga inferior'),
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
  view,
  change: setView,
}: {
  view: BuildView
  change: (v: BuildView) => void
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
      {row?.shutters.map((s) => {
        const percent = view.travel?.target === target ? view.travel.percent : s.closed
        return (
          <div key={s.id}>
            <label style={{ display: 'block' }}>
              {t('3D preview', 'Pré-visualização 3D')} · {percent}% ·{' '}
              {((s.travelMm * percent) / 100).toFixed(1)} mm
              <input
                style={{ width: '100%' }}
                type="range"
                min="0"
                max="100"
                step="1"
                data-ref="travel"
                value={percent}
                onChange={(e) => setView({ ...view, travel: { target, percent: +e.target.value } })}
              />
            </label>
            <button onClick={() => setView({ ...view, travel: { target, percent: s.closed } })}>
              {t('Restore model', 'Repor modelo')} · {s.closed}%
            </button>
            <div>
              {s.id} · {s.boxWidthMm} × {s.boxDepthMm} × {s.boxHeightMm} mm
            </div>
            {s.insulation.map((b) => (
              <div key={b.layer} style={{ color: b.cutMm ? '#a03f20' : 'inherit' }}>
                {b.material} · {b.remainingMm} mm {t('remaining', 'restantes')} · {b.cutMm} mm{' '}
                {t('interrupted', 'interrompidos')}
              </div>
            ))}
            {s.lining && (
              <div style={{ color: s.lining.missingMm ? '#a03f20' : '#147261' }}>
                {s.lining.material} · {s.lining.restoredMm} mm {t('restored', 'repostos')} ·{' '}
                {s.lining.missingMm} mm {t('missing', 'em falta')}
                <div>
                  {t('Box core', 'Interior da caixa')} {s.coreDepthMm} mm ·{' '}
                  {t('Panel depth', 'Profundidade da tampa')} {s.lining.accessDepthMm} mm
                </div>
              </div>
            )}
            {s.review && (
              <b role="status">
                {t('Review detail', 'Rever pormenor')} ·{' '}
                {s.issues.map((key) => warnings[key] ?? key).join(', ')}
              </b>
            )}
          </div>
        )
      })}
      {result?.drainage && (
        <p data-ref="fall">
          {t('Stone fall', 'Queda na pedra')} · {result.drainage.stoneFallMm.toFixed(2)} mm
          <br />
          {t('Fall to drip', 'Queda até à pingadeira')} ·{' '}
          {result.drainage.projectedFallMm.toFixed(2)} mm
        </p>
      )}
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
            {fields[k]} ({k === 'slopePct' ? '%' : 'mm'})
            <input
              type="number"
              min={0}
              step={k === 'slopePct' ? 'any' : 1}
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
                {s.lining && (
                  <div data-ref="continuity">
                    <svg
                      width="100%"
                      viewBox={`0 0 ${width} 28`}
                      aria-label={t('Box section', 'Corte da caixa')}
                    >
                      <rect width={s.boxDepthMm} height={24} fill="#516670" />
                      <rect x={s.lining.skin} width={s.lining.front} height={24} fill="#efc153" />
                      <rect
                        x={s.boxDepthMm - s.lining.rear}
                        width={s.lining.rear}
                        height={24}
                        fill="#efc153"
                      />
                      <rect
                        x={s.startMm}
                        width={s.endMm - s.startMm}
                        y={12}
                        height={16}
                        fill="#a6dddf"
                      />
                      {s.lining.missingMm > 0 && (
                        <rect
                          x={s.lining.skin + s.lining.front}
                          width={s.lining.missingMm}
                          height={6}
                          fill="#cd462b"
                        />
                      )}
                    </svg>
                    {t('Insulation gap', 'Falha de isolamento')} · {s.lining.missingMm} mm
                    <div>{s.issues.map((key) => warnings[key] ?? key).join(' · ')}</div>
                  </div>
                )}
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
