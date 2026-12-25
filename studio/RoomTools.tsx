import { useEffect, useRef, useState, type RefObject, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Move, ArrowLeftRight, ArrowUpDown, LockKeyhole, Scaling, Check } from 'lucide-react'
import {
  dimensions,
  proposeEdit,
  type Dimension,
  type RoomTarget,
  type RoomValues,
  type TextEdit,
} from '../sdk/room-edit.js'
import type { Result } from '../sdk/model.js'
import type { ViewerHandle, Projection } from '../web/view.js'
import { delta, point, preview, resize, type Handle } from './handles'
import { t } from '../web/locale'

type Props = {
  target: RoomTarget
  compile: (source: string) => Result
  commit: (source: string, edits: TextEdit[]) => void
  viewer: RefObject<ViewerHandle | null>
  host: RefObject<HTMLDivElement | null>
}
type Drag = { handle: Handle; id: number; x: number; y: number; plane: Projection; last?: string }
const labels = () => ({
  width: t('Width', 'Largura'),
  depth: t('Depth', 'Profundidade'),
  x: 'X',
  y: 'Y',
})
const message = (error: unknown) => (error instanceof Error ? error.message : String(error))
export function RoomTools({ target, compile, commit, viewer, host }: Props) {
  const [plane, setPlane] = useState<Projection | null>(null)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<Partial<Record<Dimension, string>>>({})
  const [ghost, setGhost] = useState<Partial<RoomValues>>({})
  const drag = useRef<Drag | null>(null)
  const [active, setActive] = useState(false)
  const [stage, setStage] = useState<HTMLElement | null>(null)
  const { slots, values } = target
  const dirty = Object.keys(draft).length > 0
  function cancel() {
    drag.current = null
    setActive(false)
    setGhost({})
    setError('')
    setDraft({})
  }
  useEffect(() => {
    setStage(host.current?.querySelector<HTMLElement>('.stage') ?? null)
    return viewer.current?.observeFloor(target.floor, setPlane)
  }, [host, viewer, target.floor])
  useEffect(() => {
    cancel()
  }, [target.source])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (!drag.current) setEditing(false)
        cancel()
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [])
  function apply(values: Partial<RoomValues>) {
    try {
      const proposed = proposeEdit(target, values, compile)
      if (proposed.edits.length) commit(target.source, proposed.edits)
      cancel()
    } catch (e) {
      setError(message(e))
    }
  }
  function submit() {
    const values: Partial<RoomValues> = {}
    for (const field of dimensions) {
      const text = draft[field]?.trim()
      if (text === undefined) continue
      if (!/^-?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(text)) {
        setError(t('Enter a number in metres.', 'Introduza um número em metros.'))
        return
      }
      values[field] = Number(text.replace(',', '.'))
    }
    apply(values)
  }
  function offset(e: PointerEvent, d: Drag) {
    const shift = delta(d.plane, { x: e.clientX - d.x, y: e.clientY - d.y })
    if (!shift || Math.hypot(e.clientX - d.x, e.clientY - d.y) < 2) return {}
    return resize(target, d.handle, shift, e.shiftKey ? 0.01 : 0.1)
  }
  function handle(kind: Handle, x: number, y: number) {
    if (!plane) return null
    const p = point(plane, x, y)
    const Icon = kind === 'width' ? ArrowLeftRight : kind === 'depth' ? ArrowUpDown : Move
    const name =
      kind === 'move'
        ? t('Move room', 'Mover compartimento')
        : t('Resize ', 'Redimensionar ') + (kind === 'width' ? t('width', 'largura') : t('depth', 'profundidade'))
    return (
      <button
        type="button"
        className={'grip ' + kind}
        aria-label={name}
        title={name + ' · ' + t('Shift for 1 cm', 'Shift para 1 cm')}
        style={{ left: p.x, top: p.y }}
        disabled={dirty}
        onPointerDown={(e) => {
          if (drag.current || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { handle: kind, id: e.pointerId, x: e.clientX, y: e.clientY, plane }
          setError('')
          setActive(true)
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || d.id !== e.pointerId) return
          const changes = offset(e, d)
          const snapped = JSON.stringify(changes)
          if (d.last === snapped) return
          d.last = snapped
          setGhost(changes)
          try {
            proposeEdit(target, changes, compile)
            setError('')
          } catch (error) {
            setError(message(error))
          }
        }}
        onPointerUp={(e) => {
          const d = drag.current
          if (!d || d.id !== e.pointerId) return
          drag.current = null
          setActive(false)
          setGhost({})
          apply(offset(e, d))
        }}
        onLostPointerCapture={() => {
          if (drag.current) cancel()
        }}
        onPointerCancel={cancel}
        onKeyDown={(e) => {
          const sign =
            e.key === 'ArrowRight' || e.key === 'ArrowUp'
              ? 1
              : e.key === 'ArrowDown' || e.key === 'ArrowLeft'
                ? -1
                : 0
          if (!sign) return
          e.preventDefault()
          const step = e.shiftKey ? 0.01 : 0.1
          const axis =
            kind === 'move' ? (e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? 'x' : 'y') : kind
          if (slots[axis]) apply({ [axis]: Math.round((values[axis] + sign * step) * 1000) / 1000 })
        }}
      >
        <Icon />
      </button>
    )
  }
  const { x, y, width, depth } = preview(target, ghost)
  const corners = plane
    ? [
        [x, y],
        [x + width, y],
        [x + width, y + depth],
        [x, y + depth],
      ]
        .map(([a, b]) => {
          const p = point(plane, a!, b!)
          return p.x + ',' + p.y
        })
        .join(' ')
    : ''
  const available = dimensions.some((d) => slots[d])
  return (
    <>
      <form
        className="dimensions"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {dimensions.map((field) => (
          <label key={field}>
            {labels()[field]} <span>{!slots[field] && <LockKeyhole />}m</span>
            <input
              aria-label={labels()[field] + t(' in metres', ' em metros')}
              inputMode="decimal"
              readOnly={!slots[field]}
              title={slots[field] ? t('Enter metres and press Enter', 'Introduza metros e prima Enter') : t('Linked to source', 'Ligado à fonte')}
              value={draft[field] ?? String(ghost[field] ?? values[field])}
              onChange={(e) => {
                setDraft({ ...draft, [field]: e.target.value })
                setError('')
              }}
            />
          </label>
        ))}
        {dirty && (
          <div className="dimension-actions">
            <button type="submit">
              <Check />
              {t('Apply', 'Aplicar')}
            </button>
            <button type="button" onClick={cancel}>
              {t('Cancel', 'Cancelar')}
            </button>
          </div>
        )}
      </form>
      {error && (
        <p className="edit-warning" role="alert">
          {error}
        </p>
      )}
      {stage &&
        plane &&
        available &&
        createPortal(
          <>
            <button
              className="editroom"
              aria-pressed={editing}
              disabled={dirty}
              onClick={() => {
                cancel()
                setEditing(!editing)
              }}
            >
              <Scaling />
              {editing ? t('Done', 'Concluir') : t('Edit room', 'Editar compartimento')}
            </button>
            {editing && (
              <div className={'overlay ' + (error ? 'rejected' : '')}>
                <svg width="100%" height="100%">
                  <polygon points={corners} />
                </svg>
                {slots.width &&
                  handle('width', target.anchor === 'west' ? x : x + width, y + depth / 2)}
                {slots.depth &&
                  handle('depth', x + width / 2, target.anchor === 'south' ? y : y + depth)}
                {(slots.x || slots.y) && handle('move', x + width / 2, y + depth / 2)}
                <span className="drag-label">
                  {error ||
                    (dirty
                      ? t('Apply or cancel property changes', 'Aplique ou cancele as alterações')
                      : active
                        ? width +
                          ' × ' +
                          depth +
                          ' m · X ' +
                          Number(x.toFixed(3)) +
                          ' · Y ' +
                          Number(y.toFixed(3))
                        : t(
                            'Drag to edit · 10 cm steps · Shift for 1 cm',
                            'Arraste para editar · passos de 10 cm · Shift para 1 cm',
                          ))}
                </span>
              </div>
            )}
          </>,
          stage,
        )}
    </>
  )
}
