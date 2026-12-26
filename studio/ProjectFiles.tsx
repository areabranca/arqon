import { TeamReview } from './TeamReview'
import { useEffect, useMemo, useRef, useState } from 'react'
import { compileProject, type ProjectFiles } from '../sdk/modules.js'
import { readStudy } from '../sdk/studies.js'
import type { Result } from '../sdk/model.js'
import { t } from '../web/locale'

const sources = import.meta.glob('../examples/team/*.arq', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>
export const team: ProjectFiles = {
  entry: 'Main.arq',
  files: Object.fromEntries(Object.entries(sources).map(([k, v]) => [k.split('/').pop()!, v])),
}

const pairSources = import.meta.glob('../examples/adjacent/*.arq', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>
const adjacent = {
  entry: 'Main.arq',
  files: Object.fromEntries(Object.entries(pairSources).map(([k, v]) => [k.split('/').pop()!, v])),
}
export async function readParts(input: File[]) {
  const files: Record<string, string> = {}
  if (input.length > 100 || input.reduce((n, f) => n + f.size, 0) > 262144)
    throw Error('Choose up to 100 .arq files totalling 256 KiB')
  for (const f of input) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9_. -]*\.arq$/i.test(f.name) || Object.hasOwn(files, f.name))
      throw Error('Expected distinct .arq filenames')
    files[f.name] = await f.text()
  }
  return files
}
export function FilePanel({
  current,
  baseline,
  checkpoint,
  project,
  change,
  open,
  close,
  compile,
}: {
  baseline: ProjectFiles | null
  checkpoint: (p: ProjectFiles) => void
  current: string
  project: ProjectFiles
  change: (p: ProjectFiles) => void
  open: (name: string, source: string) => void
  close: () => void
  compile: (s: string) => Result
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const { entry, files } = project
  const [teamView, showTeam] = useState(false)
  const [file, select] = useState(entry)
  const [error, setError] = useState('')
  const [newName, rename] = useState('')
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  const review = useMemo(() => {
    try {
      const r = compileProject(project, compile)
      if (!r.result.success) {
        const d = r.diagnostics[0]!
        throw Error(d.location.file + ' · ' + d.location.line + ' · ' + d.message)
      }
      readStudy(r.source)
      return { data: r, error: '' }
    } catch (e) {
      return { data: null, error: String(e) }
    }
  }, [project, compile])
  useEffect(() => {
    if (!baseline && review.data) checkpoint(project)
  }, [baseline, review, project, checkpoint])
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([files[file]!], { type: 'text/plain' }))
    a.download = file
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <dialog
      ref={ref}
      onCancel={close}
      className="space-study project-files"
      aria-label={t('Project files', 'Ficheiros do projeto')}
    >
      <div className="tools">
        <h2>{t('Project files', 'Ficheiros do projeto')}</h2>
        {project === team && (
          <button
            onClick={() => {
              checkpoint(adjacent)
              change(adjacent)
              select(adjacent.entry)
              showTeam(true)
            }}
          >
            {t('Adjacent example', 'Exemplo de dois pisos')}
          </button>
        )}
        <button aria-pressed={!teamView} onClick={() => showTeam(false)}>
          {t('Sources', 'Fontes')}
        </button>
        <button aria-pressed={teamView} disabled={!review.data} onClick={() => showTeam(true)}>
          {t('Team & impact', 'Equipa e impacto')}
        </button>
        <button onClick={close}>{t('Close', 'Fechar')}</button>
      </div>
      {teamView && review.data ? (
        <TeamReview
          project={project}
          baseline={baseline}
          checkpoint={checkpoint}
          compile={compile}
          change={(next, part) => {
            select(part)
            change(next)
          }}
          edit={(k) => {
            select(k)
            showTeam(false)
          }}
        />
      ) : (
        <>
          <p>
            {t(
              'Use import "Structure.arq" on its own line. Keep all parts in one folder. Open a combined copy for 3D and export. Edits to that copy do not update the parts.',
              'Use import "Structure.arq" numa linha própria. Guarde os ficheiros na mesma pasta. Abra uma cópia combinada para 3D e exportação. Editar essa cópia não altera as partes.',
            )}
          </p>
          <div className="tools">
            <label>
              {t('Entry file', 'Ficheiro principal')}{' '}
              <select
                value={entry}
                onChange={(e) => {
                  change({ ...project, entry: e.target.value })
                  select(e.target.value)
                }}
              >
                {Object.keys(files).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              {t('Add or replace parts', 'Adicionar ou substituir partes')}{' '}
              <input
                type="file"
                multiple
                accept=".arq"
                onChange={async (e) => {
                  const input = Array.from(e.target.files ?? [])
                  e.target.value = ''
                  if (!input.length) return
                  try {
                    const more = await readParts(input)
                    change({ entry, files: { ...files, ...more } })
                    select(input[0]!.name)
                    setError('')
                  } catch (e) {
                    setError(String(e))
                  }
                }}
              />
            </label>
          </div>
          <div className="part-editor">
            <div>
              {Object.keys(files).map((k) => (
                <button key={k} aria-pressed={file === k} onClick={() => select(k)}>
                  {k}
                </button>
              ))}
              <input
                aria-label={t('New file', 'Novo ficheiro')}
                placeholder="Lighting.arq"
                value={newName}
                onChange={(e) => rename(e.target.value)}
              />
              <button
                disabled={
                  !/^[A-Za-z0-9_][A-Za-z0-9_. -]*\.arq$/i.test(newName) ||
                  Object.hasOwn(files, newName)
                }
                onClick={() => {
                  change({ entry, files: { ...files, [newName]: '' } })
                  select(newName)
                  rename('')
                }}
              >
                + {t('New part', 'Nova parte')}
              </button>
            </div>
            <textarea
              key={file}
              spellCheck={false}
              aria-label={file}
              value={files[file]}
              onChange={(e) => change({ entry, files: { ...files, [file]: e.target.value } })}
            />
          </div>
          {error && <p role="alert">{error}</p>}
          {review.error ? (
            <p role="alert">{review.error}</p>
          ) : (
            <p>
              {review.data?.dependencies.length} {t('imports validated', 'importações validadas')}
            </p>
          )}
        </>
      )}
      <div className="tools">
        <button
          onClick={() => {
            const filename = 'Current.arq'
            if (Object.hasOwn(files, filename)) return
            change({ entry: filename, files: { ...files, [filename]: current } })
            select(filename)
            showTeam(false)
          }}
          disabled={Object.hasOwn(files, 'Current.arq')}
        >
          {t('Add current draft', 'Adicionar rascunho atual')}
        </button>
        <button onClick={download}>
          {t('Save part', 'Guardar parte')} · {file}
        </button>
        <button
          className="primary"
          disabled={!review.data}
          onClick={() =>
            review.data && open(entry.replace(/\.arq$/i, '-combined.arq'), review.data.source)
          }
        >
          {t('Open combined copy', 'Abrir cópia combinada')}
        </button>
      </div>
      <p>
        {t(
          'Parts stay in this tab. Save each changed file before reloading.',
          'As partes ficam neste separador. Guarde cada ficheiro alterado antes de recarregar.',
        )}
      </p>
    </dialog>
  )
}
