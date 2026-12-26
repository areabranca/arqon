import type { Snapshot, ViewerHandle } from '../web/view'
import { useRef, useState } from 'react'
import { zipSync, strToU8 } from 'fflate'
import { buildingIssues, verticalContinuity } from '../sdk/building'
import { revision } from '../sdk/review'
import type { Result } from '../sdk/model'
import type { BuildingProposal } from '../sdk/storey'
import { t } from '../web/locale'

type Task = ReturnType<typeof buildingIssues>[number] & {
  guid: string
  owner: string
  status: string
  note: string
  created: string
  view?: (Snapshot & { guid: string }) | undefined
}
const escape = (s: string) =>
  s
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
function bcf(items: Task[]) {
  const files: Record<string, Uint8Array> = {
    'bcf.version': strToU8(
      '<Version VersionId="2.1"><DetailedVersion>2.1</DetailedVersion></Version>',
    ),
  }
  for (const r of items) {
    const v = r.view
    const xyz = (a: number[]) =>
      '<X>' + Number(a[0]) + '</X><Y>' + Number(a[1]) + '</Y><Z>' + Number(a[2]) + '</Z>'
    if (v && /^[a-f0-9-]{36}$/.test(v.guid)) {
      const selected = r.guids.filter((g) => /^[0-3][a-zA-Z0-9_$]{21}$/.test(g))
      const selection = selected.length
        ? '<Components><Selection>' +
          selected.map((g) => '<Component IfcGuid="' + g + '"/>').join('') +
          '</Selection><Visibility DefaultVisibility="true"/></Components>'
        : ''
      files[r.guid + '/viewpoint.bcfv'] = strToU8(
        `<?xml version="1.0" encoding="UTF-8"?><VisualizationInfo Guid="${v.guid}">${selection}<OrthogonalCamera><CameraViewPoint>${xyz(v.eye)}</CameraViewPoint><CameraDirection>${xyz(v.direction)}</CameraDirection><CameraUpVector>${xyz(v.up)}</CameraUpVector><ViewToWorldScale>${Number(v.height)}</ViewToWorldScale></OrthogonalCamera></VisualizationInfo>`,
      )
      files[r.guid + '/snapshot.png'] = Uint8Array.from(atob(v.png.split(',')[1]!), (c) =>
        c.charCodeAt(0),
      )
    }
    files[r.guid + '/markup.bcfm'] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<Markup><Topic Guid="${r.guid}" TopicType="Issue" TopicStatus="${r.status}"><Title>${escape(r.title)}</Title><CreationDate>${r.created}</CreationDate><CreationAuthor>Arqon Studio</CreationAuthor>${r.owner ? '<AssignedTo>' + escape(r.owner) + '</AssignedTo>' : ''}<Description>${escape(r.description + ' ' + r.note)}</Description></Topic>${v ? '<Viewpoints Guid="' + escape(v.guid) + '"><Viewpoint>viewpoint.bcfv</Viewpoint><Snapshot>snapshot.png</Snapshot></Viewpoints>' : ''}</Markup>`)
  }
  return new Uint8Array(zipSync(files))
}
export function Issues({
  focus,
  source,
  compile,
  rows = [],
}: {
  focus: ViewerHandle['focusIssue']
  source: string
  compile: (s: string) => Result
  rows?: BuildingProposal['report']['rows']
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [items, set] = useState<Task[]>([]),
    [key, identify] = useState(''),
    [error, warn] = useState('')
  const [query, filter] = useState(''),
    [openOnly, limit] = useState(false)
  const [vertical, show] = useState<ReturnType<typeof verticalContinuity>>([])
  async function start() {
    warn('')
    set([])
    show([])
    identify('')
    dialog.current!.showModal()
    try {
      const r = compile(source)
      if (!r.success) throw Error('Invalid source')
      const id = await revision(source + JSON.stringify(rows.map((r) => [r.guid, r.status])))
      identify(id)
      const links = verticalContinuity(r.model)
      show(links)
      let previous: Task[] = []
      try {
        previous = JSON.parse(localStorage.getItem('issues:' + id) ?? '[]')
      } catch {
        warn(t('Session only', 'Apenas nesta sessão'))
      }
      const saved = new Map(Array.isArray(previous) ? previous.map((x) => [x.id, x]) : [])
      const next = buildingIssues(r.model, rows).map((x) => {
        const v = saved.get(x.id)
        if (
          v &&
          typeof v.owner === 'string' &&
          typeof v.note === 'string' &&
          ['Open', 'Resolved'].includes(v.status) &&
          /^[a-f0-9-]{36}$/.test(v.guid) &&
          typeof v.created === 'string' &&
          new Date(v.created).toISOString() === v.created
        )
          return { ...v, ...x }
        return {
          ...x,
          guid: crypto.randomUUID(),
          status: 'Open',
          owner: '',
          note: '',
          created: new Date().toISOString(),
        }
      })
      set(next)
      try {
        localStorage.setItem('issues:' + id, JSON.stringify(next))
      } catch {
        warn(t('Session only', 'Apenas nesta sessão'))
      }
    } catch (e) {
      warn(String(e))
    }
  }
  function change(item: Task, patch: Partial<Task>) {
    const next = items.map((x) => (x === item ? { ...x, ...patch } : x))
    set(next)
    try {
      localStorage.setItem('issues:' + key, JSON.stringify(next))
    } catch {
      warn(t('Session only', 'Apenas nesta sessão'))
    }
  }
  function locate(x: Task) {
    warn('')
    const shot = focus(x.targets, x.guids)
    if (!shot) {
      warn(
        t(
          'No visible geometry. Check IFC context and layers.',
          'Sem geometria visível. Verifique a referência IFC e as camadas.',
        ),
      )
      return
    }
    change(x, { view: { ...shot, guid: crypto.randomUUID() } })
    if (!rows.length) dialog.current?.close()
  }
  function save(zip: boolean) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([zip ? bcf(items) : JSON.stringify({ revision: key, vertical, items }, null, 2)], {
        type: zip ? 'application/zip' : 'application/json',
      }),
    )
    a.download = 'Arqon-Issues.' + (zip ? 'bcfzip' : 'json')
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const title = t('Issue register', 'Registo de ocorrências')
  return (
    <>
      <button className="space-check" onClick={start}>
        {title}
      </button>
      <dialog aria-label={title} ref={dialog} className="issue-panel">
        <header>
          <strong>
            {title} · {items.filter((x) => x.status === 'Open').length} / {items.length}
          </strong>
          <button onClick={() => save(false)}>JSON</button>
          <button disabled={!items.length} onClick={() => save(true)}>
            BCF 2.1
          </button>
          <button onClick={() => dialog.current?.close()}>{t('Done', 'Concluir')}</button>
        </header>
        <p>
          {t(
            'Local to this revision. Resolution records a review decision. Exports include all issues.',
            'Local a esta revisão. A resolução regista uma decisão. A exportação inclui todas as ocorrências.',
          )}
        </p>
        {error && <p role="alert">{error}</p>}
        <details>
          <summary>
            {t('Vertical comparisons', 'Comparações verticais')} · {vertical.length}
          </summary>
          {vertical.map((v, i) => (
            <div key={i}>
              {v.kind} · {v.from ?? '—'} → {v.to ?? '—'} · {v.status}{' '}
              {v.gapMm !== null && v.gapMm + ' mm'}
            </div>
          ))}
        </details>
        <input
          placeholder={t('Find issue', 'Pesquisar ocorrência')}
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
        <label>
          <input type="checkbox" checked={openOnly} onChange={(e) => limit(e.target.checked)} />
          {t('Open only', 'Só em aberto')}
        </label>
        <section>
          {items
            .filter(
              (x) =>
                (!openOnly || x.status === 'Open') &&
                [x.title, x.description, x.owner, x.note]
                  .join(' ')
                  .toLowerCase()
                  .includes(query.toLowerCase()),
            )
            .map((x) => (
              <article key={x.id}>
                <div>
                  <b>{x.title}</b>
                  <br />
                  {x.description}
                  <div>
                    <button onClick={() => locate(x)}>
                      {t('Focus & capture', 'Focar e capturar')}
                    </button>
                    {x.view && (
                      <>
                        <button
                          onClick={() => {
                            change(x, { view: undefined })
                          }}
                        >
                          {t('Remove view', 'Remover vista')}
                        </button>
                        <img
                          alt={t('Captured view', 'Vista capturada')}
                          width="155"
                          src={x.view.png}
                        />
                      </>
                    )}
                  </div>
                </div>
                <input
                  aria-label={t('Assignee', 'Responsável')}
                  placeholder={t('Assignee', 'Responsável')}
                  value={x.owner}
                  onChange={(e) => change(x, { owner: e.target.value })}
                />
                <input
                  aria-label={t('Note', 'Nota')}
                  placeholder={t('Note', 'Nota')}
                  value={x.note}
                  onChange={(e) => change(x, { note: e.target.value })}
                />
                <select
                  aria-label={t('Resolution', 'Resolução')}
                  value={x.status}
                  onChange={(e) => change(x, { status: e.target.value })}
                >
                  <option value="Open">{t('Open', 'Em aberto')}</option>
                  <option value="Resolved">{t('Resolved', 'Resolvida')}</option>
                </select>
              </article>
            ))}
        </section>
      </dialog>
    </>
  )
}
