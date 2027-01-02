import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Grid2X2,
  RotateCw,
  AlignCenterHorizontal,
  AlignCenterVertical,
  Undo2,
  X,
} from 'lucide-react'
import { t } from '../web/locale'
import { materialLabel } from '../web/labels'
import type { BillRow } from '../sdk/bill'
import {
  arrangeTiles,
  centredOrigin,
  defaultPattern,
  surfaceKey,
  tileEnds,
  validPattern,
  type TilePattern,
  type TilePatterns,
  type TileRegion,
} from '../sdk/tile-layout'
import { finishKey } from './element-names'
import { samePattern } from './tile-patterns'
import { SideLocator, TileDrawing, lengthLabel } from './TileDrawing'
import type { Model } from '../sdk/model.js'
import './tile-planner.css'

type Field = 'xMm' | 'yMm' | 'jointMm'
const fields: Field[] = ['xMm', 'yMm', 'jointMm']
const caption = (k: Field) =>
  k === 'jointMm'
    ? t('Joint', 'Junta')
    : k === 'xMm'
      ? t('Origin X', 'Origem X')
      : t('Origin Y', 'Origem Y')
const sideName = (n: number | null) =>
  n === null ? t('Floor', 'Pavimento') : t('Wall · Side ', 'Parede · Lado ') + (n + 1)
const number = (s: string) => (s.trim() ? Number(s) : NaN)

export function TilePlanner({
  model,
  rows,
  labels,
  target,
  reuse,
  apply,
  close,
}: {
  model: Model
  rows: BillRow[]
  labels: Map<string, string>
  target: string
  reuse: boolean
  apply: (changes: TilePatterns) => boolean
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    return () => d.close()
  }, [])
  const surfaces = useMemo(
    () =>
      rows.flatMap((row) =>
        (row.layouts ?? []).map((l) => {
          const id = surfaceKey(l.element, l.edge)
          const name = labels.get(l.edge === null ? finishKey(l.element) : l.element)
          const title = [
            row.floor,
            l.room,
            sideName(l.edge),
            name ?? (l.edge === null ? '' : l.element.split('.')[1]),
          ]
            .filter(Boolean)
            .join(' · ')
          return { id, title, l, row }
        }),
      ),
    [rows, labels],
  )
  const [selected, select] = useState(
    () => surfaces.find((s) => s.id === target || s.l.element === target)?.id ?? surfaces[0]?.id,
  )
  const [pending, setPending] = useState(new Map<string, TilePattern>())
  const [inputs, setInputs] = useState<Partial<Record<Field, string>>>({})
  const [error, setError] = useState(false)
  const active = surfaces.find((s) => s.id === selected)
  const title = t('Tile layout', 'Paginação')
  const cancel = (
    <button className="tile-x" aria-label={t('Close layout', 'Fechar paginação')} onClick={close}>
      <X />
    </button>
  )
  if (!active)
    return (
      <dialog className="tile-planner empty" ref={dialog} onCancel={close}>
        <div className="tile-header">
          <h2>{title}</h2>
          {cancel}
        </div>
        <p>
          {t(
            'Specify the piece dimensions on the finish material, e.g. ',
            'Indique o formato da peça no material do pavimento ou revestimento, por exemplo ',
          )}
          <code>tile (1200 mm, 2800 mm)</code>.
        </p>
      </dialog>
    )
  const { id, l: base, row } = active
  const room = model.floors
    .find((floor) => floor.name === row.floor)
    ?.rooms.find((r) => r.name === base.room)
  const p = pending.get(id) ?? base.pattern
  const regions: TileRegion[] = []
  const l = arrangeTiles(base, p, reuse, regions)
  const { widthMm: w, heightMm: h, tileWidthMm: a, tileHeightMm: b, visibleHeightMm: v } = l
  const gap = p.jointMm
  const tx = tileEnds(w, a, p.xMm, gap),
    ty = tileEnds(v, b, p.yMm, gap)
  const valid = (q: TilePattern) =>
    validPattern(q) && q.xMm <= w && q.yMm <= h && q.jointMm < Math.min(a, b)
  const limits = { xMm: w, yMm: h, jointMm: Math.min(50, a - 0.1, b - 0.1) }
  const draft = { ...p }
  for (const key of fields) if (inputs[key] !== undefined) draft[key] = number(inputs[key]!)
  const ready = valid(draft)
  const update = (next: TilePattern) => {
    if (!valid(next)) return
    const map = new Map(pending)
    if (samePattern(base.pattern, next)) map.delete(id)
    else map.set(id, next)
    setPending(map)
    setError(false)
  }
  const change = (patch: Partial<TilePattern>) => {
    const next = { ...p, ...patch }
    setInputs({})
    update(next)
  }
  const field = (key: Field) => (
    <label className="tile-number">
      {caption(key)}
      <div>
        <input
          type="number"
          aria-label={caption(key) + ' (mm)'}
          min={0}
          step={0.1}
          max={limits[key]}
          value={inputs[key] ?? p[key]}
          aria-invalid={
            !validPattern({ ...defaultPattern, [key]: draft[key] }) || draft[key] > limits[key]
          }
          onChange={(e) => {
            const value = e.target.value
            setInputs({ ...inputs, [key]: value })
            update({ ...draft, [key]: number(value) })
          }}
        />
        <span>mm</span>
      </div>
    </label>
  )
  const centreX = centredOrigin(w, a, gap),
    centreY = centredOrigin(v, b, gap)
  const before = base.pieces - base.reused
  const stock = l.pieces - l.reused
  const rowStock = (row.layouts ?? []).reduce((sum, item) => {
    const key = surfaceKey(item.element, item.edge)
    const alt = pending.get(key)
    const value = item === base ? l : alt ? arrangeTiles(item, alt, reuse) : item
    return sum + value.pieces - value.reused
  }, 0)
  const order = Math.ceil(Number((rowStock * (1 + (row.marginPercent ?? 0) / 100)).toFixed(6)))
  const jointAtEdge = tx.first === 0 || tx.last === 0 || ty.first === 0 || ty.last === 0
  return (
    <dialog className="tile-planner" ref={dialog} aria-label={title} onCancel={close}>
      <div className="tile-header">
        <Grid2X2 />
        <h2>{title}</h2>
        <select
          aria-label={t('Surface', 'Superfície')}
          value={id}
          disabled={!ready && !base.areaOnly}
          onChange={(e) => {
            select(e.target.value)
            setInputs({})
            setError(false)
          }}
        >
          {surfaces.map((s) => (
            <option key={s.id} value={s.id}>
              {pending.has(s.id) ? '● ' : ''}
              {s.title}
            </option>
          ))}
        </select>
        {cancel}
      </div>
      {base.areaOnly ? (
        <p>
          {t(
            'This surface only has an area estimate. Check cuts on the drawing.',
            'Esta superfície tem apenas uma estimativa por área. Reveja os recortes no desenho.',
          )}
        </p>
      ) : (
        <div className="tile-body">
          <div className="tile-preview">
            <div className="tile-meta">
              <strong>
                {room && l.edge !== null && <SideLocator room={room} edge={l.edge} />}
                {l.edge === null
                  ? t('Floor plan', 'Planta')
                  : t('Interior elevation', 'Alçado interior')}
              </strong>
              <span>{t('Click or drag the blue origin', 'Clique ou arraste a origem azul')}</span>
            </div>
            <TileDrawing layout={l} regions={regions} move={(xMm, yMm) => change({ xMm, yMm })} />
            <div className="tile-key">
              <span>{t('Whole piece', 'Peça inteira')}</span>
              <span>{t('Cut piece', 'Peça cortada')}</span>
              <span>{t('Origin', 'Origem')}</span>
              <span>{t('Dimensions in mm', 'Cotas em mm')}</span>
            </div>
          </div>
          <div className="tile-settings">
            <div className="tile-material">
              <strong title={row.material ?? ''}>
                {row.material ? materialLabel(row.material) : '—'}
              </strong>
              <span>
                {a} × {b} mm
              </span>
            </div>
            <div className="tile-fields">
              <div className="tile-rotate">
                {t('Orientation', 'Orientação')}
                <div>
                  {([0, 90] as const).map((angle) => (
                    <button
                      key={angle}
                      aria-pressed={p.rotation === angle}
                      onClick={() => change({ rotation: angle })}
                    >
                      {angle === 90 && <RotateCw />}
                      {angle}°
                    </button>
                  ))}
                </div>
              </div>
              {field('jointMm')}
              {field('xMm')}
              {field('yMm')}
            </div>
            <p>
              {t(
                'Measure from the lower left. The grid repeats in both directions.',
                'Meça a partir do canto inferior esquerdo. A grelha repete-se nos dois sentidos.',
              )}
            </p>
            <div className="tile-align">
              <button onClick={() => change({ xMm: centreX })}>
                <AlignCenterHorizontal />
                {t('Centre X', 'Centrar X')}
              </button>
              <button onClick={() => change({ yMm: centreY })}>
                <AlignCenterVertical />
                {t('Centre Y', 'Centrar Y')}
              </button>
              <button onClick={() => change({ xMm: centreX, yMm: centreY })}>
                {t('Balance cuts', 'Equilibrar remates')}
              </button>
              <button onClick={() => change({ xMm: 0, yMm: 0 })}>
                {t('Start at corner', 'Começar no canto')}
              </button>
            </div>
            {!ready && (
              <p role="alert">
                {t(
                  'Use tenths of a mm, an origin inside the face and a joint up to ',
                  'Use décimas de mm, uma origem dentro da face e uma junta até ',
                )}
                {lengthLabel(limits.jointMm)} mm.
              </p>
            )}
            <div className="tile-review" aria-live="polite">
              <strong>{t('Edge pieces', 'Peças nos extremos')}</strong>
              <div>
                <span>{t('Left / right', 'Esquerda / direita')}</span>
                <b>
                  {lengthLabel(tx.first)} / {lengthLabel(tx.last)} mm
                </b>
              </div>
              <div>
                <span>{t('Bottom / top', 'Em baixo / em cima')}</span>
                <b>
                  {lengthLabel(ty.first)} / {lengthLabel(ty.last)} mm
                </b>
              </div>
              {l.topTrimMm > 0 && (
                <p className="tile-trim">
                  {t('Top strip of ', 'Remate superior de ')}
                  <b>{lengthLabel(l.topTrimMm / 10)} cm</b>
                </p>
              )}
              {jointAtEdge && (
                <p className="tile-trim">
                  {t(
                    'A perimeter lands in a joint. Check the origin.',
                    'Uma junta coincide com o limite. Reveja a origem.',
                  )}
                </p>
              )}
              {l.partialCeiling && (
                <p>{t('Check the partial ceiling.', 'Confirme o teto falso parcial.')}</p>
              )}
              {v < h && (
                <p>
                  {t('Visible up to ', 'Visível até ')}
                  {lengthLabel(v)} mm.{' '}
                  {t(
                    'Stock includes the shaded area above.',
                    'A compra inclui a zona acima do tracejado.',
                  )}
                </p>
              )}
              {l.edge === null && l.holes.length > 0 && (
                <p>
                  {t(
                    'Dimensions refer to the enclosing rectangle.',
                    'Cotas relativas ao retângulo envolvente.',
                  )}
                </p>
              )}
            </div>
            <div className="tile-review tile-stock">
              <div>
                <span>{t('Cut pieces', 'Peças cortadas')}</span>
                <b>{l.cuts}</b>
              </div>
              <div>
                <span>{t('New pieces on this face', 'Peças novas nesta face')}</span>
                <b>
                  {before !== stock && before + ' → '}
                  {stock}
                </b>
              </div>
              <div
                title={t(
                  'Total on this bill line with margin',
                  'Total da linha do mapa com a margem',
                )}
              >
                <span>
                  {t('Order for this line', 'Compra nesta linha')} (+{row.marginPercent}%)
                </span>
                <b>
                  {order !== row.pieces && row.pieces + ' → '}
                  {order}
                </b>
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="tile-footer">
        <button onClick={() => change(defaultPattern)} disabled={base.areaOnly}>
          <Undo2 />
          {t('Reset face', 'Repor face')}
        </button>
        {error ? (
          <span role="alert">
            {t('Check the draft and its size.', 'Confirme o rascunho e o tamanho do ficheiro.')}
          </span>
        ) : (
          <span>
            {pending.size > 0
              ? pending.size === 1
                ? t('1 surface changed', '1 superfície alterada')
                : pending.size + t(' surfaces changed', ' superfícies alteradas')
              : t('Preview', 'Pré-visualização')}
          </span>
        )}
        <button onClick={close}>{t('Cancel', 'Cancelar')}</button>
        <button
          className="tile-apply"
          disabled={!pending.size || !ready}
          onClick={() => {
            if (apply(pending)) close()
            else setError(true)
          }}
        >
          {t('Apply to draft', 'Aplicar ao rascunho')}
        </button>
      </div>
    </dialog>
  )
}
