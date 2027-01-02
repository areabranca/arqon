import { useMemo, useState } from 'react'
import { Columns2, Rows2, Plus, Trash2, PanelsTopLeft, X } from 'lucide-react'
import type { Model } from '../sdk/model.js'
import type { TextEdit } from '../sdk/room-edit.js'
import { tiledSurfaces } from '../sdk/surfaces.js'
import { t, locale } from '../web/locale'
import { materialLabel } from '../web/labels'
import { SideLocator } from './TileDrawing'
import { elevation, sameZone, zoneConflict, zoneEdits, zoneDividers, type Zone } from './wall-zones'
import './wall-zones.css'

export interface ZoneEditor {
  source: string
  commitZones: (edits: TextEdit[]) => string
}
type Props = ZoneEditor & {
  model: Model
  target: string
  back: (key: string) => void
  close: () => void
}
const area = (m2: number) =>
  m2.toLocaleString(locale() === 'pt' ? 'pt-PT' : 'en-GB', { maximumFractionDigits: 3 }) + ' m²'

export function WallZones({ model, target, source, commitZones, close, back }: Props) {
  const materials = model.materials.filter((m) => m.unit !== 'm')
  const rooms = useMemo(
    () =>
      model.floors.flatMap((floor) =>
        floor.rooms
          .filter((r) => r.kind === 'room')
          .map((room) => ({
            floor,
            room,
            name: floor.name + '.' + room.name,
            host: floor.tiling?.find(
              (q) => q.room === room.name && target.split('/')[0] === floor.name + '.' + q.id,
            ),
          })),
      ),
    [model, target],
  )
  const first = rooms.find((q) => q.host || target.split('/')[0] === q.name) ?? rooms[0]!
  const [name, setName] = useState(first.name)
  const { floor, room, host } = rooms.find((q) => q.name === name)!
  const [side, setSide] = useState(
    first.host ? Number(target.split('/')[1] ?? first.host.edges[0]! + 1) - 1 : 0,
  )
  const wall = useMemo(() => elevation(floor, room, side), [floor, room, side])
  const [draft, setDraft] = useState<Zone[] | null>(null)
  const [current, select] = useState(
    Math.max(
      0,
      wall.zones.findIndex((q) => q.original === host),
    ),
  )
  const [error, setError] = useState('')
  const zones = draft ?? wall.zones
  const z = zones[current]
  const dirty =
    zones.length !== wall.zones.length || zones.some((q, i) => !sameZone(q, wall.zones[i]!))
  const conflict = zoneConflict(wall, zones)
  const dividers = conflict ? [] : zoneDividers(zones, current)
  const shared = (q: Zone) => q.original && q.original.edges.length > 1
  const needsId = (q: Zone) =>
    !/^[A-Za-z][A-Za-z0-9_]*$/.test(q.id) ||
    zones.some((r) => r !== q && r.id === q.id) ||
    (shared(q) &&
      q.id === q.original?.id &&
      !sameZone(q, wall.zones.find((w) => w.original === q.original)!))
  const problem =
    conflict === 'bounds'
      ? t(
          'Keep zones inside the finished wall. Use whole mm.',
          'Respeite os limites da parede acabada e use mm inteiros.',
        )
      : conflict === 'overlap'
        ? t('Zones overlap. Adjust the boundaries.', 'Há zonas sobrepostas. Ajuste os limites.')
        : zones.some(needsId)
          ? t(
              'Give each new or detached zone a unique ID starting with a letter.',
              'Indique um ID único para cada zona nova ou separada. Comece por uma letra.',
            )
          : error
  const change = (next: Zone[], index = current) => {
    setError('')
    setDraft(next)
    select(index)
  }
  const update = (patch: Partial<Zone>) =>
    change(zones.map((q, i) => (i === current ? { ...q, ...patch } : q)))
  const reset = () => {
    setError('')
    setDraft(null)
    select(0)
  }
  function add() {
    // Prefer a free rectangle next to an existing zone.
    const xs = [...new Set([0, ...zones.map((q) => q.left + q.width)])].sort((a, b) => a - b)
    const ys = [...new Set([0, ...zones.map((q) => q.base + q.height)])].sort((a, b) => a - b)
    for (const base of ys)
      for (const left of xs) {
        let width = wall.width - left,
          height = wall.height - base
        for (const q of zones)
          if (q.left >= left && q.base <= base && q.base + q.height > base)
            width = Math.min(width, q.left - left)
        for (const q of zones)
          if (q.base >= base && q.left < left + width && q.left + q.width > left)
            height = Math.min(height, q.base - base)
        const next = { id: '', material: materials[0]!.id, base, left, width, height }
        if (!zoneConflict(wall, [...zones, next])) {
          change([...zones, next], zones.length)
          return
        }
      }
    setError(
      t(
        'The wall is full. Split a zone or reduce its size.',
        'A parede está preenchida. Divida uma zona ou reduza a sua dimensão.',
      ),
    )
  }
  function split(axis: 'width' | 'height') {
    if (!z) return
    const a = Math.floor(z[axis] / 2)
    const second = {
      id: '',
      material: z.material,
      left: z.left,
      base: z.base,
      width: z.width,
      height: z.height,
      [axis]: z[axis] - a,
      [axis === 'width' ? 'left' : 'base']: (axis === 'width' ? z.left : z.base) + a,
    }
    const next = zones.slice()
    next.splice(current, 1, { ...z, [axis]: a }, second)
    change(next, current + 1)
  }
  function submit() {
    try {
      const edits = zoneEdits(source, wall, zones)
      const message = commitZones(edits)
      if (!message) close()
      else setError(message)
    } catch (e) {
      setError(
        e instanceof Error && e.message === 'id'
          ? t('Use a new ID on this floor.', 'Escolha um ID livre neste piso.')
          : t(
              'Edit the source directly to preserve expressions or comments.',
              'Edite a fonte diretamente para preservar as expressões ou comentários.',
            ),
      )
    }
  }
  const sizes = zones.map((q) =>
    conflict
      ? 0
      : tiledSurfaces(floor, {
          id: q.id,
          material: q.material,
          edges: [side],
          room: room.name,
          offset: q.left / 1000,
          width: q.width / 1000,
          base: q.base / 1000,
          height: q.height / 1000,
        })[0]!.area,
  )
  const swatch = (q: Zone) => materials.find((m) => m.id === q.material)?.color ?? '#ddd'
  const scale = Math.min(560 / wall.width, 344 / wall.height)
  const W = wall.width * scale,
    H = wall.height * scale
  const field = (key: 'left' | 'base' | 'width' | 'height', label: string) =>
    z && (
      <label className="tile-number">
        {label}
        <div>
          <input
            aria-label={label + ' (mm)'}
            type="number"
            step={1}
            min={key === 'left' || key === 'base' ? 0 : 1}
            value={Number.isFinite(z[key]) ? z[key] : ''}
            onChange={(e) => update({ [key]: e.target.valueAsNumber })}
          />
          <span>mm</span>
        </div>
      </label>
    )
  return (
    <>
      <div className="tile-header">
        <PanelsTopLeft />
        <h2>{t('Wall finishes', 'Zonas da parede')}</h2>
        <select
          aria-label={t('Room', 'Compartimento')}
          disabled={dirty}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setSide(0)
            reset()
          }}
        >
          {rooms.map((r) => (
            <option key={r.name} value={r.name}>
              {r.floor.name} · {r.room.name}
            </option>
          ))}
        </select>
        <select
          aria-label={t('Wall side', 'Lado da parede')}
          disabled={dirty}
          value={side}
          onChange={(e) => {
            setSide(Number(e.target.value))
            reset()
          }}
        >
          {room.boundary.map((_, i) => (
            <option key={i} value={i}>
              {t('Side ', 'Lado ')}
              {i + 1}
            </option>
          ))}
        </select>
        <button className="tile-x" aria-label={t('Close', 'Fechar')} onClick={close}>
          <X />
        </button>
      </div>
      <div className="tile-body zone-body">
        <div className="tile-preview">
          <div className="tile-meta">
            <strong>
              <SideLocator room={room} edge={side} />
              {t('Interior elevation', 'Alçado interior')}
            </strong>
            <span>
              {dividers.length
                ? t(
                    'Drag the divider to adjust both zones',
                    'Arraste o separador para ajustar as duas zonas',
                  )
                : t('Select a zone to edit it', 'Selecione uma zona para a editar')}
            </span>
          </div>
          <svg
            className="zone-elevation"
            viewBox="-340 -213 680 426"
            role="group"
            aria-label={t('Finish zones and openings', 'Zonas de revestimento e vãos')}
          >
            <g transform={`translate(${-W / 2} ${-H / 2})`}>
              <rect width={W} height={H} stroke="#799193" fill="#e1e9eb" />
              {zones.map(
                (q, i) =>
                  [q.width, q.height, q.left, q.base].every(Number.isFinite) &&
                  q.width > 0 &&
                  q.height > 0 && (
                    <rect
                      key={i}
                      x={q.left * scale}
                      y={H - (q.base + q.height) * scale}
                      width={q.width * scale}
                      height={q.height * scale}
                      fill={swatch(q)}
                      stroke="#526471"
                      onClick={() => select(i)}
                      style={{ cursor: 'pointer' }}
                    />
                  ),
              )}
              {z &&
                [z.left, z.base, z.width, z.height].every(Number.isFinite) &&
                z.width > 0 &&
                z.height > 0 && (
                  <rect
                    x={z.left * scale}
                    y={H - (z.base + z.height) * scale}
                    width={z.width * scale}
                    height={z.height * scale}
                    pointerEvents="none"
                    fill="none"
                    stroke={conflict ? '#bf512a' : '#00735f'}
                    strokeWidth={4}
                  />
                )}
              {wall.holes.map((o, i) => (
                <g key={i} transform={`translate(${o.left * scale} ${H - o.top * scale})`}>
                  <rect
                    width={(o.right - o.left) * scale}
                    height={(o.top - o.bottom) * scale}
                    stroke="#637982"
                    fill="#f5f9fa"
                  />
                  <path
                    d={`M0 0 L${(o.right - o.left) * scale} ${(o.top - o.bottom) * scale} M0 ${(o.top - o.bottom) * scale} L${(o.right - o.left) * scale} 0`}
                    stroke="#b1c3c9"
                  />
                </g>
              ))}
              {z &&
                dividers.map((d) => {
                  const x = d.across ? d.position * scale : (z.left + z.width * 0.18) * scale
                  const y = H - (d.across ? z.base + z.height * 0.86 : d.position) * scale
                  return (
                    <g
                      key={d.key}
                      role="slider"
                      tabIndex={0}
                      transform={`translate(${x} ${y}) rotate(${d.across ? 0 : 90})`}
                      aria-label={
                        d.across
                          ? t('Horizontal position', 'Posição horizontal')
                          : t('Vertical position', 'Posição vertical')
                      }
                      aria-valuemin={d.min}
                      aria-valuemax={d.max}
                      aria-valuenow={d.position}
                      aria-orientation={d.across ? 'horizontal' : 'vertical'}
                      aria-valuetext={d.position + ' mm'}
                      style={{ cursor: d.across ? 'ew-resize' : 'ns-resize', touchAction: 'none' }}
                      onKeyDown={(e) => {
                        const dir = ['ArrowUp', 'ArrowRight'].includes(e.key)
                          ? 1
                          : ['ArrowDown', 'ArrowLeft'].includes(e.key)
                            ? -1
                            : 0
                        if (dir) {
                          e.preventDefault()
                          change(d.move(d.position + dir * (e.shiftKey ? 10 : 1)))
                        }
                      }}
                      onPointerDown={(e) => {
                        if (e.button === 0) e.currentTarget.setPointerCapture(e.pointerId)
                      }}
                      onPointerMove={(e) => {
                        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
                        const transform = e.currentTarget.ownerSVGElement!.getScreenCTM()
                        if (!transform) return
                        const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                          transform.inverse(),
                        )
                        change(d.move((d.across ? p.x + W / 2 : H / 2 - p.y) / scale))
                      }}
                    >
                      <circle r={12} fill="#006956" stroke="#fff" strokeWidth={2} />
                      <path
                        d="M-2 -4L-6 0L-2 4M2 -4L6 0L2 4"
                        stroke="white"
                        fill="none"
                        strokeWidth={1.6}
                      />
                    </g>
                  )
                })}
              <g textAnchor="middle" fill="#3c5965" fontSize="13">
                <text x={W / 2} y={H + 28}>
                  {wall.width} mm
                </text>
                <text transform={`translate(-23 ${H / 2}) rotate(-90)`}>{wall.height} mm</text>
              </g>
            </g>
          </svg>
          <div className="zone-list">
            {zones.map((q, i) => (
              <button key={i} aria-pressed={i === current} onClick={() => select(i)}>
                <i style={{ background: swatch(q) }} />
                <span>
                  {q.id || t('New zone', 'Nova zona')}
                  {needsId(q) ? ' *' : ''} · {materialLabel(q.material)}
                </span>
                <b>{conflict ? '—' : area(sizes[i]!)}</b>
              </button>
            ))}
            <div>
              {t('Net finish area', 'Área líquida revestida')}{' '}
              <b>{conflict ? '—' : area(sizes.reduce((a, b) => a + b, 0))}</b>
            </div>
          </div>
        </div>
        <div className="tile-settings">
          <div className="tile-material">
            <strong>{t('Finish zone', 'Zona de revestimento')}</strong>
            <button onClick={add} disabled={!!conflict}>
              <Plus />
              {t('Add', 'Adicionar')}
            </button>
          </div>
          {z ? (
            <>
              <label className="zone-field">
                {t('Zone ID', 'ID da zona')}
                <input
                  value={z.id}
                  disabled={!!z.original && !shared(z)}
                  onChange={(e) => update({ id: e.target.value })}
                  aria-invalid={!!needsId(z)}
                />
              </label>
              {shared(z) && (
                <p>
                  {t(
                    'This finish covers other sides. Assign a new ID to edit only this side.',
                    'Este revestimento abrange outros lados. Atribua um novo ID para alterar só este lado.',
                  )}
                </p>
              )}
              <label className="zone-field">
                {t('Material', 'Material')}
                <select
                  aria-label={t('Material', 'Material')}
                  value={z.material}
                  onChange={(e) => update({ material: e.target.value })}
                >
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {materialLabel(m.id)}
                      {m.tileSize
                        ? ' · ' + m.tileSize.map((n) => Math.round(n * 1000)).join(' × ') + ' mm'
                        : ''}
                    </option>
                  ))}
                </select>
              </label>
              <div className="tile-fields">
                {field('left', t('From left', 'Da esquerda'))}
                {field('base', t('From floor', 'Do pavimento'))}
                {field('width', t('Width', 'Largura'))}
                {field('height', t('Height', 'Altura'))}
              </div>
              <p>
                {t(
                  'Measure from the lower left of the finished wall. Openings are deducted automatically.',
                  'Meça a partir do canto inferior esquerdo da parede acabada. Os vãos são descontados automaticamente.',
                )}
              </p>
              <div className="tile-align">
                <button disabled={!!conflict || z.width < 2} onClick={() => split('width')}>
                  <Columns2 />
                  {t('Split width', 'Dividir largura')}
                </button>
                <button disabled={!!conflict || z.height < 2} onClick={() => split('height')}>
                  <Rows2 />
                  {t('Split height', 'Dividir altura')}
                </button>
              </div>
              <button
                className="zone-delete"
                onClick={() =>
                  change(
                    zones.filter((q) => q !== z),
                    Math.max(0, current - 1),
                  )
                }
              >
                <Trash2 />
                {t('Remove zone', 'Remover zona')}
              </button>
            </>
          ) : (
            <p>
              {t(
                'Add the first finish to this wall.',
                'Adicione o primeiro revestimento desta parede.',
              )}
            </p>
          )}
          {problem && <p role="alert">{problem}</p>}
        </div>
      </div>
      <div className="tile-footer">
        <button onClick={dirty ? reset : () => back(floor.name + '.' + z?.id + '/' + (side + 1))}>
          {dirty ? t('Reset wall', 'Repor parede') : t('Tile layout', 'Paginação')}
        </button>
        <span>{t('Changes affect this side only', 'As alterações afetam apenas este lado')}</span>
        <button onClick={close}>{t('Cancel', 'Cancelar')}</button>
        <button className="tile-apply" disabled={!dirty || !!problem} onClick={submit}>
          {t('Apply to draft', 'Aplicar ao rascunho')}
        </button>
      </div>
    </>
  )
}
