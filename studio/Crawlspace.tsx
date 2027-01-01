import { useState } from 'react'
import { crawlspaces } from '../sdk/crawlspace'
import { t } from '../web/locale'
import type { Model, Result } from '../sdk/model'
const labels: Record<string, string> = {
  isolated: t('No outlet', 'Sem saída'),
  single: t('Single outlet', 'Saída única'),
  multiple: t('Different façades', 'Fachadas distintas'),
  sameSide: t('Same façade', 'Mesma fachada'),
  blocked: t('Blocked', 'Obstruído'),
  foundation: t('Foundation conflict', 'Conflito com fundação'),
  outsideTerrain:t('Outside survey · fallback level','Fora da grelha · cota manual'),
  grade: t('At or below grade', 'À cota do terreno ou abaixo'),
  waterproofing: t('Review waterproofing', 'Rever impermeabilização'),
  rain: t('Check stormwater proximity', 'Verificar proximidade à rede pluvial'),
  host: t('Check wall axis', 'Verificar eixo da parede'),
  wallFit: t('Wall thickness', 'Espessura de parede'),
  hostExtent: t('Beyond wall height', 'Fora da altura da parede'),
  slabCrossing: t('Slab crossing', 'Atravessamento de laje'),
  wallCrossing: t('Wall crossing', 'Atravessamento de parede'),
  structure: t('Structure', 'Estrutura'),
  opening: t('Opening', 'Vão'),
  inside: t('Inside', 'Interior'),
}
export function Crawlspace({
  model,
  source,
  save,
  compile,
  disabled,
}: {
  model: Model
  source: string
  save: (s: string) => void
  compile: (s: string) => Result
  disabled: boolean
}) {
  const spaces = crawlspaces(model)
  const [key, set] = useState(''),
    [run, pick] = useState(''),
    [error, warn] = useState('')
  const s = spaces.find((q) => q.id === key) ?? spaces[0]
  if (!s) return <p>{t('Open Crawlspace.arq', 'Abra Crawlspace.arq')}</p>
  const v = s.vents.find((q) => q.id === run) ?? s.vents[0]
  const x = Math.min(...s.zones.map((z) => z.at[0])),
    y = Math.min(...s.zones.map((z) => z.at[1]))
  const w = Math.max(...s.zones.map((z) => z.at[0] + z.size[0])) - x,
    h = Math.max(...s.zones.map((z) => z.at[1] + z.size[1])) - y
  const u = Math.max(w, h) / 40
  const lines = source.split('\n'),
    line = lines[(v?.line ?? 0) - 1] ?? ''
  const [decl] = line.split('//')
  const canEdit =
    v &&
    decl?.trim().startsWith((v.to ? 'passage ' : 'vent ') + v.id + ' ') &&
    !/[{}]|\s(vent|passage)\s/.test(decl.trim())
  function toggle() {
    if (!v || !decl) return
    const i = v.line - 1
    const next = decl.trimEnd()
    lines[i] =
      (v.blocked ? next.replace(/\s+blocked$/, '') : next + ' blocked') + line.slice(next.length)
    const text = lines.join('\n'),
      r = compile(text)
    if (
      !r.success ||
      r.model.routingMm?.crawlspaces?.find((q) => q.id === s!.id)?.vents.find((q) => q.id === v.id)
        ?.blocked !== !v.blocked
    ) {
      warn(t('Edit the source', 'Editar na fonte'))
      return
    }
    warn('')
    save(text)
  }
  const grade = v?.localGrade ?? s.grade
  const low = Math.min(s.ground, grade) - 100,
    high = Math.max(0, grade, v?.top ?? 0) + 100
  const Y = (z: number) => 124 - (110 * (z - low)) / (high - low)
  return (
    <div className="routeReview" data-air={s.id} data-crawl={s.id}>
      <select
        value={s.id}
        aria-label={t('Crawl space', 'Desvão')}
        onChange={(e) => {
          set(e.target.value)
          pick('')
        }}
      >
        {spaces.map((q) => (
          <option key={q.id}>{q.id}</option>
        ))}
      </select>
      <strong>
        {s.volumeM3.toFixed(2)} m³ · {s.height} mm {t('clear height', 'de altura livre')}
      </strong>
      <svg
        role="img"
        aria-label={t('Zone plan', 'Planta das zonas')}
        width="100%"
        viewBox={[x - u * 3, -y - h - u * 3, w + 6 * u, h + 6 * u].join(' ')}
      >
        {s.zones.map((z) => (
          <g key={z.id}>
            <rect
              x={z.at[0]}
              y={-z.at[1] - z.size[1]}
              width={z.size[0]}
              height={z.size[1]}
              fill={
                z.status === 'multiple'
                  ? '#d8f2e9'
                  : z.status === 'isolated'
                    ? '#ffcdba'
                    : '#f9e9bd'
              }
              stroke="#486766"
              strokeWidth={u / 5}
            />
            <text
              x={z.at[0] + z.size[0] / 2}
              y={-z.at[1] - z.size[1] / 2}
              textAnchor="middle"
              fontSize={u * 2}
            >
              {z.id}
            </text>
          </g>
        ))}
        {s.vents.map((q) => (
          <circle
            key={q.id}
            cx={q.path[1]![0]}
            cy={-q.path[1]![1]}
            r={u}
            fill={!q.open ? '#c94929' : q.to ? '#2964ce' : '#06796d'}
            stroke={v === q ? '#152933' : 'white'}
            strokeWidth={u / 3}
            onClick={() => pick(q.id)}
            style={{ cursor: 'pointer' }}
          />
        ))}
      </svg>
      {s.zones.map((z) => (
        <div key={z.id} data-zone={z.id}>
          <b>{z.id}</b> · {labels[z.status]} · {z.exits.join(', ') || '—'}
        </div>
      ))}
      {v && (
        <>
          <select id="crawl-run" value={v.id} onChange={(e) => pick(e.target.value)}>
            {s.vents.map((q) => (
              <option key={q.id} value={q.id}>
                {q.id} · {q.from} → {q.to ?? q.side}
              </option>
            ))}
          </select>
          <strong>
            {t('Section', 'Corte')} · Ø {v.diameter} mm · {v.mode}
          </strong>
          <svg
            width="100%"
            viewBox="0 0 300 140"
            aria-label={t('Schematic section', 'Corte esquemático')}
          >
            <rect
              x="4"
              y={Y(s.underside)}
              width="125"
              height={Y(s.ground) - Y(s.underside)}
              fill="#d8f2e9"
            />
            <rect x="4" y={Y(0)} width="125" height={Y(s.underside) - Y(0)} fill="#687979" />
            {!v.to && (
              <>
                <path d={'M130 ' + Y(grade) + 'H300'} stroke="#916444" strokeDasharray="4 2" />
                <text x="192" y={Y(grade) - 4} fontSize="10">
                  {t('Grade', 'Terreno')} {grade}
                </text>
              </>
            )}
            <path
              d={'M65 ' + Y(v.path[0]![2]) + 'H170 V' + Y(v.path.at(-1)![2])}
              stroke={v.open ? '#087868' : '#c94929'}
              strokeWidth="5"
              fill="none"
            />
            <text x="4" y="137" fontSize="11">
              {t('Ground', 'Fundo')} {s.ground} mm
            </text>
          </svg>
          {!disabled && canEdit && (
            <button id="crawl-toggle" onClick={toggle}>
              {v.blocked ? t('Reopen', 'Desobstruir') : t('Block opening', 'Simular obstrução')}
            </button>
          )}
          {error}
          {v.checks.map((c) => {
            const [k, ...rest] = c.split(' · ')
            return <div key={c}>{[labels[k!] ?? k, ...rest].join(' · ')}</div>
          })}
        </>
      )}
      <small>
        {t(
          'Paths only. Air exchange and moisture require separate review.',
          'Apenas conectividade. Verificar ventilação e humidade separadamente.',
        )}
      </small>
    </div>
  )
}
