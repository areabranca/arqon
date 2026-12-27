import type { DirectProps } from './ViewportHandles'
import { WallHandles } from './WallHandles'
import { rainConnections, swingConflicts } from '../sdk/operation.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  editableDimensions,
  openingCenter,
  previewAuthoring,
  type ParametricEdit,
} from '../sdk/authoring.js'
import type { Model, Result } from '../sdk/model.js'
import { t } from '../web/locale'

type Props = Pick<DirectProps, 'viewer' | 'host'> & {
  source: string
  model: Model
  selected: string
  hit: { key: string | null; xy: [number, number] } | null
  compile: (s: string) => Result
  preview: (model: Model | null) => void
  commit: (s: string, edits: { start: number; end: number; text: string }[]) => void
}
export function Authoring({
  viewer,
  host,
  source,
  model,
  selected,
  hit,
  compile,
  preview,
  commit,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [revision, open] = useState(''),
    [key, choose] = useState('')
  const [input, update] = useState<ParametricEdit>({ field: '', mm: 0 })
  const forms = model.floors.flatMap((f) =>
    (f.forms ?? [])
      .filter((g) => g.pitch || g.detailing)
      .map((g) => ({ key: f.name + '.' + g.id, g })),
  )
  const g = forms.find((f) => f.key === key)?.g
  const fields = useMemo(
    () => (key && revision ? editableDimensions(revision, key) : []),
    [key, revision],
  )
  const result = useMemo(() => {
    if (!revision || revision !== source) return null
    try {
      return previewAuthoring(source, key, input, compile)
    } catch (e) {
      return e instanceof Error ? e.message : String(e)
    }
  }, [source, revision, key, input, compile])
  const valid = result && typeof result !== 'string' ? result : null
  const checks = useMemo(
    () =>
      valid
        ? {
            swings: swingConflicts(valid.model).filter(
              (row) => row.wall === key || row.obstacle === key,
            ),
            rain: rainConnections(valid.model).filter((row) => row.roof === key),
          }
        : null,
    [valid, key],
  )
  const callback = useRef(preview)
  callback.current = preview
  useEffect(() => {
    if (!revision) return
    const timer = setTimeout(() => callback.current(valid?.model ?? null), 120)
    return () => clearTimeout(timer)
  }, [revision, valid])
  function selectForm(id: string) {
    choose(id)
    const field = editableDimensions(source, id)[0]
    update({ field: field?.name ?? '', mm: field?.mm ?? 0 })
  }
  function setMode(mode: string) {
    if (!g?.detailing || mode === 'dimension') {
      selectForm(key)
      return
    }
    const d = g.detailing
    const center =
      hit?.key === key
        ? openingCenter(g, hit.xy)
        : Math.round(
            ((d.chainage?.at(-1) ?? 0) / 2 +
              (d.joins?.find((j) => j.side === 'start')?.setback ?? 0)) *
              1000,
          )
    const kind = mode === 'door' ? 'door' : 'window'
    let n = 1
    while (d.openings.some((o) => o.id === kind + n)) n++
    update({
      kind,
      id: kind + n,
      center,
      width: kind === 'door' ? 900 : 1200,
      height: kind === 'door' ? 2100 : 1300,
      sill: kind === 'door' ? 0 : 900,
      ...(kind === 'door' ? { swing: 'left' as const } : {}),
    })
  }
  function close() {
    open('')
    dialog.current?.close()
    preview(null)
  }
  useEffect(() => {
    if (!revision) return
    if (revision !== source) {
      close()
      return
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [revision, source])
  const title = t('Edit in 3D', 'Editar em 3D')
  const numeric = (label: string, value: number, set: (n: number) => void, signed = false) => (
    <label>
      {label}
      <input
        type="number"
        step="1"
        min={signed ? undefined : 0}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
    </label>
  )
  return (
    <>
      <button
        className="study-open"
        disabled={!!revision}
        onClick={() => {
          open(source)
          selectForm(forms.find((f) => f.key === selected)?.key ?? forms[0]!.key)
          dialog.current?.show()
        }}
      >
        {title}
      </button>
      <dialog aria-label={title} className="author-panel" ref={dialog} onCancel={close}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!valid || revision !== source) return
            close()
            commit(revision, [valid.edit])
          }}
        >
          <header>
            <strong>{title}</strong>
            <small>mm</small>
          </header>
          <label>
            {t('Element', 'Elemento')}
            <select
              aria-label={t('Element', 'Elemento')}
              value={key}
              onChange={(e) => selectForm(e.target.value)}
            >
              {forms.map((f) => (
                <option key={f.key}>{f.key}</option>
              ))}
            </select>
          </label>
          <div className="author-tabs">
            {[
              ['dimension', t('Resize', 'Dimensões')],
              ['door', t('Door', 'Porta')],
              ['window', t('Window', 'Janela')],
            ].map(([mode, label]) => (
              <button
                type="button"
                key={mode}
                disabled={mode !== 'dimension' && !g?.detailing}
                aria-pressed={
                  ('field' in input || 'endpoint' in input ? 'dimension' : input.kind) === mode
                }
                onClick={() => setMode(mode!)}
              >
                {label}
              </button>
            ))}
          </div>
          {revision && revision === source && g?.detailing && (
            <WallHandles
              key={key}
              viewer={viewer}
              host={host}
              floor={model.floors.find((f) => f.forms?.includes(g))!}
              wall={g}
              source={revision}
              id={key}
              input={input}
              update={update}
            />
          )}
          {'endpoint' in input ? (
            <div className="author-tabs">
              {numeric(
                (input.endpoint === 'start' ? t('Start', 'Início') : t('End', 'Fim')) + ' X',
                input.x,
                (x) => update({ ...input, x }),
                true,
              )}
              {numeric(
                (input.endpoint === 'start' ? t('Start', 'Início') : t('End', 'Fim')) + ' Y',
                input.y,
                (y) => update({ ...input, y }),
                true,
              )}
            </div>
          ) : 'field' in input ? (
            <>
              {fields.length ? (
                <>
                  <label>
                    {t('Dimension', 'Dimensão')}
                    <select
                      aria-label={t('Dimension', 'Dimensão')}
                      value={input.field}
                      onChange={(e) => {
                        const f = fields.find((a) => a.name === e.target.value)!
                        update({ field: f.name, mm: f.mm })
                      }}
                    >
                      {fields.map((f) => (
                        <option key={f.name}>{f.name}</option>
                      ))}
                    </select>
                  </label>
                  {numeric(t('Value', 'Valor'), input.mm, (mm) => update({ ...input, mm }))}
                </>
              ) : (
                <p>
                  {t('Edit parameter expressions in source.', 'Edite as expressões no código.')}
                </p>
              )}
            </>
          ) : (
            <>
              <small>
                {key === hit?.key
                  ? t('Centred on your last click', 'Centro no último clique')
                  : t(
                      'Click a wall before editing to set the centre.',
                      'Clique na parede antes de editar para definir o centro.',
                    )}
              </small>
              <label>
                ID
                <input
                  value={input.id}
                  onChange={(e) => update({ ...input, id: e.target.value })}
                />
              </label>
              {numeric(
                t('Centre along wall', 'Centro ao longo da parede'),
                input.center,
                (center) => update({ ...input, center }),
              )}
              <div className="author-tabs">
                {numeric(t('Width', 'Largura'), input.width, (width) =>
                  update({ ...input, width }),
                )}
                {numeric(t('Height', 'Altura'), input.height, (height) =>
                  update({ ...input, height }),
                )}
              </div>
              {input.kind === 'window' ? (
                numeric(t('Sill', 'Peitoril'), input.sill, (sill) => update({ ...input, sill }))
              ) : (
                <label>
                  {t('Swing', 'Abertura')}
                  <select
                    aria-label={t('Swing', 'Abertura')}
                    value={input.swing}
                    onChange={(e) =>
                      update({ ...input, swing: e.target.value as 'left' | 'right' })
                    }
                  >
                    <option value="left">{t('Left', 'Esquerda')}</option>
                    <option value="right">{t('Right', 'Direita')}</option>
                  </select>
                </label>
              )}
            </>
          )}
          {valid ? (
            <output>
              Δ {key} · {valid.deltaM3.toFixed(4)} m³
            </output>
          ) : (
            <p role="alert">
              {typeof result === 'string' ? result : t('Source changed', 'O código mudou')}
            </p>
          )}
          {checks?.swings.map((row) => (
            <strong style={{ color: '#995512' }} key={row.wall + row.door + row.obstacle}>
              {t('Check door swing', 'Verificar abertura')} · {row.wall}.{row.door} → {row.obstacle}{' '}
              ({Math.round(row.height * 1000)} mm)
            </strong>
          ))}
          {!!checks?.rain.length && (
            <details>
              <summary>
                {t('Rainwater outlets', 'Saídas pluviais')} ·{' '}
                {checks.rain.filter((r) => r.status === 'aligned').length}/{checks.rain.length}{' '}
                {t('aligned', 'alinhadas')}
              </summary>
              {checks.rain.map((r) => (
                <p key={r.outlet}>
                  #{r.outlet} ({[r.x, r.y, r.z].map((v) => Math.round(v * 1000)).join(', ')}) ·{' '}
                  {r.status === 'open'
                    ? t('Open', 'Sem ligação')
                    : r.status === 'diameter'
                      ? t('Diameter mismatch', 'Diâmetro diferente')
                      : r.status === 'ambiguous'
                        ? t('Ambiguous', 'Ambígua')
                        : t('Aligned', 'Alinhada')}{' '}
                  {r.pipes.join(', ')}
                </p>
              ))}
            </details>
          )}
          <footer>
            <button type="button" onClick={close}>
              {t('Cancel', 'Cancelar')}
            </button>
            <button className="primary" disabled={!valid || valid.next === source}>
              {t('Apply', 'Aplicar')}
            </button>
          </footer>
        </form>
      </dialog>
    </>
  )
}
