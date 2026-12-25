import { useEffect, useRef, useState } from 'react'
import Worker from './ifc-worker?worker&inline'
import wasm from 'web-ifc/web-ifc.wasm?url'
import type { Imported } from './ifc-reader'
import type { Model } from '../sdk/model.js'
import { compareReferences, mapReference, type ReferenceLink } from '../sdk/reference.js'
import { authoredIds } from '../sdk/selective.js'
import { t } from '../web/locale'

export function ImportIFC({
  file,
  model,
  link,
  baseline,
  apply,
  close,
}: {
  file: File
  model: Model
  link: ReferenceLink | null
  baseline: Imported | undefined
  apply: (ref: Imported, mapping: string[], fresh: boolean) => void
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const [ref, setRef] = useState<Imported>()
  const [mapping, setMapping] = useState<string[]>([])
  const [ack, setAck] = useState(false)
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    if (!file.size || file.size > 64 * 1024 * 1024) {
      setError(t('Choose an IFC file up to 64 MiB.', 'Escolha um IFC até 64 MiB.'))
      return
    }
    const worker = new Worker()
    const timer = setTimeout(() => {
      worker.terminate()
      setError(
        t(
          'Import timed out. Try a smaller export.',
          'Tempo esgotado. Tente uma exportação mais pequena.',
        ),
      )
    }, 120000)
    function stop() {
      clearTimeout(timer)
      worker.terminate()
    }
    worker.onerror = () => {
      stop()
      setError(t('IFC reader failed. Check this file.', 'Falha de leitura. Verifique o ficheiro.'))
    }
    worker.onmessage = ({ data }: { data: { result?: Imported; error?: string } }) => {
      stop()
      const loaded = data.result
      if (!loaded) {
        setError(data.error ?? 'IFC error')
        return
      }
      setMapping(
        loaded.levels.map((l, i) =>
          link?.digest === loaded.digest
            ? (link.mapping[i] ?? '')
            : (model.floors.find(
                (f) => f.construction && Math.round(f.elevation * 1000) === l.elevationMm,
              )?.name ?? ''),
        ),
      )
      setRef(loaded)
    }
    worker.postMessage({ file, wasm })
    return stop
  }, [file])
  const same = ref?.digest === link?.digest
  const delta =
    ref && baseline && !same ? compareReferences(baseline, ref, authoredIds(model)) : undefined
  const detached = !!link && !baseline && !same
  let valid = false
  if (ref)
    try {
      mapReference(model, ref.levels, mapping)
      valid = true
    } catch {}
  function submit(fresh: boolean) {
    if (!ref) return
    try {
      apply(ref, mapping, fresh)
      close()
    } catch (e) {
      setError(String(e))
    }
  }
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(delta, null, 2)], { type: 'application/json' }),
    )
    a.download = 'IFC-revision.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      className="space-study ifc-import"
      aria-label={t('Import IFC', 'Importar IFC')}
    >
      <div className="tools">
        <h2>{t('Import IFC', 'Importar IFC')}</h2>
        <button onClick={close}>{t('Close', 'Fechar')}</button>
      </div>
      <p>
        <strong>{file.name}</strong> · {(file.size / 1048576).toFixed(2)} MiB
      </p>
      {!error && !ref && (
        <>
          <progress />
          <p>{t('Reading geometry locally…', 'A ler geometria localmente…')}</p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {ref && (
        <>
          <div className="ifc-counts">
            {[
              [ref.schema, t('Schema', 'Esquema')],
              [ref.levels.length, t('Storeys', 'Pisos')],
              [ref.products.length, t('Products', 'Elementos')],
              [ref.catalog.length, t('Wall candidates', 'Paredes candidatas')],
            ].map(([n, k]) => (
              <div key={k}>
                <strong>{n}</strong>
                {k}
              </div>
            ))}
          </div>
          <p>
            {t(
              'Storeys are mapped by elevation. A new draft creates empty explicit floors. Reference products stay outside quantities and IFC exports until converted.',
              'Pisos associados por cota. Um novo rascunho cria pisos explícitos vazios. Os elementos de referência ficam fora das quantidades e exportações até à conversão.',
            )}
          </p>
          <div className="study-scroll">
            <table>
              <thead>
                <tr>
                  <th>IFC</th>
                  <th>{t('Elevation', 'Cota')}</th>
                  <th>{t('New draft', 'Novo rascunho')}</th>
                  <th>{t('Current project', 'Projeto atual')}</th>
                </tr>
              </thead>
              <tbody>
                {ref.levels.map((l, i) => (
                  <tr key={l.id}>
                    <td>{l.name}</td>
                    <td>{l.elevationMm / 1000} m</td>
                    <td>L{i}</td>
                    <td>
                      <select
                        aria-label={l.name}
                        value={mapping[i]}
                        onChange={(e) =>
                          setMapping(mapping.map((v, j) => (i === j ? e.target.value : v)))
                        }
                      >
                        <option value="">—</option>
                        {model.floors
                          .filter(
                            (f) =>
                              f.construction && Math.round(f.elevation * 1000) === l.elevationMm,
                          )
                          .map((f) => (
                            <option key={f.name}>{f.name}</option>
                          ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            {ref.fallback} {t('assigned by height', 'atribuídos por altura')} · {ref.skipped}{' '}
            {t('without usable geometry', 'sem geometria utilizável')} · SHA-256{' '}
            {ref.digest.slice(0, 12)}
          </p>
          {detached && (
            <p role="alert">
              {t(
                'Reopen the original IFC first to compare revisions.',
                'Reabra primeiro o IFC original para comparar revisões.',
              )}
            </p>
          )}
          {delta && (
            <section>
              <b>{t('Revision comparison', 'Comparação de revisões')}</b>
              <p>
                +{delta.added.length} {t('added', 'adicionados')} · −{delta.removed.length}{' '}
                {t('removed', 'removidos')} · {delta.changed.length} {t('changed', 'alterados')} ·{' '}
                {delta.unchanged} {t('unchanged', 'inalterados')}
              </p>
              <button onClick={download}>{t('Save revision report', 'Guardar revisão')}</button>
              {delta.conflicts.length > 0 && (
                <>
                  <p role="alert">
                    {delta.conflicts.length}{' '}
                    {t('authored products affected', 'elementos editáveis afetados')} ·{' '}
                    {delta.conflicts.slice(0, 5).join(', ')}
                  </p>
                  <label>
                    <input
                      type="checkbox"
                      checked={ack}
                      onChange={(e) => setAck(e.target.checked)}
                    />
                    {t(
                      'Keep my .arq geometry and update only the reference',
                      'Manter a minha geometria .arq e atualizar apenas a referência',
                    )}
                  </label>
                </>
              )}
            </section>
          )}
          <p>
            {t(
              'IFC geometry stays in browser memory. Reopen this file after reloading the page.',
              'A geometria IFC fica na memória do navegador. Reabra o ficheiro após recarregar a página.',
            )}
          </p>
          <div className="tools">
            <button
              disabled={!valid || detached || (!!delta?.conflicts.length && !ack)}
              onClick={() => submit(false)}
            >
              {same
                ? t('Reconnect IFC', 'Religar IFC')
                : delta
                  ? t('Update reference', 'Atualizar referência')
                  : t('Attach to project', 'Associar ao projeto')}
            </button>
            <button className="primary" onClick={() => submit(true)}>
              {t('Create IFC draft', 'Criar rascunho IFC')}
            </button>
          </div>
        </>
      )}
    </dialog>
  )
}
