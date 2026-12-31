import { useState } from 'react'
import { siteWalls, type Run } from '../sdk/site-walls'
import { siteDrawing } from '../sdk/site-drawing'
import type { Model, Result } from '../sdk/model'
import type { BuildView } from '../web/construction-view'
import { t } from '../web/locale'
type Props = {
  model: Model
  source: string
  compile: (s: string) => Result
  save: (s: string) => void
  disabled: boolean
  view: BuildView
  change: (v: BuildView) => void
}
export function SiteWalls(props: Props) {
  const list = siteWalls(props.model)
  const [id, pick] = useState('')
  const r = list.find((r) => r.spec.id === id) ?? list[0]
  if (!r)
    return (
      <p>
        {t('Open SiteWalls.arq or add @siteWall.', 'Abra SiteWalls.arq ou adicione @siteWall.')}
      </p>
    )
  return (
    <section className="membranes">
      <select id="boundary-run" value={r.spec.id} onChange={(e) => pick(e.target.value)}>
        {list.map((w) => (
          <option key={w.spec.id}>{w.spec.id}</option>
        ))}
      </select>
      <Editor key={JSON.stringify(r.spec)} {...props} r={r} />
    </section>
  )
}
function Editor({ r, view, change, source, compile, save, disabled }: Props & { r: Run }) {
  const [s, set] = useState(r.spec),
    [error, warn] = useState('')
  const fields = {
    height: t('Height', 'Altura'),
    width: t('Thickness', 'Espessura'),
    post: t('Post', 'Pilar'),
    spacing: t('Max centres', 'Entre eixos máx.'),
    cap: t('Coping', 'Capeamento'),
    retained: t('Retained height', 'Altura de retenção'),
  }
  const warnings: Record<string, string> = {
    runback: t('Insufficient sliding space', 'Recuo insuficiente'),
    gateGrade: t('Review threshold slope', 'Rever desnível no portão'),
    panelGap: t('Review gap below panel', 'Rever folga inferior'),
    outsideParcel: t('Outside parcel', 'Fora da parcela'),
    pipe: t('Pipe conflict', 'Conflito com coletor'),
    box: t('Chamber conflict', 'Conflito com caixa'),
  }
  function apply() {
    const lines = source.split(/\r?\n/)
    lines[r.line - 1] = '// @siteWall ' + JSON.stringify(s)
    const text = lines.join(source.includes('\r\n') ? '\r\n' : '\n'),
      result = compile(text)
    if (!result.success) return warn(result.diagnostics[0]?.message ?? 'W060')
    warn('')
    save(text)
  }
  return (
    <>
      <p data-boundary-summary>
        {r.lengthMm / 1000} m · {r.posts} {t('posts', 'pilares')} · {r.gateMm / 1000} m{' '}
        {t('gates', 'portões')}
      </p>
      <p>
        {t('Footings', 'Fundações')} · {r.footingM3.toFixed(3)} m³
      </p>
      {r.issues.map((i) => (
        <p key={i} style={{ color: '#a03420' }}>
          {warnings[i.split(':')[0]!]} {i.split(':')[1]}
        </p>
      ))}
      {[false, true].map((c) => {
        const { svg, dxf } = siteDrawing(r, c),
          name = s.id + (c ? '-section' : '-elevation'),
          src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
        return (
          <div key={name}>
            <img width="100%" src={src} alt={name} />
            <a download={name + '.svg'} href={src}>
              SVG
            </a>{' '}
            ·{' '}
            <a download={name + '.dxf'} href={'data:application/dxf,' + encodeURIComponent(dxf)}>
              DXF
            </a>
          </div>
        )
      })}
      <label>
        {t('Gate preview', 'Pré-visualizar portões')} · {view.gate ?? 0}%
        <input
          id="gate-travel"
          type="range"
          min="0"
          max="100"
          value={view.gate ?? 0}
          onChange={(e) => change({ ...view, gate: +e.target.value })}
        />
      </label>
      <fieldset disabled={disabled}>
        <select
          value={s.kind}
          onChange={(e) => set({ ...s, kind: e.target.value as typeof s.kind })}
        >
          {Object.entries({
            masonry: t('Masonry', 'Alvenaria'),
            concrete: t('Concrete', 'Betão'),
            stone: t('Stone', 'Pedra'),
            wood: t('Timber', 'Madeira'),
            mesh: t('Mesh', 'Rede'),
            metal: t('Metal', 'Metal'),
          }).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <div className="study-grid">
          {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => (
            <label key={k}>
              {fields[k]} · mm
              <input
                name={k}
                type="number"
                value={s[k] ?? 0}
                onChange={(e) => set({ ...s, [k]: +e.target.value })}
              />
            </label>
          ))}
          {s.footing.map((v, i) => (
            <label key={i}>
              {i ? t('Footing depth', 'Altura da sapata') : t('Footing width', 'Largura da sapata')}{' '}
              · mm
              <input
                name={'footing' + i}
                type="number"
                value={v}
                onChange={(e) => {
                  const footing: [number, number] = [...s.footing]
                  footing[i] = +e.target.value
                  set({ ...s, footing })
                }}
              />
            </label>
          ))}
          {s.levels.map((v, i) => (
            <label key={i}>
              {t('Ground', 'Terreno')} {i + 1} · mm
              <input
                type="number"
                value={v}
                onChange={(e) =>
                  set({ ...s, levels: s.levels.map((n, j) => (j === i ? +e.target.value : n)) })
                }
              />
            </label>
          ))}
          {s.gates?.map((g, i) => (
            <label key={i}>
              {g.type} · mm
              <input
                type="number"
                name={'gate' + i}
                value={g.width}
                onChange={(e) =>
                  set({
                    ...s,
                    gates: s.gates!.map((n, j) => (j === i ? { ...n, width: +e.target.value } : n)),
                  })
                }
              />
            </label>
          ))}
        </div>
        <button id="boundary-apply" onClick={apply}>
          {t('Apply changes', 'Aplicar alterações')}
        </button>
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </>
  )
}
