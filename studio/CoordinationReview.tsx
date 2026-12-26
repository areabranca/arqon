import { useState } from 'react'
import { coordinateTeam, previewParts } from '../sdk/multidisciplinary.js'
import type { ProjectFiles } from '../sdk/modules.js'
import type { Result } from '../sdk/model.js'
import { t } from '../web/locale'
export function CoordinationReview({
  report,
  project,
  compile,
  apply,
}: {
  report: Awaited<ReturnType<typeof coordinateTeam>>
  project: ProjectFiles
  compile: (s: string) => Result
  apply: (next: ProjectFiles, file: string) => void
}) {
  const [discipline, select] = useState('')
  const [proposal, set] = useState<Awaited<ReturnType<typeof previewParts>>>()
  const [error, warn] = useState(''),
    [input, edit] = useState('')
  const current = report.disciplines.find((d) => d.discipline === discipline) ?? report
  function save() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ revision: report.revision, ...current }, null, 2)], {
        type: 'application/json',
      }),
    )
    a.download = 'Arqon-' + (discipline || 'coordination') + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  async function preview(raw: string) {
    warn('')
    set(undefined)
    try {
      set(await previewParts(project, JSON.parse(raw), compile))
    } catch (e) {
      warn(String(e))
    }
  }
  function owners(rows: { file: string; owner: string }[]) {
    return <small>{rows.map((r) => r.file + ' · ' + (r.owner || '—')).join(' / ')}</small>
  }
  return (
    <details
      className="coord-review"
      open={!!(report.pairs.length || report.clashes.length || report.checks.length)}
    >
      <summary>
        {t('Coordination', 'Coordenação')} · {t('Floor pairs', 'Pares de pisos')}{' '}
        {report.pairs.length} · {t('Clashes', 'Conflitos')} {report.clashes.length} ·{' '}
        {t('Other checks', 'Outras verificações')} {report.checks.length}
      </summary>
      <div className="tools">
        <select
          aria-label={t('Discipline', 'Especialidade')}
          value={discipline}
          onChange={(e) => {
            select(e.target.value)
            set(undefined)
          }}
        >
          <option value="">{t('All disciplines', 'Todas as especialidades')}</option>
          {report.disciplines.map((d) => (
            <option key={d.discipline}>{d.discipline}</option>
          ))}
        </select>
        <button onClick={save}>{t('Download coordination', 'Descarregar coordenação')}</button>
      </div>
      <div className="coord-items">
        {current.alignment.map((w) => (
          <div key={w.target}>
            <b>{w.target}</b> · {w.unmatchedMm} mm {t('unaligned above', 'sem alinhamento sobre')}{' '}
            {w.lower} · {w.gaps.length} {t('height differences', 'diferenças de altura')}
            {owners(w.contacts)}
          </div>
        ))}
        {current.clashes.map((c) => (
          <div key={c.id}>
            <b>
              {c.structure} × {c.service}
            </b>
            {owners(c.contacts)}
            {c.suggestedElevation !== null && (
              <button
                onClick={() =>
                  preview(
                    JSON.stringify({
                      revision: report.revision,
                      operations: [
                        {
                          kind: 'service',
                          target: c.service,
                          changes: { elevation: c.suggestedElevation },
                        },
                      ],
                    }),
                  )
                }
              >
                {t('Preview elevation', 'Pré-visualizar cota')} · {c.suggestedElevation} m
              </button>
            )}
          </div>
        ))}
        {current.checks.map((c, i) => (
          <div key={i}>
            <b>{c.target}</b> · {c.kind} · {c.related.join(', ')}
            {owners(c.contacts)}
          </div>
        ))}
      </div>
      <details>
        <summary>{t('AI change request', 'Pedido de alteração por IA')}</summary>
        <small>{report.revision}</small>
        <textarea
          aria-label="JSON"
          placeholder="JSON"
          value={input}
          onChange={(e) => {
            set(undefined)
            edit(e.target.value)
          }}
        />
        <button disabled={!input.trim()} onClick={() => preview(input)}>
          {t('Preview JSON', 'Pré-visualizar JSON')}
        </button>
      </details>
      {error && <div role="alert">{error}</div>}
      {proposal && (
        <div className="coord-preview">
          {proposal.edits.map((e) => (
            <div key={e.file + e.start}>
              <b>
                {e.file}:{e.line}
              </b>{' '}
              · {e.before} → {e.text}
            </div>
          ))}
          <div>
            {t('Review', 'Rever')} · {proposal.impact.reviewFiles.join(', ')}
          </div>
          {proposal.impact.changes.map((c) => (
            <small key={c.key}>
              {c.key} · {c.after?.owner || '—'}
            </small>
          ))}
          <div>
            {t('Clashes', 'Conflitos')} · {report.clashes.length} →{' '}
            {proposal.coordination.clashes.length} · {t('Alignment checks', 'Eixos a rever')} ·{' '}
            {report.alignment.length} → {proposal.coordination.alignment.length} ·{' '}
            {t('Other checks', 'Outras verificações')} · {report.checks.length} →{' '}
            {proposal.coordination.checks.length}
          </div>
          <button onClick={() => apply(proposal.next, proposal.edits[0]!.file)}>
            {t('Apply to draft parts', 'Aplicar aos rascunhos')}
          </button>
          <button onClick={() => set(undefined)}>{t('Cancel', 'Cancelar')}</button>
        </div>
      )}
    </details>
  )
}
