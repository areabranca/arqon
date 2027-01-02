import {
  maxRefinements,
  type DesignReview,
  type DesignStudy,
  type RefinementResult,
} from '../sdk/refinement'
import type { Model } from '../sdk/model'
import { useState } from 'react'

type Row = DesignReview['report']['options'][number]
export function saveDesign(name: string, data: unknown) {
  const a = document.createElement('a')
  a.download = name
  a.href = URL.createObjectURL(
    new Blob([typeof data === 'string' ? data : JSON.stringify(data, null, 2)], {
      type: 'text/plain;charset=utf-8',
    }),
  )
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
const number = (n: number | null, digits = 2) =>
  n === null ? '—' : n.toLocaleString('pt-PT', { maximumFractionDigits: digits })
const eur = (n: number | null) =>
  n === null
    ? '—'
    : new Intl.NumberFormat('pt-PT', {
        style: 'currency',
        currency: 'EUR',
        maximumFractionDigits: 0,
      }).format(n)
const status: Record<string, string> = {
  changed: 'Apoios alterados',
  interference: 'Interferência',
  incomplete: 'Dados parciais',
  retained: 'Apoios mantidos',
}
const title = (r: Row) => (r.id === 'base' ? 'Base' : r.id + ' · ' + r.label)
function viewbox(models: Model[], level: string) {
  let x = Infinity,
    y = Infinity,
    a = -Infinity,
    b = -Infinity
  for (const model of models)
    for (const f of model.floors)
      if (f.name === level) {
        for (const w of f.walls)
          for (const [u, v] of [w.from, w.to]) {
            x = Math.min(x, u)
            y = Math.min(y, v)
            a = Math.max(a, u)
            b = Math.max(b, v)
          }
        for (const room of f.rooms)
          for (const [u, v] of room.boundary) {
            x = Math.min(x, u)
            y = Math.min(y, v)
            a = Math.max(a, u)
            b = Math.max(b, v)
          }
      }
  return Number.isFinite(x) ? [x - 0.6, -b - 0.6, a - x + 1.2, b - y + 1.2].join(' ') : '0 0 1 1'
}
function Plan({ model, level, box }: { model: Model; level: string; box: string }) {
  const f = model.floors.find((q) => q.name === level)
  if (!f) return <span>Piso ausente</span>
  return (
    <svg className="design-plan" viewBox={box} aria-label={'Planta · ' + level} role="img">
      {f.rooms.map((r, i) => (
        <g key={r.name}>
          <polygon
            points={r.boundary.map(([x, y]) => x + ',' + -y).join(' ')}
            fill={['#d5eae1', '#f5e8ce', '#dce9f2', '#e1e9d8', '#eedfd8'][i % 5]}
            stroke="#98aaa8"
            strokeWidth=".04"
          />
          {r.area > 3 && (
            <text
              x={r.centroid[0]}
              y={-r.centroid[1] + 0.16}
              textAnchor="middle"
              fill="#284842"
              fontSize={Math.min(
                0.62,
                r.width / (0.68 * Math.min(11, r.name.length)),
                r.depth * 0.6,
              )}
            >
              {r.name.slice(0, 11)}
            </text>
          )}
        </g>
      ))}
      {f.walls.map((w) => {
        const [x, y] = w.from,
          dx = w.to[0] - x,
          dy = w.to[1] - y
        return (
          <g
            key={w.id}
            transform={
              'translate(' +
              x +
              ' ' +
              -y +
              ') rotate(' +
              (-Math.atan2(dy, dx) * 180) / Math.PI +
              ')'
            }
          >
            <line x2={Math.hypot(dx, dy)} stroke="#2b4947" strokeWidth={w.thickness} />
            {w.openings.map((o) => (
              <g key={o.id}>
                <line
                  x1={o.offset}
                  x2={o.offset + o.width}
                  stroke="white"
                  strokeWidth={w.thickness + 0.035}
                />
                {o.kind === 'window' && (
                  <line x1={o.offset} x2={o.offset + o.width} stroke="#2588ae" strokeWidth=".105" />
                )}
              </g>
            ))}
          </g>
        )
      })}
      {f.members
        ?.filter((m) => m.kind === 'column')
        .map((m) => (
          <rect
            key={m.id}
            x={m.x}
            y={-m.y - m.depth}
            width={m.width}
            height={m.depth}
            fill="#b14b16"
            stroke="#b14b16"
            strokeWidth=".05"
          />
        ))}
    </svg>
  )
}
function Detail({ row: r }: { row: Row }) {
  return (
    <div className="design-detail">
      <div>
        <h4>Programa do cliente</h4>
        {r.brief.checks.map((q) => (
          <p key={q.id}>
            <b data-check-state={q.status}>
              {q.status === 'pass' ? 'Cumpre' : q.status === 'fail' ? 'Falha' : 'Rever'}
            </b>{' '}
            {q.label} {q.priority === 'preference' ? '(preferência)' : ''}{' '}
            {q.value !== null ? ' · ' + number(q.value) : ''}
          </p>
        ))}
        <h4>Quantidades e custo</h4>
        <p>
          {r.budget.items} artigos · {r.budget.unpriced} sem preço. Subtotal com preço{' '}
          {eur(r.budget.pricedEUR)}.
        </p>
        <p>Margem na estimativa por área · {eur(r.budget.balanceEUR)}</p>
      </div>
      <div>
        <h4>Parcela e PDM</h4>
        {r.site && (
          <p>
            Implantação {number(r.site.footprintM2)} m² · lote {number(r.site.areaM2)} m²
          </p>
        )}
        {r.site?.edges
          .filter((e) => !e.within)
          .map((e) => (
            <p key={e.edge}>
              Lado {e.edge} · {number(e.actualM)} m de {number(e.minimumM)} m
            </p>
          ))}
        <p>
          {r.site?.municipal?.pack ?? 'Sem avaliação'} · {r.site?.municipal?.zone}
        </p>
        {r.site?.municipal?.findings.map((f) => (
          <p key={f.key} title={f.note}>
            <b data-check-state={f.status}>
              {
                { within: 'Dentro', outside: 'Excede', missing: 'Em falta', review: 'Rever' }[
                  f.status
                ]
              }
            </b>{' '}
            {f.label} · {number(f.actual, 3)} / {number(f.limit, 3)} {f.unit} · {f.article}
          </p>
        ))}
      </div>
      <div>
        <h4>Terreno e estrutura</h4>
        {r.land && (
          <p>
            Levantamento · {number(r.land.coveredM2)} de {number(r.land.areaM2)} m² no piso{' '}
            {r.land.floor}. Plataforma horizontal de estudo à cota do piso.
          </p>
        )}
        <p>
          {status[r.structure.status]} · {r.structure.summary.contactsLostOrReduced} contactos
          reduzidos
        </p>
        {r.structure.interferences.slice(0, 6).map((h) => (
          <p key={h.target + h.member}>
            {h.target} × {h.member}
            {h.state === 'resolved' ? ' · resolvida' : ''}
          </p>
        ))}
        {!!r.structure.affected.length && (
          <p>
            Rever ·{' '}
            {r.structure.affected
              .slice(0, 10)
              .map((a) => a.id)
              .join(', ')}
          </p>
        )}
        <details>
          <summary>Confirmações pendentes · {r.pending.length}</summary>
          {r.pending.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </details>
      </div>
    </div>
  )
}
// Keep up to four plans legible, with a direct route back to every previous comparison.
export function visibleIndices(review: DesignReview, focus: string) {
  const steps = review.report.refinements
  const step = steps.find((s) => s.id === focus)
  if (!step) return review.entries.slice(0, review.report.program.count + 1).map((_, i) => i)
  let first = step.parentId
  for (const s of [...steps].reverse()) if (s.id === first) first = s.parentId
  return [...new Set(['base', first, step.parentId, step.id])].map((id) =>
    review.entries.findIndex((e) => e.id === id),
  )
}
function Impact({ step, child }: { step: RefinementResult; child: Row }) {
  const c = step.change
  const { summary, interferences } = c.structure
  const signed = (n: number | null) => (n === null ? '—' : (n > 0 ? '+' : '') + number(n))
  const labels: Record<string, string> = {
    pass: 'cumpre',
    fail: 'falha',
    unknown: 'por medir',
    within: 'dentro',
    outside: 'excede',
    review: 'rever',
    missing: 'em falta',
  }
  const transition = (x: string | null, y: string | null) =>
    x === y ? '' : ' · ' + (labels[x ?? ''] ?? '—') + ' → ' + (labels[y ?? ''] ?? '—')
  const costs = c.estimateEUR
  return (
    <section className="design-impact" data-design-impact>
      <div>
        <strong>
          {step.parentId} → {step.id}
        </strong>{' '}
        {step.instruction}
      </div>
      <div className="design-deltas">
        <div>
          <h4>Programa</h4>
          <p>Área bruta · {signed(c.grossM2)} m²</p>
          {c.rooms.map((room) => (
            <p key={room.target}>
              {room.target} · {number(room.before)} → {number(room.after)} m²
            </p>
          ))}
          {c.brief.length ? (
            c.brief.map((q) => (
              <p key={q.id}>
                {q.label} · {number(q.before)} → {number(q.after)}
                {transition(q.from, q.to)}
              </p>
            ))
          ) : (
            <p>Sem alteração nos critérios medidos</p>
          )}
        </div>
        <div>
          <h4>Orçamento</h4>
          <p>
            Variação ·{' '}
            <b>
              {costs !== null && costs > 0 ? '+' : ''}
              {eur(costs)}
            </b>
          </p>
          <p className={(child.budget.balanceEUR ?? 0) < 0 ? 'design-bad' : ''}>
            Margem · {eur(child.budget.balanceEUR)}
          </p>
        </div>
        <div>
          <h4>PDM</h4>
          {!child.site?.municipal ? (
            <p>Por verificar</p>
          ) : c.pdm.length ? (
            c.pdm.map((f) => (
              <p key={f.key}>
                {f.label} · {number(f.before, 3)} → {number(f.after, 3)} {f.unit}
                {transition(f.from, f.to)}
              </p>
            ))
          ) : (
            <p>Sem alteração nas medições</p>
          )}
        </div>
        <div>
          <h4>Estrutura face a {step.parentId}</h4>
          <p>
            {status[c.structure.status]} · {summary.contactsLostOrReduced} contactos reduzidos
          </p>
          {interferences
            .filter((h) => h.state !== 'existing')
            .map((h, i) => (
              <p key={i}>
                {h.target} × {h.member} ·{' '}
                {h.state === 'resolved' ? 'resolvida' : h.state === 'new' ? 'nova' : 'alterada'}
              </p>
            ))}
          <p>{summary.remainingInterferences} interferências detetadas por resolver</p>
        </div>
      </div>
      {!!c.added.length && <p className="design-bad">Novos conflitos · {c.added.join(' · ')}</p>}
      {!!c.removed.length && <p>Deixaram de ser assinalados · {c.removed.join(' · ')}</p>}
    </section>
  )
}

type Props = {
  data: DesignReview
  record: DesignStudy
  focus: string
  switchTo: (id: string) => void
  indices: number[]
  selected: number
  select: (i: number) => void
  preview: () => void
  refine: () => void
}
export function DesignBoard({
  data,
  record,
  selected: active,
  select: choose,
  preview,
  refine,
  focus,
  switchTo,
  indices,
}: Props) {
  const { report } = data
  const entries = indices.map((i) => data.entries[i]!)
  const rows = indices.map((i) => report.options[i]!)
  const selected = indices.indexOf(active)
  const select = (i: number) => choose(indices[i]!)
  const r = rows[selected]!,
    p = report.program
  const steps = report.refinements
  const step = steps.find((x) => x.id === r.id)
  const name = (steps.at(-1)?.requestId ?? report.requestId).slice(0, 10)
  const levels = [...new Set(entries.flatMap((e) => e.model.floors.map((f) => f.name)))]
  const [floor, setLevel] = useState(levels[0]!)
  const level = levels.includes(floor) ? floor : levels[0]!
  const box = viewbox(
    entries.map((e) => e.model),
    level,
  )
  const rowspec: Array<[string, (o: Row) => string]> = [
    [
      'Programa obrigatório',
      (o) => {
        const need = o.brief.checks.filter((q) => q.priority === 'required')
        return need.length
          ? need.filter((q) => q.status === 'pass').length + ' / ' + need.length
          : '—'
      },
    ],
    ['Área útil das divisões', (o) => number(o.brief.area) + ' m²'],
    ['Área bruta de estudo', (o) => number(o.grossM2) + ' m²'],
    ['Estimativa por área', (o) => eur(o.budget.estimateEUR)],
    [
      'Corte / aterro · m³',
      (o) => number(o.land?.cutM3 ?? null, 1) + ' / ' + number(o.land?.fillM3 ?? null, 1),
    ],
    [
      'PDM · fora / por rever',
      (o) => {
        const a = o.site?.municipal?.findings
        return a
          ? a.filter((f) => f.status === 'outside').length +
              ' / ' +
              a.filter((f) => ['missing', 'review'].includes(f.status)).length
          : '—'
      },
    ],
    ['Estrutura', (o) => status[o.structure.status] ?? 'Rever'],
    ['Conflitos detetados', (o) => String(o.conflicts.length)],
  ]
  return (
    <>
      <div className="design-bar">
        <span>
          {report.building} · {report.baseRevision.slice(0, 10)} ·{' '}
          {p.budgetEUR === null ? 'Sem teto de custo' : 'Orçamento ' + eur(p.budgetEUR)}
        </span>
        {steps.length > 0 && (
          <label className="design-history">
            Histórico
            <select data-design-history value={focus} onChange={(e) => switchTo(e.target.value)}>
              <option value="">Alternativas iniciais</option>
              {steps.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.parentId} → {s.id} · {data.entries.find((e) => e.id === s.id)?.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          data-design-study
          onClick={() => saveDesign('Estudo-' + name + '.json', { ...record, selectedId: r.id })}
        >
          Descarregar estudo
        </button>
        <button
          data-design-report
          onClick={() => saveDesign('Comparacao-' + name + '.json', report)}
        >
          Relatório JSON
        </button>
      </div>
      <div className="design-scroll">
        <table className="design-grid">
          <thead>
            <tr>
              <th>
                <label>
                  Plantas à escala comum
                  <select
                    aria-label="Piso"
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                  >
                    {levels.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                </label>
                <small>
                  Azul · vãos de janela
                  <br />
                  Laranja · pilares
                </small>
              </th>
              {entries.map((e, i) => (
                <th key={e.id} data-chosen={i === selected}>
                  <button
                    data-design-option={e.id}
                    aria-pressed={i === selected}
                    onClick={() => select(i)}
                  >
                    <span>{title(rows[i]!)}</span>
                    <Plan model={e.model} level={level} box={box} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rowspec.map(([label, field], j) => (
              <tr key={label}>
                <th>{label}</th>
                {rows.map((o, i) => (
                  <td
                    key={o.id}
                    data-chosen={i === selected}
                    className={
                      (j === 7 && o.conflicts.length) ||
                      (j === 3 && (o.budget.balanceEUR ?? 0) < 0) ||
                      (j === 6 && o.structure.status === 'interference')
                        ? 'design-bad'
                        : ''
                    }
                    onClick={() => select(i)}
                  >
                    {field(o)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="design-bar">
        <h3>{title(r)}</h3>
        {selected > 0 && (
          <button
            data-design-refine
            className="design-primary"
            disabled={steps.length >= maxRefinements}
            onClick={refine}
          >
            {steps.length >= maxRefinements
              ? 'Limite de refinamentos atingido'
              : 'Refinar ' + r.id + ' com Codex'}
          </button>
        )}
        <button data-design-preview onClick={preview}>
          Ver no Studio
        </button>
        {selected > 0 && (
          <button
            data-design-download
            onClick={() =>
              saveDesign(report.building + '-' + r.id + '-rascunho.arq', entries[selected]!.source)
            }
          >
            Descarregar rascunho .arq
          </button>
        )}
      </div>
      {step && <Impact step={step} child={r} />}
      <p>{r.intent}</p>
      {r.conflicts.length > 0 && <p className="design-warning">{r.conflicts.join(' · ')}</p>}
      <Detail row={r} />
      <p className="design-fine">
        {p.unitEUR !== null &&
          'Estimativa = área bruta × ' +
            eur(p.unitEUR) +
            '/m² + ' +
            eur(p.fixedEUR) +
            '. ' +
            p.costBasis}{' '}
        {r.pdm && 'mode' in r.pdm && r.pdm.mode === 'simulation' ? 'PDM simulado. ' : ''}Rever o
        programa, enquadramento urbanístico, terreno e estabilidade com os técnicos responsáveis.
      </p>
    </>
  )
}
