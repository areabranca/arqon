import { useEffect, useState } from 'react'
import { foundations } from '../sdk/foundations'
import { axes } from '../sdk/foundation-geometry'
import type { Model, Result } from '../sdk/model'
import { t } from '../web/locale'
const names: Record<string, string> = {
  fits: t('Fits', 'Cabe'),
  partial: t('Partial or oblique intersection', 'Interseção parcial ou lateral'),
  misaligned: t('Off centre', 'Desalinhado'),
  undersized: t('Too small', 'Diâmetro insuficiente'),
  missing: t('No matching opening', 'Sem abertura correspondente'),
  sealReview: t('Review waterproofing', 'Rever selagem'),
  missingSleeve: t('Sleeve not specified', 'Manga por definir'),
  shared: t('Shared bore', 'Abertura partilhada'),
  unused: t('No associated service', 'Sem instalação associada'),
  pad: t('Pad footing', 'Sapata isolada'),
  strip: t('Strip footing', 'Sapata contínua'),
  raft: t('Raft', 'Ensoleiramento'),
  retaining: t('Retaining wall', 'Muro de contenção'),
  beam: t('Ground beam', 'Viga de fundação'),
}
export function Foundations({
  model,
  selected,
  source,
  save,
  compile,
  disabled,
}: {
  model: Model
  selected: string
  source: string
  save: (s: string) => void
  compile: (s: string) => Result
  disabled: boolean
}) {
  const systems = foundations(model)
  const hosts = systems.flatMap((s) =>
    s.members.map((h) => ({ s, h, key: s.floor + '.@foundation/' + s.id + '/member/' + h.id })),
  )
  const [current, select] = useState(selected),
    [error, warn] = useState('')
  useEffect(() => {
    select(selected)
    warn('')
  }, [selected])
  const entry =
    hosts.find(
      (a) =>
        a.key === current ||
        a.h.holes.some(
          (o) => a.s.floor + '.@foundation/' + a.s.id + '/opening/' + o.id === current,
        ),
    ) ??
    hosts.find((a) => a.h.crossings.some((c) => c.status !== 'fits')) ??
    hosts[0]
  if (!entry) return <p>{t('Open Foundations.arq', 'Abra Foundations.arq')}</p>
  const { s, h, key } = entry
  const openingKey = (id: string) => s.floor + '.@foundation/' + s.id + '/opening/' + id
  const o = h.holes.find((v) => current === openingKey(v.id)) ?? h.holes[0]
  const [, i, j] = axes[h.axis],
    w = h.size[i],
    d = h.size[j],
    margin = Math.max(w, d) * 0.05
  const conflicts = s.members.flatMap((m) => m.crossings).filter((c) => c.status !== 'fits')
  const lines = source.split('\n'),
    line = lines[(o?.line ?? 0) - 1] ?? ''
  const faces = h.crossings.filter((c) => c.opening === o?.id)
  const radius =
    Math.max(
      o?.diameter ?? 1,
      ...faces.map((c) =>
        c.faceEnvelope ? 2 * (Math.hypot(...c.faceEnvelope.centre) + c.faceEnvelope.radius) : 0,
      ),
    ) * 0.58
  const match =
    o &&
    new RegExp(
      '^(\\s*opening\\s+' +
        o.id +
        '\\s+host\\s+' +
        h.id +
        '\\s+at\\s+[^/{}]+?\\s+diameter\\s+)[0-9.]+\\s*(?:mm|cm|m)(?:\\s+sleeve\\s+[0-9.]+\\s*(?:mm|cm|m))?(?:\\s+sealed)?(\\s*(?://.*)?)$',
    )
  return (
    <div className="routeReview" data-air={s.id} data-base={s.id}>
      <strong>
        {s.id} · {s.netM3.toFixed(3)} m³ {t('net', 'líquidos')}
      </strong>
      <span>
        {t('Gross volume', 'Volume bruto')} {s.grossM3.toFixed(3)} m³ ·{' '}
        {t('Conflicts', 'Conflitos')} {conflicts.length}
      </span>
      <select
        id="base-host"
        value={key}
        onChange={(e) => {
          select(e.target.value)
          warn('')
        }}
      >
        {hosts.map((a) => (
          <option key={a.key} value={a.key}>
            {a.s.id} / {a.h.id} · {names[a.h.kind]}
          </option>
        ))}
      </select>
      <b>
        {h.size.join(' × ')} mm · {h.netM3.toFixed(3)} m³
      </b>
      <svg
        role="img"
        aria-label={t('Foundation section', 'Corte da fundação')}
        width="100%"
        viewBox={[-margin, -margin, w + 2 * margin, d + 2 * margin].join(' ')}
      >
        <rect width={w} height={d} fill="#becbc8" stroke="#647573" strokeWidth={margin / 18} />
        {h.holes.map((b) => (
          <g key={b.id} onClick={() => select(openingKey(b.id))} style={{ cursor: 'pointer' }}>
            <circle
              cx={b.at[0] - h.at[i]}
              cy={d - b.at[1] + h.at[j]}
              r={b.diameter / 2}
              fill={b === o ? '#11675d' : '#557483'}
            />
            <circle
              cx={b.at[0] - h.at[i]}
              cy={d - b.at[1] + h.at[j]}
              r={b.clearDiameter / 2}
              fill="#fff"
            />
          </g>
        ))}
      </svg>
      {h.overlaps.length > 0 && (
        <div data-issue="overlap">
          {t('Overlapping volumes', 'Volumes sobrepostos')} · {h.overlaps.join(', ')}
        </div>
      )}
      {h.crossings.map((c, n) => (
        <div
          key={n}
          data-crossing={c.status}
          data-issue={c.status === 'fits' ? undefined : c.status}
        >
          {c.route}
          <br />
          <b>
            {names[c.status]} {c.clearMm !== null ? ' · ' + +c.clearMm.toFixed(2) + ' mm' : ''}
          </b>
        </div>
      ))}
      {o && (
        <>
          <select
            id="base-hole"
            value={openingKey(o.id)}
            onChange={(e) => {
              select(e.target.value)
              warn('')
            }}
          >
            {h.holes.map((b) => (
              <option key={b.id} value={openingKey(b.id)}>
                {b.id} · Ø {b.diameter} mm
              </option>
            ))}
          </select>
          <div>
            {t('Clear diameter', 'Diâmetro útil')} <b>{o.clearDiameter} mm</b> · {t('Axis', 'Eixo')}{' '}
            {h.axis.toUpperCase()}
          </div>
          {faces.length > 0 && (
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <svg
                width="112"
                height="112"
                viewBox={[-radius, -radius, 2 * radius, 2 * radius].join(' ')}
                aria-label={t('Bore detail', 'Pormenor da abertura')}
              >
                <circle r={o.diameter / 2} fill="#37565b" />
                <circle r={o.clearDiameter / 2} fill="white" />
                {faces.map(
                  (c, i) =>
                    c.faceEnvelope && (
                      <circle
                        key={i}
                        cx={c.faceEnvelope.centre[0]}
                        cy={-c.faceEnvelope.centre[1]}
                        r={c.faceEnvelope.radius}
                        fill={c.status === 'fits' ? '#139f89' : '#dc5431'}
                        fillOpacity=".53"
                        stroke={c.status === 'fits' ? '#067767' : '#bd3314'}
                        strokeWidth={radius / 35}
                      />
                    ),
                )}
              </svg>
              <div>
                {t('Service envelope', 'Envolvente da instalação')}
                <br />
                {faces
                  .map((c) => 'Ø ' + Number(((c.faceEnvelope?.radius ?? 0) * 2).toFixed(2)) + ' mm')
                  .join(', ')}
                <br />
                {t('Sleeve', 'Manga')} · {o.sleeve} mm
              </div>
            </div>
          )}
          {o.issues.map((q) => (
            <div key={q} data-issue={q}>
              {names[q]}
            </div>
          ))}
          {!disabled && match?.test(line) && (
            <form
              key={current + line}
              onSubmit={(e) => {
                e.preventDefault()
                const form = new FormData(e.currentTarget),
                  diameter = Number(form.get('bore')),
                  sleeve = Number(form.get('sleeve')),
                  sealed = form.has('sealed')
                lines[o.line - 1] = line.replace(
                  match,
                  (_, prefix: string, suffix: string) =>
                    prefix +
                    diameter +
                    ' mm' +
                    (sleeve ? ' sleeve ' + sleeve + ' mm' : '') +
                    (sealed ? ' sealed' : '') +
                    suffix,
                )
                const next = lines.join('\n'),
                  r = compile(next)
                if (!r.success) {
                  warn(r.diagnostics[0]?.message ?? 'P069')
                  return
                }
                const updated = r.model.routingMm?.foundations
                  ?.find((q) => q.id === s.id)
                  ?.openings.find((q) => q.id === o.id)
                if (
                  !updated ||
                  updated.diameter !== diameter ||
                  updated.sleeve !== sleeve ||
                  updated.sealed !== sealed
                ) {
                  warn(t('Review source', 'Rever fonte'))
                  return
                }
                select(openingKey(o.id))
                warn('')
                if (next !== source) save(next)
              }}
            >
              <label>
                {t('Bore Ø (mm)', 'Furo Ø (mm)')}
                <input type="number" min="1" name="bore" defaultValue={o.diameter} required />
              </label>
              <label>
                {t('Sleeve wall (mm)', 'Espessura da manga (mm)')}
                <input type="number" min="0" name="sleeve" defaultValue={o.sleeve} required />
              </label>
              <label>
                <input type="checkbox" name="sealed" defaultChecked={o.sealed} />
                {t('Seal declared', 'Selagem declarada')}
              </label>
              <button id="base-save">{t('Apply', 'Aplicar')}</button>
            </form>
          )}
        </>
      )}
      {error && <div role="alert">{error}</div>}
      <small>
        {t(
          'Radial margin only. Review every penetration with the structural engineer.',
          'Folga radial geométrica. Rever cada abertura com o projetista de estruturas.',
        )}
      </small>
    </div>
  )
}
