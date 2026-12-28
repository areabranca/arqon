import { Sync } from './Sync'
import { Sheets } from './Sheets'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, FolderOpen, X } from 'lucide-react'
import {
  exportDXF,
  importDXF,
  floorPlan,
  type Drawing,
  type Entity,
  type Unit,
  type XY,
} from '../sdk/cad'
import { Conversion } from './Conversion'
import { inferPlan, type PlanReview } from '../sdk/cad'
import type { Model, Result } from '../sdk/model'
import { t } from '../web/locale'

const palette = ['#137566', '#bb5629', '#3067b3', '#9a5998', '#997129', '#3f6072']
function Preview({ entities, colors }: { entities: Entity[]; colors: Map<string, string> }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    let xmin = Infinity,
      ymin = Infinity,
      xmax = -Infinity,
      ymax = -Infinity
    function add([x, y]: XY) {
      xmin = Math.min(xmin, x)
      ymin = Math.min(ymin, y)
      xmax = Math.max(xmax, x)
      ymax = Math.max(ymax, y)
    }
    for (const e of entities) {
      if (e.kind === 'LINE') {
        add(e.from)
        add(e.to)
      } else if (e.kind === 'LWPOLYLINE') e.points.forEach(add)
      else {
        const [x, y] = e.center
        add([x - e.radius, y - e.radius])
        add([x + e.radius, y + e.radius])
      }
    }
    function draw() {
      const w = canvas.clientWidth,
        h = canvas.clientHeight,
        r = Math.min(devicePixelRatio, 2)
      canvas.width = w * r
      canvas.height = h * r
      if (!entities.length || !w || !h) return
      const c = canvas.getContext('2d')!
      const scale = 0.9 * Math.min(w / Math.max(1e-8, xmax - xmin), h / Math.max(1e-8, ymax - ymin))
      c.scale(r, r)
      c.translate(w / 2, h / 2)
      c.scale(scale, -scale)
      c.translate(-(xmin + xmax) / 2, -(ymin + ymax) / 2)
      c.lineWidth = 1.6 / scale
      c.lineJoin = 'round'
      for (const e of entities) {
        c.strokeStyle = colors.get(e.layer)!
        c.beginPath()
        if (e.kind === 'LINE') {
          c.moveTo(...e.from)
          c.lineTo(...e.to)
        } else if (e.kind === 'LWPOLYLINE') {
          for (const p of e.points) c.lineTo(...p)
          if (e.closed) c.closePath()
        } else if (e.kind === 'ARC')
          c.arc(...e.center, e.radius, (e.start * Math.PI) / 180, (e.end * Math.PI) / 180)
        else c.arc(...e.center, e.radius, 0, Math.PI * 2)
        c.stroke()
      }
    }
    const observer = new ResizeObserver(draw)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [entities, colors])
  return <canvas aria-label={t('CAD preview', 'Pré-visualização CAD')} ref={ref} />
}

export function Cad({
  model,
  floor,
  close,
  compile,
  open,
}: {
  compile: (s: string) => Result
  open: (s: string) => void
  model: Model
  floor: string
  close: () => void
}) {
  const [sync, showSync] = useState(false)
  const [sheets, showSheets] = useState(false)
  const [proposal, propose] = useState<{ drawing: Drawing; review: PlanReview } | null>(null)
  const ref = useRef<HTMLDialogElement>(null),
    file = useRef<HTMLInputElement>(null)
  const [level, setLevel] = useState(
    model.floors.find((f) => f.name === floor)?.name ?? model.floors[0]!.name,
  )
  const [external, load] = useState<{ name: string; drawing: Drawing } | null>(null)
  const [hidden, hide] = useState(new Set<string>())
  const [unit, setUnit] = useState<Unit>('mm'),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const drawing = useMemo(
    () => external?.drawing ?? floorPlan(model.floors.find((f) => f.name === level)!),
    [external, model, level],
  )
  const layers = useMemo(() => {
    const counts = new Map<string, number>()
    for (const e of drawing.entities) counts.set(e.layer, (counts.get(e.layer) ?? 0) + 1)
    return counts
  }, [drawing])
  const colors = useMemo(
    () => new Map([...layers.keys()].map((key, i) => [key, palette[i % palette.length]!])),
    [layers],
  )
  const visible = useMemo(
    () => drawing.entities.filter((e) => !hidden.has(e.layer)),
    [drawing, hidden],
  )
  useEffect(() => {
    ref.current!.showModal()
  }, [])
  function reset() {
    hide(new Set())
    fail('')
  }
  async function read(f: File) {
    wait(true)
    reset()
    try {
      if (f.size > 8388608) throw Error('DXF > 8 MiB')
      const drawing = importDXF(
        new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer()),
      )
      load({ name: f.name, drawing })
      setUnit(drawing.unit)
    } catch (e) {
      fail(String(e))
    } finally {
      wait(false)
    }
  }
  function save() {
    try {
      const text = exportDXF({ ...drawing, entities: visible }, unit)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/dxf' }))
      a.download = external ? external.name.replace(/\.dxf$/i, '') + '-2D.dxf' : level + '-2D.dxf'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    } catch (e) {
      fail(String(e))
    }
  }
  return (
    <dialog ref={ref} className="cad-review" aria-label="CAD 2D" onCancel={close}>
      {sync ? (
        <Sync compile={compile} open={open} back={() => showSync(false)} />
      ) : sheets ? (
        <Sheets model={model} floor={level} back={() => showSheets(false)} />
      ) : proposal ? (
        <Conversion {...proposal} compile={compile} open={open} back={() => propose(null)} />
      ) : (
        <>
          <div className="cad-row">
            <strong>CAD 2D</strong>
            {!external && (
              <button className="open-sync" onClick={() => showSync(true)}>
                {t('Sync', 'Sincronizar')}
              </button>
            )}
            {!external && (
              <button className="open-sheets" onClick={() => showSheets(true)}>
                {t('Drawings', 'Peças desenhadas')}
              </button>
            )}
            <select
              aria-label={t('Drawing', 'Desenho')}
              value={external ? '*' : level}
              disabled={busy}
              onChange={(e) => {
                setLevel(e.target.value)
                load(null)
                reset()
                setUnit('mm')
              }}
            >
              {external && (
                <option value="*" disabled>
                  {external.name}
                </option>
              )}
              {model.floors.map((f) => (
                <option key={f.name}>{f.name}</option>
              ))}
            </select>
            <input
              hidden
              ref={file}
              type="file"
              accept=".dxf"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void read(f)
              }}
            />
            <button disabled={busy} onClick={() => file.current?.click()}>
              <FolderOpen />
              {t('Open DXF', 'Abrir DXF')}
            </button>
            <button aria-label={t('Close', 'Fechar')} onClick={close}>
              <X />
            </button>
          </div>
          <div className="cad-body">
            <Preview entities={visible} colors={colors} />
            <div className="cad-layers">
              <strong>
                {t('Layers', 'Camadas')} · {layers.size}
              </strong>
              {[...layers].map(([key, n]) => (
                <label key={key} style={{ color: colors.get(key) }}>
                  <input
                    type="checkbox"
                    checked={!hidden.has(key)}
                    onChange={() => {
                      const s = new Set(hidden)
                      if (s.has(key)) s.delete(key)
                      else s.add(key)
                      hide(s)
                    }}
                  />
                  {key} <small>{n}</small>
                </label>
              ))}
            </div>
          </div>
          <p>
            {external
              ? t(
                  'Independent reference · Geometry only. Does not edit the project.',
                  'Referência independente · Apenas geometria. Não altera o projeto.',
                )
              : t(
                  'Schematic footprints and openings · All heights. No trims, labels or dimensions.',
                  'Projeção esquemática de contornos e vãos a todas as alturas. Sem remates, textos ou cotas.',
                )}
          </p>
          {!!Object.keys(drawing.omitted).length && (
            <p className="cad-warning">
              {t('Omitted', 'Omitido')} ·{' '}
              {Object.entries(drawing.omitted)
                .map(([k, v]) => k + ' × ' + v)
                .join(' · ')}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="cad-row">
            <span>
              {visible.length} / {drawing.entities.length} {t('entities', 'entidades')}
            </span>
            <select
              aria-label={t('Export units', 'Unidades de saída')}
              value={unit}
              onChange={(e) => setUnit(e.target.value as Unit)}
            >
              {['mm', 'cm', 'm', 'in', 'ft'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            {external && (
              <button
                disabled={busy || !visible.length}
                onClick={() => {
                  try {
                    const input = {
                      ...drawing,
                      entities: visible,
                      blocks: (drawing.blocks ?? []).filter((b) => !hidden.has(b.layer)),
                    }
                    propose({ drawing: input, review: inferPlan(input) })
                    fail('')
                  } catch (e) {
                    fail(String(e))
                  }
                }}
              >
                2D → BIM
              </button>
            )}
            <button
              className="primary"
              disabled={busy || !visible.length || !!error}
              onClick={save}
            >
              <Download />
              {t('Export visible DXF', 'Exportar DXF visível')}
            </button>
          </div>
        </>
      )}
    </dialog>
  )
}
