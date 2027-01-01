import { useEffect, useRef, useState } from 'react'
import { t } from '../web/locale'
import { terrainReview } from '../sdk/terrain'
import { grading, terrainMesh } from '../sdk/terrain-grid'
import { editPad } from '../sdk/grading-edit'
import type { TerrainGrid, Result } from '../sdk/model'

type Report = NonNullable<ReturnType<typeof terrainReview>>
type Preview = { base: string; source: string; grid: TerrainGrid; report: Report; id: string }
const sides: Record<string, string> = {
  west: t('West', 'Poente'),
  east: t('East', 'Nascente'),
  south: t('South', 'Sul'),
  north: t('North', 'Norte'),
}
const fmt = (n: number) => n.toLocaleString(t('en-GB', 'pt-PT'), { maximumFractionDigits: 3 })
function planBounds(g: TerrainGrid) {
  const xs = g.xs.length ? g.xs : g.tin!.points.map((p) => p[0])
  const ys = g.ys.length ? g.ys : g.tin!.points.map((p) => p[1])
  const x = Math.min(...xs),
    y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}
function PadPlan({ grid }: { grid: TerrainGrid }) {
  const { x, y, w, h } = planBounds(grid)
  const study = grading(grid)
  const { vertices, faces } = terrainMesh(grid, 'proposed')
  const paths = { base: '', cut: '', fill: '' }
  for (const [i, face] of faces.entries()) {
    const key = study?.changes[i] ?? 'base'
    paths[key] +=
      'M' +
      face
        .map((k) => {
          const [a, b] = vertices[k]!
          return Math.round(a * 1000) + ',' + Math.round(-b * 1000)
        })
        .join(' ') +
      'Z'
  }
  const scale = Math.max(w, h) / 160
  const margin = scale * 4
  return (
    <svg
      className="padPlan"
      role="img"
      aria-label={t('Grading relative to the base proposal', 'Modelação face à proposta de base')}
      viewBox={[x - margin, -y - h - margin, w + 2 * margin, h + 2 * margin].join(' ')}
    >
      {Object.entries({ base: '#dae5e3', cut: '#e2a56d', fill: '#55bda5' }).map(([k, color]) => (
        <path
          key={k}
          d={paths[k as keyof typeof paths]}
          fill={color}
          stroke={color}
          strokeWidth={scale / 4}
        />
      ))}
      {grid.pads?.map(({ at: [x, y], size: [w, h], id, walls }) => (
        <g key={id} stroke="#243e48">
          <rect x={x} y={-y - h} width={w} height={h} fill="none" strokeWidth={scale}>
            <title>{id}</title>
          </rect>
          {walls.map(({ side }) => (
            <line
              key={side}
              x1={side === 'east' ? x + w : x}
              x2={side === 'west' ? x : x + w}
              y1={side === 'north' ? -y - h : -y}
              y2={side === 'south' ? -y : -y - h}
              strokeWidth={3 * scale}
            />
          ))}
        </g>
      ))}
    </svg>
  )
}
function Findings({ report }: { report: Report }) {
  return (
    <>
      {report.pads.map((p) => (
        <div key={p.id}>
          <small>
            {p.id} · {fmt((report.datum + p.level) / 1000)} m · {fmt(p.changedM2)} m²{' '}
            {t('changed', 'alterados')}
          </small>
          {report.pads.length > 1 && (
            <small>
              {t('Cut / fill vs base', 'Escavação / aterro face à base')} · {fmt(p.cutM3)} /{' '}
              {fmt(p.fillM3)} m³
            </small>
          )}
          {p.walls.map((w) => (
            <small key={w.side}>
              {sides[w.side]} · {fmt(w.lengthM)} m · {t('Max height', 'Alt. máx.')}{' '}
              {fmt(w.maxHeightM)} m · {fmt(w.volumeM3)} m³
            </small>
          ))}
          {p.edge && (
            <small role="alert">
              {t(
                'Grading reaches the survey or grid edge. Check the tie-in.',
                'A modelação atinge o limite do terreno. Verifique a concordância.',
              )}
            </small>
          )}
        </div>
      ))}
    </>
  )
}
function feedback(e: unknown) {
  const text = e instanceof Error ? e.message : String(e)
  const labels: Record<string, string> = {
    'Overlapping grading zones': 'Há taludes ou plataformas sobrepostos.',
    'Pad outside proposed grid': 'A plataforma sai da grelha proposta.',
    'Pad outside surveyed TIN': 'A plataforma sai da TIN existente.',
    'Overlapping building pads': 'As plataformas sobrepõem-se.',
    'Use up to 16 distinct pad names': 'Use até 16 nomes de plataforma diferentes.',
    'Isolate the pad declaration': 'Isole a declaração da plataforma numa linha antes de a editar.',
    'A fully surveyed proposed grid': 'A proposta em grelha tem de estar totalmente dentro da TIN.',
  }
  const key = Object.keys(labels).find((k) => text.includes(k))
  return key ? t(text, labels[key]!) : text
}
export function Grading({
  grid,
  selected,
  report,
  source,
  save,
  compile,
  disabled,
}: {
  grid: TerrainGrid
  selected: string
  report: Report
  source: string
  save: (s: string) => void
  compile: (s: string) => Result
  disabled: boolean
}) {
  const [id, choose] = useState(grid.pads?.[0]?.id ?? '')
  const [preview, setPreview] = useState<Preview>()
  const [error, warn] = useState('')
  const [level, setLevel] = useState<number>()
  const panel = useRef<HTMLDetailsElement>(null)
  const output = useRef<HTMLDivElement>(null)
  const pad = grid.pads?.find((p) => p.id === id)
  const { x, y, w, h } = planBounds(grid)
  function reset() {
    setPreview(undefined)
    warn('')
  }
  useEffect(() => {
    reset()
  }, [source, disabled])
  useEffect(() => {
    setLevel(undefined)
  }, [pad])
  useEffect(() => {
    const name = selected.split('/pad/')[1]
    if (name && panel.current && grid.pads?.some((p) => p.id === name)) {
      choose(name)
      reset()
      panel.current.open = true
    }
  }, [selected])
  function review(form?: HTMLFormElement) {
    reset()
    try {
      const data = new FormData(form)
      const n = (name: string) => Number(data.get(name))
      const mm = (name: string) => Math.round(n(name) * 1000)
      const name = form ? (pad?.id ?? String(data.get('id'))) : ''
      const next = editPad(
        source,
        grid,
        pad?.id ?? '',
        form
          ? {
              id: name,
              at: [mm('px'), mm('py')],
              size: [mm('width'), mm('depth')],
              level: mm('level'),
              cut: n('cut'),
              fill: n('fill'),
              walls: Object.keys(sides)
                .filter((side) => data.get(side))
                .map((side) => ({ side, thickness: n(side) })),
            }
          : null,
      )
      const r = compile(next)
      if (!r.success) throw Error(r.diagnostics[0]?.message)
      setPreview({
        base: source,
        source: next,
        grid: r.model.routingMm!.terrain!,
        report: terrainReview(r.model)!,
        id: name,
      })
    } catch (e) {
      warn(feedback(e))
    }
    requestAnimationFrame(() => output.current?.scrollIntoView({ block: 'nearest' }))
  }
  const input = (
    key: string,
    label: string,
    value: number | undefined,
    step: number,
    min?: number,
    max?: number,
    required = true,
  ) => (
    <label key={key}>
      {label}
      <input
        type="number"
        step={step}
        name={key}
        min={min}
        max={max}
        required={required}
        defaultValue={value}
        onChange={key === 'level' ? (e) => setLevel(e.target.valueAsNumber) : undefined}
      />
    </label>
  )
  const metre = (key: string, label: string, value: number, positive = false) =>
    input(key, label + ' (m)', Math.round(value) / 1000, 0.001, positive ? 0.001 : undefined)
  const applicable = preview && preview.base === source && !disabled
  return (
    <details className="topo" data-grading ref={panel}>
      <summary>
        {t('Building pads and slopes', 'Plataformas e taludes')} · {report.pads.length}
      </summary>
      <select
        aria-label={t('Pad', 'Plataforma')}
        value={pad?.id ?? ''}
        onChange={(e) => {
          choose(e.target.value)
          reset()
        }}
      >
        <option value="">{t('+ New pad', '+ Nova plataforma')}</option>
        {grid.pads?.map((p) => <option key={p.id}>{p.id}</option>)}
      </select>
      <small>
        {t('SW corner and level relative to', 'Canto SO e cota relativos a')} {grid.floor} (
        {fmt(grid.datum / 1000)} m)
      </small>
      <form
        key={JSON.stringify(pad) ?? 'new'}
        onChange={reset}
        onSubmit={(e) => {
          e.preventDefault()
          review(e.currentTarget)
        }}
      >
        {!pad && (
          <label className="wide">
            {t('Name', 'Nome')}
            <input
              name="id"
              required
              pattern="[A-Za-z][A-Za-z0-9_]*"
              placeholder={t('Letters, digits, underscore', 'Letras, números, sublinhado')}
            />
          </label>
        )}
        {metre('px', 'X', pad?.at[0] ?? x + w / 4)}
        {metre('py', 'Y', pad?.at[1] ?? y + h / 4)}
        {metre('width', t('Width', 'Largura'), pad?.size[0] ?? w / 2, true)}
        {metre('depth', t('Depth', 'Profundidade'), pad?.size[1] ?? h / 2, true)}
        {metre('level', t('Level', 'Cota'), pad?.level ?? 0)}
        <small>
          {t('Absolute level', 'Cota absoluta')}
          <br />
          <strong>
            {Number.isNaN(level)
              ? '—'
              : fmt(grid.datum / 1000 + (level ?? (pad?.level ?? 0) / 1000)) + ' m'}
          </strong>
        </small>
        <small className="wide">
          {t(
            'Slopes · horizontal metres per vertical metre',
            'Taludes · metros horizontais por metro vertical',
          )}
        </small>
        {input('cut', t('Cut', 'Escavação'), pad?.cut ?? 2, 0.001, 0.01, 100)}
        {input('fill', t('Fill', 'Aterro'), pad?.fill ?? 2, 0.001, 0.01, 100)}
        <details className="wide" open={!!pad?.walls.length}>
          <summary>{t('Retaining walls', 'Muros de suporte')} (mm)</summary>
          <small>
            {t(
              'Enter thickness or leave empty for a slope.',
              'Indique a espessura ou deixe em branco para talude.',
            )}
          </small>
          <div className="settings">
            {Object.entries(sides).map(([side, label]) =>
              input(
                side,
                label,
                pad?.walls.find((w) => w.side === side)?.thickness,
                1,
                1,
                undefined,
                false,
              ),
            )}
          </div>
        </details>
        <button className={pad ? '' : 'wide'} type="submit" disabled={disabled}>
          {t('Preview', 'Pré-visualizar')}
        </button>
        {pad && (
          <button type="button" disabled={disabled} onClick={() => review()}>
            {t('Review removal', 'Rever remoção')}
          </button>
        )}
      </form>
      <div ref={output} aria-live="polite">
        {error && <p role="alert">{error}</p>}
        {applicable ? (
          <div className="report" data-pad-preview>
            <strong>
              {preview.id || t('Remove', 'Remover') + ' ' + id} ·{' '}
              {t('Project totals', 'Totais do projeto')}
            </strong>
            <div className="volumes">
              <div>
                {t('Cut', 'Escavação')} {fmt(report.cutM3)} → <b>{fmt(preview.report.cutM3)} m³</b>
              </div>
              <div>
                {t('Fill', 'Aterro')} {fmt(report.fillM3)} → <b>{fmt(preview.report.fillM3)} m³</b>
              </div>
            </div>
            <PadPlan grid={preview.grid} />
            <small>
              <b className="pad-cut">■ {t('Cut', 'Escavação')}</b> ·{' '}
              <b className="pad-fill">■ {t('Fill', 'Aterro')}</b>{' '}
              {t('vs base proposal', 'face à proposta de base')}
            </small>
            <Findings report={preview.report} />
            <button
              className="primary"
              data-apply-pad
              disabled={preview.source === source}
              onClick={() => {
                save(preview.source)
                choose(preview.id)
                reset()
              }}
            >
              {preview.id
                ? t('Apply pad', 'Aplicar plataforma')
                : t('Apply removal', 'Aplicar remoção')}
            </button>
          </div>
        ) : (
          <Findings report={report} />
        )}
        <small>
          {t(
            'Wall geometry only. Review structure and drainage separately.',
            'Geometria dos muros para estudo. Verifique a estrutura e a drenagem em separado.',
          )}
        </small>
      </div>
    </details>
  )
}
