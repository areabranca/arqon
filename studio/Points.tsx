import { useRef, useState } from 'react'
import type { Model } from '../sdk/model.js'
import {
  pointSchedule,
  systemDiscipline,
  type Discipline,
  type PointIssue,
  type PointRow,
  type PointSchedule,
} from '../sdk/services.js'
import { locale, t } from '../web/locale'
import { pointMark, systemColors } from '../web/view'
import { disciplineLabel, pointLabel, systemLabel } from './services'

const left = { textAlign: 'left' } as const

export function Points({ model, disabled }: { model: Model; disabled: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [all, setAll] = useState<PointSchedule>()
  const [filter, setFilter] = useState<Discipline | ''>('')
  const disciplines = (p: PointRow) => p.systems.map(systemDiscipline)
  const available = [...new Set(all?.points.flatMap(disciplines))]
  const points = all?.points.filter((p) => !filter || disciplines(p).includes(filter)) ?? []
  const shown = new Set(points.map((p) => p.element))
  const data = all && {
    points,
    circuits: all.circuits.filter((c) => c.points.some((p) => shown.has(p))),
  }
  const metres = (n: number) =>
    n.toLocaleString(locale() === 'pt' ? 'pt-PT' : 'en-GB', { maximumFractionDigits: 3 })
  const issue = (i: PointIssue) =>
    i.kind === 'connection'
      ? systemLabel(i.system)
      : i.kind === 'circuit'
        ? t('Circuit', 'Circuito')
        : i.kind === 'controller'
          ? t('Switch or actuator', 'Interruptor ou atuador')
          : t('Controlled point', 'Ponto comandado')
  const links = (p: PointRow) =>
    [
      ...p.connections.map((c) => c.element),
      ...p.controls.map((c) => '→ ' + c),
      ...p.controlledBy.map((c) => '← ' + c),
    ].join(', ')
  function save() {
    if (!data) return
    const lines = [
      'Element,Floor,Room,Type,Systems,Elevation_m,Panel,Circuit,Controls,Controlled_by,Pipes,Missing',
      ...data.points.map((p) =>
        [
          p.element,
          p.floor,
          p.room ?? '',
          p.type,
          p.systems.join(' '),
          p.elevationM,
          p.panel ?? '',
          p.circuit ?? '',
          p.controls.join(' '),
          p.controlledBy.join(' '),
          p.connections.map((c) => c.element).join(' '),
          p.missing.map((i) => (i.kind === 'connection' ? i.system : i.kind)).join(' '),
        ].join(','),
      ),
    ]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv' }))
    a.download = model.building + '-points.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const title = t('Points and equipment', 'Pontos e equipamentos')
  const open = data?.points.filter((p) => p.missing.length).length ?? 0
  return (
    <>
      <button
        className="space-check"
        disabled={disabled}
        onClick={() => {
          setFilter('')
          setAll(pointSchedule(model))
          dialog.current?.showModal()
        }}
      >
        {t('Points', 'Pontos')}
      </button>
      <dialog
        className="space-study"
        aria-label={title}
        ref={dialog}
        onClose={() => setAll(undefined)}
      >
        {data && (
          <>
            <div className="tools">
              <h2>{title}</h2>
              {available.length > 1 && (
                <select
                  aria-label={t('Discipline', 'Especialidade')}
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as Discipline | '')}
                >
                  <option value="">{t('All disciplines', 'Todas as especialidades')}</option>
                  {available.map((d) => (
                    <option key={d} value={d}>
                      {disciplineLabel(d)}
                    </option>
                  ))}
                </select>
              )}
              <button onClick={save}>{t('Save CSV', 'Guardar CSV')}</button>
              <button onClick={() => dialog.current?.close()}>{t('Close', 'Fechar')}</button>
            </div>
            <p>
              {data.points.length
                ? t(
                    `Points: ${data.points.length} · Circuits: ${data.circuits.length} · With missing connections: ${open}`,
                    `Pontos: ${data.points.length} · Circuitos: ${data.circuits.length} · Com ligações em falta: ${open}`,
                  )
                : t('This project has no points.', 'Este projeto não tem pontos.')}
            </p>
            <div style={{ overflow: 'auto' }}>
              {data.circuits.length > 0 && (
                <table>
                  <thead>
                    <tr>
                      <th style={left}>{t('Circuit', 'Circuito')}</th>
                      <th style={left}>{t('Panel', 'Quadro')}</th>
                      <th>{t('Points', 'Pontos')}</th>
                      <th style={left}>{t('Types', 'Tipos')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.circuits.map((c) => (
                      <tr key={c.panel + '/' + c.circuit}>
                        <td style={left}>{c.circuit}</td>
                        <td style={left}>{c.panel}</td>
                        <td>{c.count}</td>
                        <td style={left}>
                          {Object.entries(c.types)
                            .map(([k, n]) => n + ' × ' + pointLabel(k as PointRow['type']))
                            .join(', ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {data.points.length > 0 && (
                <table style={{ marginTop: 24 }}>
                  <thead>
                    <tr>
                      <th style={left}>{t('Point', 'Ponto')}</th>
                      <th style={left}>{t('Type', 'Tipo')}</th>
                      <th style={left}>{t('Space', 'Espaço')}</th>
                      <th>{t('Height', 'Altura')} m</th>
                      <th style={left}>{t('Circuit', 'Circuito')}</th>
                      <th style={left}>{t('Missing', 'Em falta')}</th>
                      <th style={left}>{t('Connections', 'Ligações')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.points.map((p) => (
                      <tr key={p.element}>
                        <td
                          style={{
                            ...left,
                            borderLeft:
                              '6px solid #' +
                              systemColors[p.systems[0]!].toString(16).padStart(6, '0'),
                          }}
                        >
                          {p.element}
                        </td>
                        <td style={left}>
                          <b>{pointMark(p.type)}</b> {pointLabel(p.type)}
                        </td>
                        <td style={left}>{p.room ?? '—'}</td>
                        <td>{metres(p.elevationM)}</td>
                        <td style={left}>{p.circuit ?? '—'}</td>
                        <td style={left}>{p.missing.map(issue).join(', ') || '—'}</td>
                        <td style={{ ...left, whiteSpace: 'normal' }}>{links(p) || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <p>
              {t(
                'In plan, solid lines join each point to its panel and dashed lines show what each device controls. They are not cable routes. Loads, protection and sizes need a professional design.',
                'Na planta, as linhas contínuas ligam cada ponto ao quadro e as tracejadas mostram o que cada dispositivo comanda. Não são percursos de cabos. Cargas, proteções e dimensões exigem projeto de um técnico.',
              )}
            </p>
          </>
        )}
      </dialog>
    </>
  )
}
