import { sheetText, replaceRouting } from '../sdk/native-routing'
import { useState } from 'react'
import { membraneReport, roles } from '../sdk/membranes'
import type { Model, Result } from '../sdk/model'
import { t } from '../web/locale'

type Props = {
  model: Model
  source: string
  compile: (s: string) => Result
  save: (s: string) => void
  disabled: boolean
}
const labels = {
  roof: t('Roof', 'Cobertura'),
  flashing: t('Flashing', 'Rufo'),
  drip: t('Drip', 'Pingadeira'),
  foundation: t('Foundation', 'Fundação'),
  buried: t('Below grade', 'Parede enterrada'),
  vapour: t('Vapour barrier', 'Barreira de vapor'),
  waterproofing: t('Waterproofing', 'Impermeabilização'),
}
const problems = {
  gap: t('Gap', 'Interrupção'),
  short: t('Short lap', 'Sobreposição curta'),
  excess: t('Excess lap', 'Sobreposição excessiva'),
  termination: t('Ends apart', 'Extremos separados'),
  butt: t('Butt', 'Topo'),
  lap: t('Lap', 'Sobreposição'),
}
export function Membranes({ model, source, compile, save, disabled }: Props) {
  const { runs, issues, quantities } = membraneReport(model)
  const hosts = model.floors.flatMap((f) =>
    f.walls
      .filter(
        (w) => w.sides.length === 1 && !w.mitre && /\.(north|south|east|west)$/.test(w.sides[0]!),
      )
      .map((w) => ({ id: f.name + '/' + w.id, length: Math.round((w.end - w.start) * 1000) })),
  )
  const [current, select] = useState(runs[0]?.id ?? '')
  const r = runs.find((q) => q.id === current)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [note, tell] = useState('')
  function choose(v: string) {
    select(v)
    setDraft({})
    tell('')
  }
  const initial = {
    id: r?.id ?? '',
    role: r?.role ?? 'waterproofing',
    material: r?.material ?? model.materials[0]?.id ?? '',
    host: r?.host ?? hosts[0]?.id ?? '',
    mm: String(r?.mm ?? 2),
    path: JSON.stringify(
      r?.path ?? [
        [1, -200],
        [1, 200],
      ],
    ),
    range: r ? JSON.stringify(r.range) : '',
    lap: String(r?.lap ?? 0),
    connect: r?.connect ?? '',
    strips: r ? JSON.stringify(r.strips) : '',
  }
  const v = { ...initial, ...draft }
  const length = hosts.find((h) => h.id === v.host)?.length
  function field(key: keyof typeof initial, label: string, options?: string[]) {
    const props = {
      id: 'mem-' + key,
      value: v[key],
      onChange: (e: { target: { value: string } }) => {
        setDraft({ ...draft, [key]: e.target.value })
        tell('')
      },
    }
    return (
      <label>
        {label}
        {options ? (
          <select {...props}>
            {options.map((o) => (
              <option key={o} value={o}>
                {key === 'role' ? labels[o as keyof typeof labels] : o || '—'}
              </option>
            ))}
          </select>
        ) : (
          <input
            {...props}
            placeholder={
              key === 'strips'
                ? '[[0,' + length + ']]'
                : key === 'range'
                  ? '[0,' + length + ']'
                  : ''
            }
          />
        )}
      </label>
    )
  }
  function apply(remove = false) {
    try {
      const eol = source.includes('\r\n') ? '\r\n' : '\n'
      const lines = source.split(eol)
      const native = model.routingMm?.sheets.find((q) => q.id === r?.id)
      let edited: string | undefined
      if (remove && native) edited = replaceRouting(source, 'roofSheet', native.id, '')
      else if (remove && r) lines.splice(r.line - 1, 1)
      else {
        const range = v.range ? JSON.parse(v.range) : [0, length]
        const spec = {
          id: v.id,
          host: v.host,
          role: v.role,
          material: v.material,
          mm: Number(v.mm),
          path: JSON.parse(v.path),
          strips: v.strips ? JSON.parse(v.strips) : [range],
          range,
          lap: Number(v.lap),
          connect: v.connect || undefined,
        }
        const text = '// @membrane ' + JSON.stringify(spec)
        if (native) {
          if (spec.role !== 'roof' || spec.connect) throw Error('Expected independent roof sheet')
          edited = replaceRouting(source, 'roofSheet', native.id, sheetText(spec))
        } else if (r) lines[r.line - 1] = text
        else lines.splice(lines.at(-1) === '' ? lines.length - 1 : lines.length, 0, text)
      }
      const next = edited ?? lines.join(eol)
      const checked = compile(next)
      if (!checked.success) throw Error(checked.diagnostics[0]?.message)
      if (next !== source) save(next)
      choose(remove ? '' : v.id)
      tell(t('Applied to source', 'Aplicado à fonte'))
    } catch (e) {
      tell(String(e))
    }
  }
  return (
    <section className="membranes">
      <strong>
        {t('Envelope paths', 'Percursos da envolvente')} · {runs.length}
      </strong>
      <small>
        {t(
          'Study only. Blue membranes, violet vapour barriers, amber metal trims.',
          'Estudo geométrico. Membranas a azul, barreiras de vapor a violeta e remates a ocre.',
        )}
      </small>
      {issues.map((j, i) => (
        <button className="mem-issue" key={i} onClick={() => choose(j.id)}>
          {j.id} · {problems[j.kind]} {j.mm} mm · {t('at', 'aos')} {j.at} mm
        </button>
      ))}
      {quantities.map((q) => (
        <div key={q.material}>
          <b>{q.material}</b> · {q.grossM2} m²
          <br />
          <small>
            {t('Covered', 'Coberta')} {q.coveredM2} m² · {t('Laps', 'Sobreposições')} {q.overlapM2}{' '}
            m²
          </small>
        </div>
      ))}
      <label>
        {t('Path', 'Percurso')}
        <select id="mem-run" value={r?.id ?? ''} onChange={(e) => choose(e.target.value)}>
          <option value="">+ {t('New', 'Novo')}</option>
          {runs.map((q) => (
            <option key={q.id}>{q.id}</option>
          ))}
        </select>
      </label>
      {r && (
        <small>
          <svg
            width="100%"
            viewBox="0 0 300 24"
            role="img"
            aria-label={t('Strips and seams', 'Faixas e juntas')}
          >
            {r.strips.map(([start, end], i) => {
              const [a, b] = r.range!
              return (
                <rect
                  key={i}
                  x={(300 * (start - a)) / (b - a)}
                  width={(300 * (end - start)) / (b - a)}
                  y="8"
                  height="12"
                  rx="1"
                  fill="#126895"
                  opacity=".65"
                />
              )
            })}
            {r.joints
              .filter((j) => j.kind !== 'termination')
              .map((j, i) => {
                const [a, b] = r.range!
                const x = (300 * (j.at - a)) / (b - a)
                return (
                  <path
                    key={i}
                    transform={'translate(' + x + ' 0)'}
                    d="M-4 1H4L0 7Z M0 8V21"
                    stroke={j.kind === 'lap' || j.kind === 'butt' ? '#146855' : '#be4115'}
                    fill="none"
                  >
                    <title>
                      {j.at} mm · {j.kind} {j.mm} mm
                    </title>
                  </path>
                )
              })}
          </svg>
          {r.developedMm} mm · {r.folds} {t('folds', 'dobras')} · {r.grossM2} m²
        </small>
      )}
      {hosts.length && model.materials.length ? (
        <>
          <div className="study-grid">
            {field('id', 'ID')}
            {field('role', t('Role', 'Função'), [...roles])}
          </div>
          {field(
            'host',
            t('Exterior wall', 'Parede exterior') + ' · ' + length + ' mm',
            hosts.map((h) => h.id),
          )}
          <div className="study-grid">
            {field(
              'material',
              'Material',
              model.materials.map((m) => m.id),
            )}
            {field('mm', t('Thickness', 'Espessura') + ' · mm')}
          </div>
          {field('path', t('Profile [outward, height] · mm', 'Perfil [para fora, altura] · mm'))}
          {field('range', t('Extent [start, end] · mm', 'Extensão [início, fim] · mm'))}
          {field('strips', t('Strips [start, end] · mm', 'Faixas [início, fim] · mm'))}
          <div className="study-grid">
            {field('lap', t('Target lap', 'Sobreposição') + ' · mm')}
            {field('connect', t('Join to', 'Ligar a'), [
              '',
              ...runs.filter((q) => q.host === v.host && q.id !== r?.id).map((q) => q.id),
            ])}
          </div>
          <button
            id="mem-apply"
            disabled={disabled || !v.id.trim() || !v.mm}
            onClick={() => apply()}
          >
            {t('Apply path', 'Aplicar percurso')}
          </button>
          {r && (
            <button disabled={disabled} onClick={() => apply(true)}>
              {t('Remove path', 'Remover percurso')}
            </button>
          )}
          {note && <p role="status">{note}</p>}
        </>
      ) : (
        <small>
          {t(
            'Define a material and a cardinal exterior wall first.',
            'Defina um material e uma parede exterior ortogonal.',
          )}
        </small>
      )}
    </section>
  )
}
