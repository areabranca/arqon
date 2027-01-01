import { wallIssue } from './WallComponents'
import { PadDesigner } from './PadDesigner'
import { padRing, padSides } from '../sdk/pad-geometry'
import { useEffect, useRef, useState } from 'react'
import { t } from '../web/locale'
import { terrainReview } from '../sdk/terrain'
import { grading, terrainMesh } from '../sdk/terrain-grid'
import { editPad } from '../sdk/grading-edit'
import type { TerrainGrid, Result, Room } from '../sdk/model'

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
      {grid.pads?.map((p) => {
        const pts = padRing(p)
        return (
          <g key={p.id} stroke="#243e48">
            <polygon
              points={pts.map(([x, y]) => x + ',' + -y).join(' ')}
              fill="none"
              strokeWidth={scale}
            >
              <title>{p.id}</title>
            </polygon>
            {padSides(p).map(({ side, wall }, i) => {
              const [x, y] = pts[i]!,
                [a, b] = pts[(i + 1) % pts.length]!
              return wall ? (
                <line key={side} x1={x} y1={-y} x2={a} y2={-b} strokeWidth={3 * scale} />
              ) : null
            })}
          </g>
        )
      })}
    </svg>
  )
}
function Findings({ report }: { report: Report }) {
  return (
    <>
      {report.pads.map((p) => (
        <div key={p.id}>
          <small>
            {p.id} ·{' '}
            {p.vertexLevels
              ? fmt((report.datum + Math.min(...p.vertexLevels)) / 1000) +
                ' – ' +
                fmt((report.datum + Math.max(...p.vertexLevels)) / 1000)
              : fmt((report.datum + p.level) / 1000)}{' '}
            m · {fmt(p.changedM2)} m² {t('changed', 'alterados')}
          </small>
          {report.pads.length > 1 && (
            <small>
              {t('Cut / fill vs base', 'Escavação / aterro face à base')} · {fmt(p.cutM3)} /{' '}
              {fmt(p.fillM3)} m³
            </small>
          )}
          {p.walls.map((w) => (
            <small key={w.side}>
              {sides[w.side] ?? t('Side', 'Lado') + ' ' + (1 + Number(w.side.slice(4)))} ·{' '}
              {fmt(w.lengthM)} m · {t('Max height', 'Alt. máx.')} {fmt(w.maxHeightM)} m ·{' '}
              {fmt(w.volumeM3)} m³
              {w.heights && (
                <>
                  {' '}
                  · {t('Min. heights', 'Alt. mínimas')} {fmt(w.heights[0] / 1000)} →{' '}
                  {fmt(w.heights[1] / 1000)} m
                </>
              )}
              {w.construction && (
                <>
                  {w.footing && (
                    <span className="pd-note">
                      {t('Footing', 'Sapata')} · {fmt(w.construction.footingM3)} m³
                    </span>
                  )}
                  {w.membrane && (
                    <span className="pd-note">
                      {t('Membrane', 'Membrana')} · {fmt(w.construction.membraneM2)} m²
                    </span>
                  )}
                  {w.drain && (
                    <span className="pd-note">
                      {t('Drain', 'Dreno')} · {fmt(w.construction.drainM)} m
                    </span>
                  )}
                  {w.construction.issues.map((key) => (
                    <span className="pd-note pd-wall-issue" key={key}>
                      {wallIssue(key)}
                    </span>
                  ))}
                </>
              )}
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
    'Footing must carry':
      'A sapata deve abranger a espessura do muro e a projeção interior. Reveja as dimensões.',
    'Review wall dimensions': 'Reveja as dimensões do muro em milímetros.',
    'Review drain dimensions':
      'Reveja o diâmetro, a queda e a brita. O geotêxtil exige uma camada de brita.',
    'No room for grading drain':
      'Não há espaço para o dreno junto ao canto. Reveja o lado, a espessura e a brita.',
    'No room for grading membrane': 'Não há espaço para a membrana no lado escolhido.',
    'Wall details require':
      'Este lado não tem muro visível. Indique uma altura mínima ou retire os detalhes construtivos.',
    'Boundary crosses or touches itself': 'O limite cruza-se ou toca em si próprio.',
    'Remove duplicate or collinear vertices':
      'Remova os vértices repetidos ou alinhados ou desloque-os.',
    'Conflicting grading slopes':
      'Os taludes entram em conflito com as cotas. Reveja os desníveis ou reduza a relação H/V.',
    'Use non-negative retaining wall heights':
      'Indique alturas mínimas iguais ou superiores a zero.',
    'Use a polygon boundary': 'Indique uma cota por vértice do polígono.',
    'Use an ASCII pad name':
      'O nome deve começar por uma letra e usar letras sem acentos, números e sublinhado.',
    'Incompatible grading slopes':
      'A pendente da plataforma é excessiva para estes taludes. Reduza a pendente ou a relação H/V.',
    'Degenerate grading angles': 'Reveja os ângulos do limite.',
    'Pad slope must be': 'A pendente deve estar entre −100 e 100 %.',
    'Reduce grading complexity': 'Simplifique o limite ou reduza o número de plataformas.',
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
  rooms,
  grid,
  selected,
  report,
  source,
  save,
  compile,
  disabled,
}: {
  grid: TerrainGrid
  rooms: Room[]
  selected: string
  report: Report
  source: string
  save: (s: string) => void
  compile: (s: string) => Result
  disabled: boolean
}) {
  const [drawing, draw] = useState<{ base: string; id: string }>()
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
    draw(undefined)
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
              ...(n('sx') || n('sy') ? { slope: [n('sx'), n('sy')] as [number, number] } : {}),
              cut: n('cut'),
              fill: n('fill'),
              walls: Object.keys(sides)
                .filter((side) => data.get(side))
                .map((side) => {
                  const old = pad?.walls.find((w) => w.side === side)
                  return { ...old, side, thickness: n(side) }
                }),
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
      <div className="pd-start">
        {pad && (
          <button
            type="button"
            className="primary"
            data-edit-polygon
            disabled={disabled}
            onClick={() => {
              reset()
              draw({ base: source, id: pad.id })
            }}
          >
            {t('Edit in plan', 'Editar em planta')}
          </button>
        )}
        <button
          type="button"
          data-new-polygon
          disabled={disabled}
          onClick={() => {
            reset()
            draw({ base: source, id: '' })
          }}
        >
          {t('Draw polygon', 'Desenhar polígono')}
        </button>
      </div>
      {drawing && drawing.base === source && !disabled && (
        <PadDesigner
          rooms={rooms}
          grid={grid}
          report={report}
          source={source}
          pad={grid.pads?.find((p) => p.id === drawing.id)}
          compile={compile}
          close={() => draw(undefined)}
          apply={(s, id) => {
            save(s)
            choose(id)
            reset()
            draw(undefined)
          }}
          feedback={feedback}
        />
      )}
      {pad?.boundary ? (
        <div className="report">
          <PadPlan grid={grid} />
          <small>
            {pad.boundary.length} {t('vertices', 'vértices')} ·{' '}
            {fmt(report.pads.find((p) => p.id === pad.id)!.footprintM2)} m² ·{' '}
            {pad.vertexLevels ? (
              <>
                Z {fmt((grid.datum + Math.min(...pad.vertexLevels)) / 1000)} –{' '}
                {fmt((grid.datum + Math.max(...pad.vertexLevels)) / 1000)} m
              </>
            ) : (
              <>
                X {fmt(pad.slope?.[0] ?? 0)} % · Y {fmt(pad.slope?.[1] ?? 0)} %
              </>
            )}
          </small>
          <button type="button" disabled={disabled} onClick={() => review()}>
            {t('Review removal', 'Rever remoção')}
          </button>
        </div>
      ) : (
        <>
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
            {input(
              'sx',
              t('Grade X', 'Pendente X') + ' (%)',
              pad?.slope?.[0] ?? 0,
              0.00000001,
              -100,
              100,
            )}
            {input(
              'sy',
              t('Grade Y', 'Pendente Y') + ' (%)',
              pad?.slope?.[1] ?? 0,
              0.00000001,
              -100,
              100,
            )}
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
        </>
      )}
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
