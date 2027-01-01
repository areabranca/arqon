import { Numeric } from './PadNumeric'
import { WallComponents, WallSection } from './WallComponents'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Undo2, Redo2, X, Trash2, Check, PenLine } from 'lucide-react'
import { t } from '../web/locale'
import { editPad } from '../sdk/grading-edit'
import { signedArea, rectSides, type XY } from '../sdk/pad-geometry'
import { terrainReview } from '../sdk/terrain'
import type { BuildingPad, Result, Room, TerrainGrid } from '../sdk/model'
import {
  asInput,
  draftFrom,
  movePoint,
  removePoint,
  setLevelMode,
  setZ,
  zAt,
  type Draft,
  type Edge,
} from './pad-draft'
import { WallProfile } from './WallProfile'
import { PadMap } from './PadMap'
import './pad-designer.css'

type Report = NonNullable<ReturnType<typeof terrainReview>>
type State = { draft: Draft; index: number }
type Preview = { draft: Draft; base: string; next: string; grid: TerrainGrid; report: Report }
const fmt = (n: number) => n.toLocaleString(t('en-GB', 'pt-PT'), { maximumFractionDigits: 3 })
export function PadDesigner({
  pad,
  rooms,
  source,
  grid,
  report,
  compile,
  close,
  apply,
  feedback,
}: {
  pad: BuildingPad | undefined
  rooms: Room[]
  source: string
  grid: TerrainGrid
  report: Report
  compile: (s: string) => Result
  close: () => void
  apply: (next: string, id: string) => void
  feedback: (e: unknown) => string
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    controls = useRef<HTMLDivElement>(null)
  const [state, set] = useState<State>(() => ({ draft: draftFrom(pad), index: 0 }))
  const initial = useRef(JSON.stringify(state.draft))
  const unchanged = JSON.stringify(state.draft) === initial.current
  const past = useRef<State[]>([]),
    future = useRef<State[]>([])
  const { draft: d, index: i } = state
  const [lock, pin] = useState(false)
  const [preview, setPreview] = useState<Preview>()
  const [error, warn] = useState('')
  const [invalid, block] = useState(false)
  const point = d.points[i],
    edge = d.edges[i],
    n = d.points.length
  const [detailTab, showDetails] = useState(
    !!pad?.walls.some(
      (w) => (w.side === 'edge0' || w.side === 'south') && (w.footing || w.membrane || w.drain),
    ),
  )
  const details = detailTab && edge?.kind === 'wall' && d.closed
  const next = (i + 1) % n
  const to = d.points[next]
  const span = point && to ? Math.hypot(to[0] - point[0], to[1] - point[1]) : 0
  function change(draft: Draft, index = i) {
    past.current = [...past.current.slice(-79), state]
    future.current = []
    set({ draft, index })
  }
  function undo(back: boolean) {
    const from = back ? past : future,
      to = back ? future : past
    const dest = from.current.pop()
    if (dest) {
      to.current.push(state)
      set(dest)
    }
  }
  function setEdge(e: Edge) {
    change({ ...d, edges: d.edges.map((a, j) => (j === i ? e : a)) })
  }
  function setHeights(heights: XY) {
    if (edge?.kind === 'wall') {
      const { heights: _previous, ...spec } = edge
      setEdge({ ...spec, ...(heights.some(Boolean) ? { heights } : {}) })
    }
  }
  function select(index: number) {
    set({ ...state, index })
  }
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    block(!!controls.current?.querySelector(':invalid'))
  }, [state])
  useEffect(() => {
    warn('')
    if (pad && unchanged) {
      setPreview({ base: source, draft: d, next: source, grid, report })
      return
    }
    if (!d.closed || !d.id || invalid) return
    const tmr = setTimeout(() => {
      try {
        const next = editPad(source, grid, pad?.id ?? '', asInput(d))
        const result = compile(next)
        if (!result.success) throw Error(result.diagnostics[0]?.message)
        setPreview({
          base: source,
          draft: d,
          next,
          grid: result.model.routingMm!.terrain!,
          report: terrainReview(result.model)!,
        })
      } catch (e) {
        warn(feedback(e))
      }
    }, 180)
    return () => clearTimeout(tmr)
  }, [d, source, invalid])
  const current = preview?.draft === d && preview.base === source && !invalid ? preview : undefined
  const info = current?.report.pads.find((p) => p.id === d.id)
  const wall = info?.walls.find(
    (w) =>
      w.side ===
      (current?.grid.pads?.find((p) => p.id === d.id)?.boundary ? 'edge' + i : rectSides[i]),
  )
  const message = invalid
    ? t('Review the highlighted values.', 'Reveja os campos assinalados.')
    : error ||
      (!d.closed
        ? t(
            'Select the first vertex to close the boundary.',
            'Selecione o primeiro vértice para fechar o limite.',
          )
        : !d.id
          ? t('Name the pad to calculate volumes.', 'Indique o nome para calcular os volumes.')
          : !current
            ? t('Calculating…', 'A calcular…')
            : info?.edge
              ? t('Grading reaches the survey boundary.', 'A modelação atinge o limite do terreno.')
              : '')
  const ratios = (
    r: { cut: number; fill: number },
    update: (v: { cut: number; fill: number }) => void,
    prefix = '',
  ) => (
    <div className="pd-pair">
      {(['cut', 'fill'] as const).map((key) => (
        <Numeric
          key={key}
          name={prefix + key}
          label={key === 'cut' ? t('Cut', 'Escavação') : t('Fill', 'Aterro')}
          min={0.01}
          max={100}
          value={r[key]}
          update={(v) => update({ ...r, [key]: v })}
        />
      ))}
    </div>
  )
  return createPortal(
    <dialog
      className="pad-designer"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-label={t('Edit pad in plan', 'Editar plataforma em planta')}
      onKeyDown={(e) => {
        if (
          (e.metaKey || e.ctrlKey) &&
          e.key.toLowerCase() === 'z' &&
          !(e.target instanceof HTMLInputElement)
        ) {
          e.preventDefault()
          undo(!e.shiftKey)
        }
      }}
    >
      <div className="pd-wrap">
        <header>
          <PenLine />
          <h2>{pad ? t('Edit pad', 'Editar plataforma') : t('Draw pad', 'Desenhar plataforma')}</h2>
          <span>
            {grid.id} · {grid.floor}
          </span>
          <button
            type="button"
            aria-label={t('Undo', 'Desfazer')}
            disabled={!past.current.length}
            onClick={() => undo(true)}
          >
            <Undo2 />
          </button>
          <button
            type="button"
            aria-label={t('Redo', 'Refazer')}
            disabled={!future.current.length}
            onClick={() => undo(false)}
          >
            <Redo2 />
          </button>
          <button type="button" onClick={close} aria-label={t('Cancel', 'Cancelar')}>
            <X />
          </button>
        </header>
        <div className="pd-work">
          <section className="pd-left">
            <div className="pd-strip">
              <span>
                {d.closed
                  ? t(
                      'Drag a vertex to move it or drag + to insert one. Select a side to edit it.',
                      'Arraste um vértice para o mover ou o + para inserir outro. Selecione um lado para o editar.',
                    )
                  : t('Click to mark each vertex.', 'Clique para marcar cada vértice.')}
              </span>
              {!d.closed ? (
                <button
                  type="button"
                  disabled={n < 3}
                  data-close-ring
                  onClick={() => change({ ...d, closed: true }, 0)}
                >
                  {t('Close boundary', 'Fechar limite')}
                </button>
              ) : (
                <strong>{fmt(Math.abs(signedArea(d.points)) / 1e6)} m²</strong>
              )}
            </div>
            <PadMap
              grid={grid}
              rooms={rooms}
              original={pad?.id ?? ''}
              draft={d}
              index={i}
              select={select}
              change={change}
              preview={current?.grid}
            />
            <div className="pd-legend">
              <span>{t('Cut', 'Escavação')}</span>
              <span>{t('Fill', 'Aterro')}</span>
              <span>{t('Rooms', 'Compartimentos')}</span>
              {d.edges.some((e) => e.kind === 'slope') && (
                <span>{t('Custom slopes', 'Taludes próprios')}</span>
              )}
              {d.edges.some((e) => e.kind === 'wall') && (
                <span className="pd-wall-key">{t('Walls', 'Muros')}</span>
              )}
              <small>{t('Relative to base proposal', 'Face à proposta de base')}</small>
            </div>
            {d.closed &&
              edge?.kind === 'wall' &&
              (details && point && to ? (
                <WallSection wall={wall} a={point} b={to} datum={grid.datum} />
              ) : (
                <WallProfile key={i} wall={wall} start={i + 1} end={next + 1} change={setHeights} />
              ))}
          </section>
          <div
            className="pd-controls"
            ref={controls}
            onInput={() => block(!!controls.current?.querySelector(':invalid'))}
          >
            {d.closed && edge?.kind === 'wall' && (
              <div className="pd-wall-tabs">
                <button
                  type="button"
                  disabled={invalid}
                  aria-pressed={!details}
                  onClick={() => showDetails(false)}
                >
                  {t('Pad', 'Plataforma')}
                </button>
                <button
                  type="button"
                  data-wall-details
                  disabled={invalid}
                  aria-pressed={details}
                  onClick={() => showDetails(true)}
                >
                  {t('Wall details', 'Detalhes do muro')}
                </button>
              </div>
            )}
            {details ? (
              <WallComponents
                key={i}
                edge={edge}
                wall={wall}
                draft={d}
                index={i}
                select={select}
                change={setEdge}
              />
            ) : (
              <>
                {pad ? (
                  <h3>{pad.id}</h3>
                ) : (
                  <label>
                    {t('Pad name', 'Nome da plataforma')}
                    <input
                      data-pad-name
                      name="padName"
                      placeholder={t(
                        'Letter first, no spaces',
                        'Comece por uma letra, sem espaços',
                      )}
                      pattern="[A-Za-z][A-Za-z0-9_]*"
                      value={d.id}
                      onChange={(e) => change({ ...d, id: e.target.value })}
                    />
                  </label>
                )}
                <section>
                  <h3>
                    {t('Boundary', 'Limite')} · {n} {t('vertices', 'vértices')}
                  </h3>
                  <label>
                    {t('Surface', 'Superfície')}
                    <select
                      name="levelMode"
                      value={d.levels ? 'vertices' : 'plane'}
                      onChange={(e) => change(setLevelMode(d, e.target.value === 'vertices'))}
                    >
                      <option value="plane">{t('Single plane', 'Plano único')}</option>
                      <option value="vertices">{t('Vertex levels', 'Cotas por vértice')}</option>
                    </select>
                  </label>
                  {point ? (
                    <div key={i}>
                      <div className="pd-point">
                        <select
                          aria-label={t('Vertex', 'Vértice')}
                          value={i}
                          onChange={(e) => select(+e.target.value)}
                        >
                          {d.points.map((p, j) => (
                            <option key={j} value={j}>
                              V{j + 1} · {fmt((grid.datum + zAt(d, p)) / 1000)} m
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          data-delete-point
                          disabled={d.closed && n <= 3}
                          aria-label={t('Remove vertex', 'Remover vértice')}
                          onClick={() => change(removePoint(d, i), Math.max(0, i - 1))}
                        >
                          <Trash2 />
                        </button>
                      </div>
                      <div className="pd-pair">
                        {([0, 1] as const).map((k) => (
                          <Numeric
                            key={k}
                            name={k ? 'vy' : 'vx'}
                            label={k ? 'Y (m)' : 'X (m)'}
                            value={point[k] / 1000}
                            update={(v) =>
                              change(
                                movePoint(
                                  d,
                                  i,
                                  k
                                    ? [point[0], Math.round(v * 1000)]
                                    : [Math.round(v * 1000), point[1]],
                                ),
                              )
                            }
                          />
                        ))}
                      </div>
                      <div className="pd-pair">
                        <Numeric
                          name="vz"
                          label={t('Local Z (m)', 'Cota local (m)')}
                          value={Math.round(zAt(d, point)) / 1000}
                          update={(v) => change(setZ(d, i, Math.round(v * 1000), lock))}
                        />
                        <Numeric
                          name="vzAbsolute"
                          label={t('Absolute Z (m)', 'Cota absoluta (m)')}
                          value={(grid.datum + Math.round(zAt(d, point))) / 1000}
                          update={(v) =>
                            change(setZ(d, i, Math.round(v * 1000) - grid.datum, lock))
                          }
                        />
                      </div>
                      {!d.levels && i !== 0 && (
                        <label className="pd-check">
                          <input
                            type="checkbox"
                            checked={lock}
                            onChange={(e) => pin(e.target.checked)}
                          />
                          {t('Keep V1 fixed when editing Z', 'Fixar V1 ao editar a cota')}
                        </label>
                      )}
                      <small>
                        {d.levels
                          ? t(
                              'Only V' + (i + 1) + ' changes. Dashed lines show the triangles.',
                              'Só muda V' + (i + 1) + '. O tracejado mostra a triangulação.',
                            )
                          : lock && i !== 0
                            ? t(
                                'Adjusts the plane through V1.',
                                'Ajusta a pendente a partir de V1.',
                              )
                            : t(
                                'Editing Z moves the whole plane.',
                                'Alterar a cota desloca todo o plano.',
                              )}
                      </small>
                    </div>
                  ) : (
                    <small>
                      {t(
                        'Place the first vertex on the survey.',
                        'Marque o primeiro vértice sobre o levantamento.',
                      )}
                    </small>
                  )}
                </section>
                {d.levels ? (
                  <small>
                    {t(
                      'Switching to one plane recalculates levels from V1.',
                      'Voltar ao plano único recalcula as cotas a partir de V1.',
                    )}
                  </small>
                ) : (
                  <section>
                    <h3>{t('Platform gradient', 'Pendente da plataforma')}</h3>
                    <div className="pd-pair">
                      {([0, 1] as const).map((k) => (
                        <Numeric
                          key={k}
                          name={k ? 'sy' : 'sx'}
                          label={k ? 'Y (%)' : 'X (%)'}
                          min={-100}
                          max={100}
                          step={1e-8}
                          value={d.slope[k]}
                          update={(v) =>
                            change({ ...d, slope: k ? [d.slope[0], v] : [v, d.slope[1]] })
                          }
                        />
                      ))}
                    </div>
                    <small>
                      {t(
                        'Positive values rise along the axis. V1 stays fixed.',
                        'Valores positivos sobem no sentido do eixo. V1 mantém a cota.',
                      )}
                    </small>
                  </section>
                )}
                <section>
                  <h3>{t('Side slopes · H per 1 V', 'Taludes · H por 1 V')}</h3>
                  {ratios({ cut: d.cut, fill: d.fill }, (r) => change({ ...d, ...r }))}
                  {edge && d.closed && (
                    <div className="pd-side" key={i}>
                      <label>
                        {t('Side', 'Lado')} V{i + 1} → V{next + 1}
                        {span > 0 && d.levels && (
                          <>
                            {' '}
                            · {fmt(span / 1000)} m ·{' '}
                            {fmt(((d.levels[next]! - d.levels[i]!) * 100) / span)} %
                          </>
                        )}
                        <select
                          name="edgeMode"
                          value={edge.kind}
                          onChange={(e) =>
                            setEdge(
                              e.target.value === 'wall'
                                ? { kind: 'wall', thickness: 200 }
                                : e.target.value === 'slope'
                                  ? { kind: 'slope', cut: d.cut, fill: d.fill }
                                  : { kind: 'default' },
                            )
                          }
                        >
                          <option value="default">{t('Common slopes', 'Taludes gerais')}</option>
                          <option value="slope">{t('Custom slopes', 'Taludes próprios')}</option>
                          <option value="wall">{t('Retaining wall', 'Muro de suporte')}</option>
                        </select>
                      </label>
                      {edge.kind === 'slope' &&
                        ratios(
                          { cut: edge.cut, fill: edge.fill },
                          (r) => setEdge({ kind: 'slope', ...r }),
                          'edge-',
                        )}
                      {edge.kind === 'wall' && (
                        <>
                          <Numeric
                            name="thickness"
                            value={edge.thickness}
                            step={1}
                            min={1}
                            label={t('Thickness (mm)', 'Espessura (mm)')}
                            update={(thickness) => setEdge({ ...edge, thickness })}
                          />
                          <div className="pd-height-mode">
                            <b>{t('Min. height (m)', 'Altura mínima (m)')}</b>
                            <button
                              type="button"
                              data-wall-auto
                              disabled={!edge.heights}
                              onClick={() => setHeights([0, 0])}
                            >
                              {t('Auto', 'Automática')}
                            </button>
                          </div>
                          <div className="pd-pair">
                            {([0, 1] as const).map((k) => (
                              <Numeric
                                key={k}
                                name={k ? 'wallEnd' : 'wallStart'}
                                min={0}
                                value={(edge.heights?.[k] ?? 0) / 1000}
                                label={'V' + ((k ? next : i) + 1)}
                                update={(v) => {
                                  const pair: XY = edge.heights ? [...edge.heights] : [0, 0]
                                  pair[k] = Math.round(v * 1000)
                                  setHeights(pair)
                                }}
                              />
                            ))}
                          </div>
                          <small>
                            {t(
                              'Drag the profile handles or enter minimum heights from the lower ground. Zero follows the ground difference.',
                              'Arraste os pontos do perfil ou indique alturas mínimas a partir do terreno mais baixo. Zero acompanha o desnível.',
                            )}
                          </small>
                          <button
                            type="button"
                            className="pd-wall-link"
                            disabled={invalid}
                            onClick={() => {
                              showDetails(true)
                              controls.current?.scrollTo(0, 0)
                            }}
                          >
                            {t('Footing, membrane and drain', 'Sapata, impermeabilização e dreno')}{' '}
                            →
                          </button>
                          {wall && (
                            <small data-wall-quantities>
                              {fmt(wall.lengthM)} m · {fmt(wall.areaM2)} m² · {fmt(wall.volumeM3)}{' '}
                              m³
                              {wall.returnLengthM > 0 && (
                                <>
                                  {' '}
                                  · {t('Includes returns of ', 'Inclui retornos de ')}
                                  {fmt(wall.returnLengthM)} m
                                </>
                              )}
                            </small>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
        <footer>
          <div className="pd-totals" data-pad-totals aria-live="polite">
            <div>
              <small>{t('Total cut', 'Escavação total')}</small>
              {fmt(report.cutM3)} → <b>{current ? fmt(current.report.cutM3) : '…'} m³</b>
            </div>
            <div>
              <small>{t('Total fill', 'Aterro total')}</small>
              {fmt(report.fillM3)} → <b>{current ? fmt(current.report.fillM3) : '…'} m³</b>
            </div>
          </div>
          <div className="pd-message" role={invalid || error ? 'alert' : 'status'}>
            {message}
          </div>
          <button type="button" onClick={close}>
            {t('Cancel', 'Cancelar')}
          </button>
          <button
            type="button"
            className="pd-save"
            data-apply-drawing
            disabled={!current || current.next === source || unchanged}
            onClick={() => {
              if (current) apply(current.next, d.id)
            }}
          >
            <Check />
            {t('Apply pad', 'Aplicar plataforma')}
          </button>
        </footer>
      </div>
    </dialog>,
    document.body,
  )
}
