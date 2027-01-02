import { useEffect, useMemo, useRef, useState } from 'react'
import { Grid2X2, AlignCenterHorizontal, AlignCenterVertical, Undo2, X } from 'lucide-react'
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
import { roomSurfaces } from '../sdk/surfaces'
import { tileAngle, floorAlignments } from '../sdk/tile-angle'
import { finishKey } from './element-names'
import { samePattern } from './tile-patterns'
import { SideLocator, TileDrawing, lengthLabel } from './TileDrawing'
import { TileRoom } from './TileRoom'
import { WallZones, type ZoneEditor } from './WallZones'
import type { Model } from '../sdk/model.js'
import './tile-planner.css'

type Field = Exclude<keyof TilePattern, 'alignSide'>
const fields: Field[] = ['xMm', 'yMm', 'jointMm', 'rotation']
const caption = (k: Field) =>
  k === 'rotation'
    ? t('Angle', 'Ângulo')
    : k === 'jointMm'
      ? t('Joint', 'Junta')
      : k === 'xMm'
        ? t('Origin X', 'Origem X')
        : t('Origin Y', 'Origem Y')
const sideName = (n: number | null) =>
  n === null ? t('Floor', 'Pavimento') : t('Wall · Side ', 'Parede · Lado ') + (n + 1)
const number = (s: string) => (s.trim() ? Number(s.replace(',', '.')) : NaN)

export function TilePlanner({
  model,
  rows,
  labels,
  target,
  reuse,
  apply,
  source,
  commitZones,
  close,
}: ZoneEditor & {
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
  const [threeD, show3D] = useState(false)
  const [zones, showZones] = useState<string | null>(() =>
    !surfaces.some((s) => s.l.element === target || s.id === target) &&
    model.floors.some((f) => f.tiling?.some((q) => f.name + '.' + q.id === target))
      ? target
      : null,
  )
  const [inputs, setInputs] = useState<Partial<Record<Field, string>>>({})
  const [error, setError] = useState(false)
  const active = surfaces.find((s) => s.id === selected)
  const title = t('Tile layout', 'Paginação')
  const canEditZones =
    model.materials.some((m) => m.unit !== 'm') &&
    model.floors.some((f) => f.rooms.some((r) => r.kind === 'room'))
  if (canEditZones && (zones || !active))
    return (
      <dialog
        className="tile-planner"
        ref={dialog}
        onCancel={close}
        aria-label={t('Wall finishes', 'Zonas da parede')}
      >
        <WallZones
          model={model}
          target={zones ?? target}
          source={source}
          commitZones={commitZones}
          close={close}
          back={
            active
              ? (key) => {
                  if (surfaces.some((s) => s.id === key)) select(key)
                  setInputs({})
                  showZones(null)
                }
              : close
          }
        />
      </dialog>
    )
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
  const floor = model.floors.find((floor) => floor.name === row.floor)!
  const room = floor.rooms.find((r) => r.name === base.room)!
  const p = pending.get(id) ?? base.pattern
  const regions: TileRegion[] = []
  const l = arrangeTiles(base, p, reuse, regions)
  const { widthMm: w, heightMm: h, tileWidthMm: a, tileHeightMm: b, visibleHeightMm: v } = l
  const gap = p.jointMm
  const { angle, swap } = tileAngle(p.rotation)
  const diagonal = angle !== 0
  const edges = l.edge === null ? roomSurfaces(floor, room).edges : []
  const size: [number, number] = swap ? [b, a] : [a, b]
  const walls = floorAlignments(edges, size, gap)
  const aligned = walls.findIndex((q) => q.alignSide === p.alignSide)
  const tx = tileEnds(w, a, p.xMm, gap),
    ty = tileEnds(v, b, p.yMm, gap)
  const valid = (q: TilePattern) =>
    validPattern(q) && q.xMm <= w && q.yMm <= h && q.jointMm < Math.min(a, b)
  const limits = { rotation: Infinity, xMm: w, yMm: h, jointMm: Math.min(50, a - 0.1, b - 0.1) }
  const draft = { ...p }
  for (const key of fields) if (inputs[key] !== undefined) draft[key] = number(inputs[key]!)
  const ready = valid(draft) && !(l.areaOnly && !base.areaOnly)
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
    if (!patch.alignSide) delete next.alignSide
    setInputs({})
    update(next)
  }
  const field = (key: Field) => (
    <label className="tile-number">
      {caption(key)}
      <div>
        <input
          type={key === 'rotation' ? 'text' : 'number'}
          inputMode="decimal"
          aria-label={caption(key) + (key === 'rotation' ? ' (°)' : ' (mm)')}
          min={key === 'rotation' ? undefined : 0}
          step={key === 'rotation' ? undefined : 0.1}
          max={key === 'rotation' ? undefined : limits[key]}
          value={inputs[key] ?? (key === 'rotation' ? Number(p.rotation.toFixed(5)) : p[key])}
          aria-invalid={
            !validPattern({ ...defaultPattern, [key]: draft[key] }) || draft[key] > limits[key]
          }
          onChange={(e) => {
            const value = e.target.value
            setInputs({ ...inputs, [key]: value })
            const next = { ...draft, [key]: number(value) }
            if (key !== 'jointMm') delete next.alignSide
            else if (aligned >= 0) {
              update(floorAlignments(edges, size, next.jointMm)[aligned]!)
              return
            }
            update(next)
          }}
        />
        <span>{key === 'rotation' ? '°' : 'mm'}</span>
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
        <div className="tile-mode">
          <button aria-pressed={!threeD} onClick={() => show3D(false)}>
            2D
          </button>
          <button aria-pressed={threeD} onClick={() => show3D(true)}>
            3D
          </button>
        </div>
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
        {canEditZones && (
          <button
            className="zone-open"
            disabled={!!pending.size || !ready}
            title={
              pending.size
                ? t('Apply or cancel the layout first', 'Aplique ou cancele a paginação primeiro')
                : undefined
            }
            onClick={() => showZones(id)}
          >
            {t('Wall finishes', 'Zonas da parede')}
          </button>
        )}
        {cancel}
      </div>
      {l.areaOnly ? (
        <p>
          {base.areaOnly
            ? t(
                'This surface only has an area estimate. Check cuts on the drawing.',
                'Esta superfície tem apenas uma estimativa por área. Reveja os recortes no desenho.',
              )
            : t(
                'This grid is too complex to count reliably. Reset this face to continue.',
                'Esta grelha é demasiado complexa para contar as peças. Reponha a face para continuar.',
              )}
        </p>
      ) : (
        <div className="tile-body">
          <div className="tile-preview">
            <div className="tile-meta">
              <strong>
                {(l.edge !== null || aligned >= 0) && (
                  <SideLocator room={room} edge={l.edge ?? aligned} />
                )}
                {threeD
                  ? room.name
                  : l.edge === null
                    ? t('Floor plan', 'Planta')
                    : t('Interior elevation', 'Alçado interior')}
              </strong>
              <span>
                {threeD
                  ? t(
                      'Drag to orbit · Scroll to zoom · Click a finish',
                      'Arraste para rodar · Roda para ampliar · Clique numa face',
                    )
                  : t('Click or drag the blue origin', 'Clique ou arraste a origem azul')}
              </span>
            </div>
            {threeD ? (
              <TileRoom
                materials={model.materials}
                floor={floor}
                room={room}
                active={id}
                changes={pending}
                layouts={surfaces
                  .filter((s) => s.row.floor === row.floor && s.l.room === base.room)
                  .map((s) => s.l)}
                select={(id) => {
                  if (ready) {
                    select(id)
                    setInputs({})
                    setError(false)
                  }
                }}
              />
            ) : (
              <TileDrawing layout={l} regions={regions} move={(xMm, yMm) => change({ xMm, yMm })} />
            )}
            <div className="tile-key">
              <span>{t('Whole piece', 'Peça inteira')}</span>
              <span>{t('Cut piece', 'Peça cortada')}</span>
              {!threeD && <span>{t('Origin', 'Origem')}</span>}
              <span>
                {threeD
                  ? t('Selected face in colour', 'Face selecionada a cores')
                  : t('Dimensions in mm', 'Cotas em mm')}
              </span>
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
              {field('rotation')}
              {field('jointMm')}
              <div className="tile-rotate">
                {[0, 45, 90].map((angle) => (
                  <button
                    key={angle}
                    aria-pressed={p.rotation === angle}
                    onClick={() => change({ rotation: angle })}
                  >
                    {angle}°
                  </button>
                ))}
              </div>
              {walls.length > 0 ? (
                <select
                  className="tile-wall"
                  aria-label={t('Align to wall', 'Alinhar com parede')}
                  value={aligned}
                  onChange={(e) => change(walls[Number(e.target.value)] ?? {})}
                >
                  <option value={-1}>
                    {aligned >= 0
                      ? t('Free angle', 'Ângulo livre')
                      : t('Align to wall', 'Alinhar com parede')}
                  </option>
                  {walls.map((q, i) => (
                    <option value={i} key={i}>
                      {t('Side ', 'Lado ')}
                      {i + 1} · {lengthLabel(q.rotation)}°
                    </option>
                  ))}
                </select>
              ) : (
                <span className="tile-angle-hint">{t('In elevation', 'No alçado interior')}</span>
              )}
              {field('xMm')}
              {field('yMm')}
            </div>
            <p>
              {aligned >= 0
                ? t(
                    'The grid follows this wall. Changing the angle or origin unlinks it.',
                    'A grelha acompanha esta parede. Alterar o ângulo ou a origem desliga o alinhamento.',
                  )
                : l.edge === null
                  ? t(
                      'Pick a wall to set the angle and origin. Move the origin to adjust cuts.',
                      'Escolha uma parede para definir o ângulo e a origem. Mova a origem para ajustar os recortes.',
                    )
                  : t(
                      'Positive angles turn counterclockwise about the blue origin.',
                      'Os ângulos positivos rodam no sentido anti-horário em torno da origem azul.',
                    )}
            </p>
            {p.alignSide && aligned < 0 && (
              <p role="alert">
                {t(
                  'The linked side no longer exists. Check the stored angle and origin.',
                  'O lado associado já não existe. Confirme o ângulo e a origem guardados.',
                )}
              </p>
            )}
            <div className="tile-align">
              {diagonal ? (
                <button onClick={() => change({ xMm: w / 2, yMm: v / 2 })}>
                  {t('Centre origin', 'Centrar origem')}
                </button>
              ) : (
                <>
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
                </>
              )}
              <button onClick={() => change({ xMm: 0, yMm: 0 })}>
                {t('Start at corner', 'Começar no canto')}
              </button>
            </div>
            {!ready && (
              <p role="alert">
                {!Number.isFinite(draft.rotation) ? (
                  t('Enter an angle in degrees.', 'Indique um ângulo em graus.')
                ) : (
                  <>
                    {t(
                      'Use tenths of a mm, an origin inside the face and a joint up to ',
                      'Use décimas de mm, uma origem dentro da face e uma junta até ',
                    )}
                    {lengthLabel(limits.jointMm)} mm.
                  </>
                )}
              </p>
            )}
            <div className="tile-review" aria-live="polite">
              {diagonal ? (
                <div>
                  <span>
                    {l.edge === null
                      ? t('Perimeter cuts', 'Remates no perímetro')
                      : t('Top cuts', 'Remates superiores')}
                  </span>
                  <b>{t('Variable', 'Variáveis')}</b>
                </div>
              ) : (
                <>
                  <strong>
                    {l.boundary
                      ? t('Grid at bounding edges', 'Grelha no retângulo envolvente')
                      : t('Edge pieces', 'Peças nos extremos')}
                  </strong>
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
                </>
              )}
              {l.partialCeiling && (
                <p>{t('Check the partial ceiling.', 'Confirme o teto falso parcial.')}</p>
              )}
              {v < h && (
                <p>
                  {t('Visible up to ', 'Visível até ')}
                  {lengthLabel(v)} mm.{' '}
                  {threeD
                    ? t(
                        'The 3D view shows the full tiling height.',
                        'A vista 3D mostra toda a altura revestida.',
                      )
                    : t(
                        'Stock includes the shaded area above.',
                        'A compra inclui a zona acima do tracejado.',
                      )}
                </p>
              )}
              {!diagonal && l.edge === null && (l.boundary || l.holes.length > 0) && (
                <p>
                  {l.boundary
                    ? t(
                        'Cut pieces follow the angled boundary. Dimensions above refer to the grid.',
                        'Os recortes seguem o contorno oblíquo. As cotas acima referem-se à grelha.',
                      )
                    : t(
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
