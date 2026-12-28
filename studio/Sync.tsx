import { useRef, useState } from 'react'
import {
  syncPlan,
  toArq,
  type Element,
  type SyncRequest,
  type SyncChoices,
} from '../packages/bridge/index'
import demo from '../extensions/zwcad/request.json?raw'
import { ModelPreview } from './Conversion'
import { t } from '../web/locale'
import type { Result } from '../sdk/model'

type Report = Awaited<ReturnType<typeof syncPlan>>
function details(e: Element | null) {
  return e
    ? e.id + ' · ' + e.min.join(', ') + ' → ' + e.max.join(', ') + (e.host ? ' / ' + e.host : '')
    : '—'
}
function state(key: string) {
  const pt: Record<string, string> = {
    unchanged: 'inalterado',
    agreed: 'coincidente',
    incoming: 'externo',
    local: 'local',
    unobserved: 'não observado',
    conflict: 'conflito',
    create: 'criar',
    remove: 'remover',
    update: 'atualizar',
    blocked: 'bloqueado',
    defer: 'adiar',
    none: '—',
  }
  return t(key, pt[key] ?? key)
}
export function Sync({
  compile,
  open,
  back,
}: {
  compile: (s: string) => Result
  open: (s: string) => void
  back: () => void
}) {
  const [result, set] = useState<{
    request: SyncRequest
    report: Report
    choices: SyncChoices
    source: string
  } | null>(null)
  const [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  async function review(input: File | string | SyncRequest, choices?: SyncChoices) {
    wait(true)
    fail('')
    set(null)
    try {
      if (input instanceof File) {
        if (input.size > 4194304) throw Error('4 MiB')
        input = await input.text()
      }
      const request: SyncRequest = typeof input === 'string' ? JSON.parse(input) : input
      const report = await syncPlan(request, choices)
      let source = ''
      if (report.preview?.elements.length) {
        source = toArq(report.preview).source
        const compiled = compile(source)
        if (!compiled.success) {
          fail(compiled.diagnostics.map((d) => d.message).join(' · '))
          source = ''
        }
      }
      set({
        request,
        report,
        source,
        choices: choices ?? { revision: report.revision, decisions: [] },
      })
    } catch (e) {
      fail(String(e))
    } finally {
      wait(false)
    }
  }
  function save() {
    if (!result) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(result.choices, null, 2)], { type: 'application/json' }),
    )
    a.download = 'choices.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  return (
    <div className="conversion sync">
      <div className="cad-row">
        <strong>{t('Synchronize', 'Sincronizar')}</strong>
        <input
          hidden
          ref={file}
          type="file"
          accept=".json"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void review(f)
          }}
        />
        <button disabled={busy} onClick={() => file.current?.click()}>
          {t('Open', 'Abrir')} request.json
        </button>
        <button disabled={busy} onClick={() => review(demo)}>
          Demo
        </button>
        <button onClick={back}>← CAD 2D</button>
      </div>
      <p>
        {t(
          'Compare a shared baseline with two revisions. Only the imported request is reviewed. No writes to the original files.',
          'Compare duas revisões com a base comum. Só é analisado o pedido importado. Os ficheiros originais mantêm-se intactos.',
        )}
      </p>
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <p>
            {result.report.documentId} / {result.report.scopeId} ·{' '}
            {result.report.revision.slice(0, 12)} ·{' '}
            {result.report.partial
              ? t('Partial selection', 'Seleção parcial')
              : result.report.converged
                ? t('In sync', 'Sincronizado')
                : t('Review', 'Revisão')}{' '}
            · XYZ mm
          </p>
          <div className="cad-body">
            {result.source ? (
              <ModelPreview source={result.source} compile={compile} />
            ) : (
              <div className="instructions">
                <strong>{t('Review before preview', 'Rever antes da pré-visualização')}</strong>
                {result.report.issues.map((i) => (
                  <p key={i}>{i}</p>
                ))}
              </div>
            )}
            <div className="cad-layers">
              {[...result.report.rows]
                .sort((a, b) => Number(b.status === 'conflict') - Number(a.status === 'conflict'))
                .map((row) => (
                  <article key={row.externalId}>
                    <b>
                      {row.externalId} · {state(row.status)}
                    </b>
                    <div>Base · {details(row.base)}</div>
                    <div>
                      {result.request.local.snapshot.application} ·{' '}
                      {row.localState === 'unobserved' ? state('unobserved') : details(row.local)}
                    </div>
                    <div>
                      {result.request.incoming.snapshot.application} ·{' '}
                      {row.incomingState === 'unobserved'
                        ? state('unobserved')
                        : details(row.incoming)}
                    </div>
                    {row.status === 'conflict' && (
                      <select
                        aria-label={row.externalId}
                        value={row.resolution ?? ''}
                        onChange={(e) => {
                          const decisions = result.choices.decisions.filter(
                            (c) => c.externalId !== row.externalId,
                          )
                          const side = e.target.value
                          if (side === 'local' || side === 'incoming')
                            decisions.push({ externalId: row.externalId, side })
                          void review(result.request, {
                            revision: result.report.revision,
                            decisions,
                          })
                        }}
                      >
                        <option value="">{t('Choose version', 'Escolher versão')}</option>
                        <option value="local">
                          {t('Local', 'Local')} · {result.request.local.snapshot.application}
                        </option>
                        <option value="incoming">
                          {t('Incoming', 'Externa')} ·{' '}
                          {result.request.incoming.snapshot.application}
                        </option>
                      </select>
                    )}
                    <small>
                      Local · {state(row.localAction)} / {t('Incoming', 'Externa')} ·{' '}
                      {state(row.incomingAction)}
                    </small>
                  </article>
                ))}
            </div>
          </div>
          <div className="cad-row">
            <span>
              {result.report.rows.length} {t('elements', 'elementos')}
            </span>
            <button disabled={!result.source} onClick={save}>
              {t('Save', 'Guardar')} choices.json
            </button>
            <button
              className="primary"
              disabled={!result.source}
              onClick={() => open(result.source)}
            >
              {t('Open new draft', 'Abrir novo rascunho')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
