import { useState } from 'react'
import { ventilation } from '../sdk/ventilation'
import type { Model, Result } from '../sdk/model'
import { t } from '../web/locale'
const labels: Record<string, string> = {
  access: t('Review maintenance access', 'Verificar acesso para manutenção'),
  disconnected: t('Disconnected', 'Sem ligação'),
  mixing: t('Mixed streams', 'Mistura de circuitos'),
  room: t('Outside room', 'Fora do compartimento'),
  inside: t('Indoor exterior terminal', 'Terminal exterior no interior'),
  cycle: t('Cycle', 'Ciclo'),
  bypass: t('Unit bypass', 'Percurso sem passar pela unidade'),
  path: t('Incomplete path', 'Percurso incompleto'),
  flow: t('Flow mismatch', 'Caudais incompatíveis'),
  transfer: t('Room imbalance', 'Desequilíbrio no compartimento'),
  balance: t('Unit imbalance', 'Desequilíbrio global'),
  plenum: t('Check ceiling void', 'Verificar espaço no teto falso'),
  wallCrossing: t('Wall crossing', 'Atravessamento de parede'),
  slabCrossing: t('Slab crossing', 'Atravessamento de laje'),
  structure: t('Structure', 'Estrutura'),
  shaftFit: t('Shaft fit', 'Espaço na courette'),
  shaftAccess: t('Shaft access', 'Acesso à courette'),
  opening: t('Opening', 'Vão'),
  wallFit: t('Wall fit', 'Espessura de parede'),
  hostExtent: t('Beyond wall height', 'Fora da altura da parede'),
}
export function Ventilation({
  model,
  source,
  compile,
  save,
  disabled,
}: {
  model: Model
  source: string
  compile: (s: string) => Result
  save: (s: string) => void
  disabled: boolean
}) {
  const systems = ventilation(model)
  const [key, set] = useState(''),
    [run, select] = useState(''),
    [error, warn] = useState('')
  const s = systems.find((v) => v.id === key) ?? systems[0]
  if (!s) return <p>{t('Open Ventilation.arq or WC.arq', 'Abra Ventilation.arq ou WC.arq')}</p>
  const d = s.runs.find((v) => v.id === run) ?? s.runs[0]!
  const lines = source.split('\n'),
    line = lines[d.line - 1] ?? ''
  const match = new RegExp(
    '^(\\s*duct\\s+' + d.id + '\\s+[^/]*?\\bflow\\s+)([0-9.]+)(?=\\s+m3/h\\b)',
  )
  const editable = Number(line.match(match)?.[2]) === d.flow
  const air = t('Supply', 'Insuflação'),
    out = t('Extract', 'Extração')
  return (
    <div className="routeReview" data-air={s.id}>
      <select
        aria-label="VMC"
        value={s.id}
        onChange={(e) => {
          set(e.target.value)
          select('')
          warn('')
        }}
      >
        {systems.map((q) => (
          <option key={q.id} value={q.id}>
            {q.floor} / {q.id} · {q.kind}
          </option>
        ))}
      </select>
      <p>
        <b style={{ color: '#007f83' }}>
          {air} {s.totals.supply}
        </b>{' '}
        ·{' '}
        <b style={{ color: '#ab501f' }}>
          {out} {s.totals.extract}
        </b>{' '}
        m³/h
      </p>
      <strong>{t('Room balance', 'Balanço por compartimento')} · m³/h</strong>
      {s.balances.map((b) => (
        <div key={b.room} data-room={b.room}>
          <b>
            {b.room} · {b.net > 0 ? '+' : ''}
            {+b.net.toFixed(3)}
          </b>
          <br />
          {air} {b.supply} · {out} {b.extract}
          <br />
          {t('Transfer', 'Transferência')} +{b.incoming} / −{b.outgoing}
        </div>
      ))}
      {s.transfers.map((q, i) => (
        <div key={i}>
          {q.from ?? t('Outside', 'Exterior')} → {q.to} · {q.flow} m³/h
        </div>
      ))}
      <select
        id="air-run"
        aria-label={t('Duct', 'Conduta')}
        value={d.id}
        onChange={(e) => {
          select(e.target.value)
          warn('')
        }}
      >
        {s.runs.map((r) => (
          <option key={r.id} value={r.id}>
            {r.id} · {r.from} → {r.to}
          </option>
        ))}
      </select>
      <p>
        {d.height ? d.width + ' × ' + d.height : 'Ø ' + d.width} mm · {d.host ?? d.mode} ·{' '}
        {d.lengthM.toFixed(2)} m · {d.velocity.toFixed(2)} m/s
      </p>
      {editable && !disabled ? (
        <form
          key={s.id + d.id + d.flow}
          onSubmit={(e) => {
            e.preventDefault()
            const q = Number(new FormData(e.currentTarget).get('flow'))
            if (!Number.isFinite(q) || q <= 0) return
            lines[d.line - 1] = line.replace(match, (_, prefix: string) => prefix + q)
            const next = lines.join('\n'),
              result = compile(next)
            if (
              !result.success ||
              result.model.routingMm?.ventilation
                ?.find((v) => v.id === s.id)
                ?.ducts.find((v) => v.id === d.id)?.flow !== q
            ) {
              warn(t('Review source', 'Rever fonte'))
              return
            }
            warn('')
            save(next)
          }}
        >
          <label>
            {t('Declared flow', 'Caudal declarado')} (m³/h)
            <input
              type="number"
              name="flow"
              min="0.001"
              step="any"
              required
              defaultValue={d.flow}
            />
          </label>
          <button id="air-save">{t('Apply to duct', 'Aplicar à conduta')}</button>
        </form>
      ) : (
        <p>{d.flow} m³/h</p>
      )}
      {error}
      <strong>
        {t('Flow and access checks', 'Caudais e acesso')} · {s.issues.length}
      </strong>
      {s.issues.map((v, i) => (
        <div key={i} data-issue={v.code}>
          {labels[v.code]} · {v.target}
        </div>
      ))}
      <strong>
        {t('Coordination', 'Coordenação')} · {s.runs.reduce((a, r) => a + r.findings.length, 0)}
      </strong>
      {s.runs.map((r) =>
        r.findings.map((v, i) => (
          <div key={r.id + '/' + i}>
            {r.id} · {labels[v.code] ?? v.code} · {v.target}
          </div>
        )),
      )}
      <small>
        {t(
          'Declared flows only. Pressure losses and capacity require review.',
          'Caudais declarados. Rever perdas de carga e capacidade com o projetista.',
        )}
      </small>
    </div>
  )
}
