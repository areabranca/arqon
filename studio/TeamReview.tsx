import { CoordinationReview } from './CoordinationReview'
import { coordinateTeam } from '../sdk/multidisciplinary.js'
import { useEffect, useState } from 'react'
import {
  appendInstance,
  assignOwner,
  compareTeam,
  inspectTeam,
  type TeamSnapshot,
} from '../sdk/ownership.js'
import { compileProject, type ProjectFiles } from '../sdk/modules.js'
import type { Result } from '../sdk/model.js'
import { t } from '../web/locale'
export function TeamReview({
  project,
  baseline,
  checkpoint,
  compile,
  change,
  edit,
}: {
  project: ProjectFiles
  baseline: ProjectFiles | null
  checkpoint: (p: ProjectFiles) => void
  compile: (s: string) => Result
  change: (p: ProjectFiles, file: string) => void
  edit: (file: string) => void
}) {
  const [report, setReport] = useState<{
    project: ProjectFiles
    baseline: ProjectFiles | null
    coordination: Awaited<ReturnType<typeof coordinateTeam>>
    snapshot: TeamSnapshot
    impact: ReturnType<typeof compareTeam> | null
  }>()
  const [error, warn] = useState(''),
    [note, notify] = useState('')
  const [scope, choose] = useState(''),
    [person, name] = useState('')
  useEffect(() => {
    let alive = true
    warn('')
    async function inspect() {
      const snapshot = await inspectTeam(project, compile)
      const coordination = await coordinateTeam(project, compile)
      let previous = null
      if (baseline && project.entry === baseline.entry) {
        try {
          previous = await inspectTeam(baseline, compile)
        } catch {
          /* incomplete set of files */
        }
      }
      if (alive)
        setReport({
          project,
          baseline,
          snapshot,
          coordination,
          impact: previous ? compareTeam(previous, snapshot) : null,
        })
    }
    inspect().catch((e) => {
      if (alive) warn(String(e))
    })
    return () => {
      alive = false
    }
  }, [project, baseline, compile])
  if (!report || report.project !== project || report.baseline !== baseline)
    return <p role="status">{error || t('Reading revisions…', 'A ler revisões…')}</p>
  const { snapshot, impact } = report
  const { records, files, imports } = snapshot
  const scopes = [
    ...new Set([
      ...files.map((f) => f.discipline),
      ...files.map((f) => f.file),
      ...records.map((r) => r.key),
    ]),
  ]
  const components = records.filter((r) => r.kind === 'component')
  const parts = [
    ...new Set(
      records.filter((r) => r.kind !== 'component' && r.file !== project.entry).map((r) => r.file),
    ),
  ]
  const labels: Record<string, string> = {
    source: t('source', 'fonte'),
    dependency: t('shared definition', 'definição partilhada'),
    model: t('model', 'modelo'),
    added: t('added', 'novo'),
    removed: t('removed', 'removido'),
    owner: t('owner', 'responsável'),
  }
  function save() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ snapshot, impact }, null, 2)], { type: 'application/json' }),
    )
    a.download = 'Arqon-team.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  function update(next: ProjectFiles, file: string) {
    const r = compileProject(next, compile)
    if (!r.result.success) throw Error(r.diagnostics[0]?.message)
    change(next, file)
    notify(
      t('Draft updated. Save ', 'Rascunho atualizado. Guarde ') +
        Object.keys(next.files)
          .filter((k) => project.files[k] !== next.files[k])
          .join(', '),
    )
  }
  return (
    <div className="team-review">
      <div className="tools">
        <strong>{t('Change impact', 'Impacto das alterações')}</strong>
        <button
          onClick={() => {
            checkpoint(project)
            notify(t('Baseline updated for this tab.', 'Referência atualizada neste separador.'))
          }}
        >
          {t('Set baseline', 'Definir referência')}
        </button>
        <button onClick={save}>{t('Export report', 'Exportar relatório')}</button>
      </div>
      <div className="impact-summary">
        {!impact ? (
          t(
            'No comparable baseline. Set one before editing.',
            'Sem referência comparável. Defina uma antes de editar.',
          )
        ) : !impact.changedFiles.length ? (
          t('No changes since baseline', 'Sem alterações desde a referência')
        ) : (
          <>
            <div>
              {t('Changed', 'Alterados')} · {impact.changedFiles.join(', ')}
            </div>
            <div>
              {t('Review', 'Rever')} · {impact.reviewFiles.join(', ')}
            </div>
            {impact.changes.map((c) => (
              <div key={c.key}>
                <b>{c.key}</b> · {c.reasons.map((r) => labels[r]).join(', ')} ·{' '}
                {(c.after ?? c.before)?.owner || '—'}
              </div>
            ))}
          </>
        )}
      </div>
      <CoordinationReview
        report={report.coordination}
        project={project}
        compile={compile}
        apply={update}
      />
      {error && <div role="alert">{error}</div>}
      {note && <div role="status">{note}</div>}
      <form
        className="tools"
        onSubmit={(e) => {
          e.preventDefault()
          try {
            update(assignOwner(project, scope, person), project.entry)
            name('')
          } catch (e) {
            warn(String(e))
          }
        }}
      >
        <label>
          {t('Responsibility', 'Responsabilidade')}
          <select value={scope} onChange={(e) => choose(e.target.value)}>
            <option value="">{t('Choose scope', 'Escolher âmbito')}</option>
            {scopes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          {t('Owner', 'Responsável')}
          <input maxLength={100} value={person} onChange={(e) => name(e.target.value)} />
        </label>
        <button disabled={!scope || !person.trim()}>{t('Assign', 'Atribuir')}</button>
        <button
          type="button"
          disabled={!scope}
          onClick={() => {
            try {
              update(assignOwner(project, scope, ''), project.entry)
            } catch (e) {
              warn(String(e))
            }
          }}
        >
          {t('Clear override', 'Remover atribuição')}
        </button>
      </form>
      <small>
        {t('Assignments are stored in ', 'Atribuições guardadas em ')}
        {project.entry} ·{' '}
        {t(
          'Element or component → file → discipline',
          'Elemento ou componente → ficheiro → disciplina',
        )}
      </small>
      <div className="team-scroll">
        <table>
          <thead>
            <tr>
              <th>{t('Definition / element', 'Definição / elemento')}</th>
              <th>{t('Source', 'Fonte')}</th>
              <th>{t('Owner', 'Responsável')}</th>
              <th>{t('Source revision', 'Revisão da fonte')}</th>
              <th>{t('Model revision', 'Revisão do modelo')}</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.key}>
                <td>
                  {r.key}
                  {r.template ? ' ← ' + r.template : ''}
                </td>
                <td>
                  <button onClick={() => edit(r.file)}>
                    {r.file} · {r.line}
                  </button>
                </td>
                <td>
                  {r.owner || '—'}
                  <small>{r.scope}</small>
                </td>
                <td>
                  <code title={r.revision}>{r.revision.slice(0, 10)}</code>
                </td>
                <td>
                  {r.resolved ? <code title={r.resolved}>{r.resolved.slice(0, 10)}</code> : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {components.length > 0 && parts.length > 0 && (
        <details>
          <summary>{t('Place a component', 'Inserir componente')}</summary>
          <form
            className="tools"
            onSubmit={(e) => {
              e.preventDefault()
              const form = new FormData(e.currentTarget)
              const get = (k: string) => String(form.get(k))
              try {
                const file = get('file')
                update(
                  appendInstance(
                    project,
                    {
                      file,
                      component: get('component'),
                      name: get('name'),
                      xMm: Number(get('x')),
                      yMm: Number(get('y')),
                      ...(get('width') ? { widthMm: Number(get('width')) } : {}),
                      ...(get('depth') ? { depthMm: Number(get('depth')) } : {}),
                    },
                    compile,
                  ),
                  file,
                )
              } catch (e) {
                warn(String(e))
                notify('')
              }
            }}
          >
            <label>
              {t('Component', 'Componente')}
              <select name="component">
                {components.map((c) => (
                  <option key={c.key}>{c.key.slice(10)}</option>
                ))}
              </select>
            </label>
            <label>
              {t('Floor fragment', 'Parte do piso')}
              <select name="file">
                {parts.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <label>
              {t('Instance', 'Instância')}
              <input name="name" required pattern="[A-Za-z][A-Za-z0-9_]*" />
            </label>
            {['x', 'y', 'width', 'depth'].map((k, i) => (
              <label key={k}>
                {['X', 'Y', t('Width', 'Largura'), t('Depth', 'Profundidade')][i]} (mm)
                <input
                  type="number"
                  step={1}
                  name={k}
                  required={i < 2}
                  min={i < 2 ? undefined : 1}
                  placeholder={i < 2 ? '0' : t('Inherit', 'Herdar')}
                />
              </label>
            ))}
            <button>{t('Add instance', 'Adicionar instância')}</button>
          </form>
        </details>
      )}
      <details>
        <summary>
          {t('Import graph', 'Grafo de importações')} · {imports.length}
        </summary>
        {imports.map((link, i) => (
          <p key={i}>
            {link.from}:{link.line} → <button onClick={() => edit(link.to)}>{link.to}</button>{' '}
            {Object.entries(link.args)
              .map(([k, v]) => k + '=' + v)
              .join(', ')}
          </p>
        ))}
        {files.map((f) => (
          <p key={f.file}>
            {f.file} · {f.discipline} · {f.owner || '—'} · <code>{f.revision.slice(0, 10)}</code>
          </p>
        ))}
      </details>
    </div>
  )
}
