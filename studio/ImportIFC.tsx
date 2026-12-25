import { Placement, HostPreview } from './ReviewIFC'
import { useMemo, useEffect, useRef, useState } from 'react'
import Worker from './ifc-worker?worker&inline'
import wasm from 'web-ifc/web-ifc.wasm?url'
import type { Imported } from './ifc-reader'
import type { Model, Result } from '../sdk/model.js'
import {
  alignReference,
  alignment,
  origin,
  type Alignment,
  mapCandidates,
  compareReferences,
  type ReferenceLink,
} from '../sdk/reference.js'
import { resolveIFC, authoredIds, type IFCWallCandidate } from '../sdk/selective.js'
import { t } from '../web/locale'

export function ImportIFC({
  source,
  compile,
  file,
  model,
  link,
  baseline,
  apply,
  close,
}: {
  source: string
  compile: (s: string) => Result
  file: File
  model: Model
  link: ReferenceLink | null
  baseline: Imported | undefined
  apply: (ref: Imported, mapping: string[], fresh: boolean, a: Alignment, resolved: string) => void
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')

  const [mapping, setMapping] = useState<string[]>([])
  const [choices, choose] = useState<Record<string, 'keep' | 'use'>>({})
  const [position, setPosition] = useState<Alignment>(link?.alignment ?? origin)
  const reset = (a: Alignment) => {
    if (raw && a.z !== position.z)
      setMapping(
        raw.levels.map(
          (l) =>
            model.floors.find(
              (f) => f.construction && Math.round(f.elevation * 1000) === l.elevationMm + a.z,
            )?.name ?? '',
        ),
      )
    setPosition(a)
    choose({})
    setError('')
  }
  const [raw, setRef] = useState<Imported>()
  const validPosition = Object.values(position).every(
    (n) => Number.isSafeInteger(n) && Math.abs(n) <= 1e9,
  )
  const ref = useMemo(
    () => (raw && validPosition ? alignReference(raw, position) : raw),
    [raw, position, validPosition],
  )
  const previous = useMemo(
    () => (baseline ? alignReference(baseline, link?.alignment) : undefined),
    [baseline, link],
  )
  const moved =
    validPosition &&
    JSON.stringify(alignment(position)) !== JSON.stringify(alignment(link?.alignment))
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
                (f) =>
                  f.construction && Math.round(f.elevation * 1000) === l.elevationMm + position.z,
              )?.name ?? ''),
        ),
      )
      setRef(loaded)
    }
    worker.postMessage({ file, wasm })
    return stop
  }, [file])
  const same = ref?.digest === link?.digest
  const delta = useMemo(
    () =>
      ref && previous && (!same || moved)
        ? compareReferences(previous, ref, authoredIds(model))
        : undefined,
    [ref, previous, same, moved, model],
  )
  const detached = !!link && !baseline && (!same || moved)
  const { hosts, valid } = useMemo(() => {
    let valid = false
    let catalog: IFCWallCandidate[] = []
    if (ref && validPosition)
      try {
        catalog = mapCandidates(model, ref.levels, mapping, ref.catalog)
        valid = true
      } catch {}
    const affected = new Set(delta?.conflicts)
    const hosts = model.floors.flatMap((f) =>
      f.walls
        .filter((w) => [w, ...w.openings].some((e) => e.ifcId && affected.has(e.ifcId)))
        .map((w) => {
          const key = f.name + '.' + w.id
          const candidate = catalog.find((c) => c.guid === w.ifcId)
          let reason = ''
          if (candidate)
            try {
              resolveIFC(source, candidate, compile)
            } catch (e) {
              reason = String(e)
            }
          return { key, w, candidate, reason }
        }),
    )
    return { hosts, valid }
  }, [ref, validPosition, model, mapping, delta, compile, source])
  const localAxes = useMemo(
    () =>
      model.floors.flatMap((f) =>
        f.construction
          ? f.walls.map((w) => ({
              start: w.from.map((v) => Math.round(v * 1000)),
              end: w.to.map((v) => Math.round(v * 1000)),
            }))
          : [],
      ),
    [model],
  )
  const unresolved = hosts.some(
    (h) => !choices[h.key] || (choices[h.key] === 'use' && (!h.candidate || h.reason)),
  )
  let resolved = source,
    conflict = ''
  if (!unresolved)
    try {
      for (const h of hosts)
        if (choices[h.key] === 'use') resolved = resolveIFC(resolved, h.candidate!, compile).next
    } catch (e) {
      conflict = String(e)
    }
  function submit(fresh: boolean) {
    if (!ref) return
    try {
      apply(raw!, mapping, fresh, alignment(position), resolved)
      close()
    } catch (e) {
      setError(String(e))
    }
  }
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              ...delta,
              previousAlignment: link?.alignment ?? origin,
              alignment: position,
              mapping,
              choices,
            },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      ),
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
          <fieldset className="ifc-alignment">
            <legend>
              {t('Alignment · rotate then translate', 'Alinhamento · rodar e depois deslocar')}
            </legend>
            {(['x', 'y', 'z'] as const).map((axis) => (
              <label key={axis}>
                {axis.toUpperCase()} mm
                <input
                  type="number"
                  step="1"
                  value={Number.isFinite(position[axis]) ? position[axis] : ''}
                  onChange={(e) => reset({ ...position, [axis]: e.target.valueAsNumber })}
                />
              </label>
            ))}
            <label>
              {t('Rotation', 'Rotação')}
              <select
                value={position.rotation}
                onChange={(e) =>
                  reset({ ...position, rotation: Number(e.target.value) as Alignment['rotation'] })
                }
              >
                {[0, 90, 180, 270].map((n) => (
                  <option key={n} value={n}>
                    {n}°
                  </option>
                ))}
              </select>
            </label>
            <button onClick={() => reset(origin)}>{t('Reset', 'Repor')}</button>
          </fieldset>
          {!validPosition && (
            <p role="alert">
              {t(
                'Enter whole millimetres up to ±1,000,000,000.',
                'Introduza milímetros inteiros até ±1 000 000 000.',
              )}
            </p>
          )}
          {validPosition && (
            <Placement
              before={previous?.catalog ?? (localAxes.length ? localAxes : raw!.catalog)}
              after={ref.catalog}
            />
          )}
          <div className="study-scroll">
            <table>
              <thead>
                <tr>
                  <th>IFC</th>
                  <th>{t('Aligned elevation', 'Cota alinhada')}</th>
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
                        value={
                          model.floors.some(
                            (f) =>
                              f.name === mapping[i] &&
                              Math.round(f.elevation * 1000) === l.elevationMm,
                          )
                            ? mapping[i]
                            : ''
                        }
                        onChange={(e) => (
                          choose({}),
                          setMapping(mapping.map((v, j) => (i === j ? e.target.value : v)))
                        )}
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
              <button disabled={!validPosition} onClick={download}>
                {t('Save revision report', 'Guardar revisão')}
              </button>
              {delta.conflicts.length > 0 && (
                <>
                  <p role="alert">
                    {delta.conflicts.length}{' '}
                    {t('authored products affected', 'elementos editáveis afetados')} ·{' '}
                    {delta.conflicts.slice(0, 5).join(', ')}
                  </p>
                  {hosts.map(({ key, w, candidate, reason }) => (
                    <article key={key} className="ifc-host">
                      <strong>{key}</strong>
                      {candidate ? (
                        <>
                          <HostPreview wall={w} next={candidate} />
                          <p>
                            {t('Local centreline', 'Eixo local')} ·{' '}
                            {w.from.map((v) => Math.round(v * 1000)).join(', ')} →{' '}
                            {w.to.map((v) => Math.round(v * 1000)).join(', ')} mm ·{' '}
                            {Math.round(w.thickness * 1000)} mm
                          </p>
                          <p>
                            {t('Incoming centreline', 'Eixo recebido')} ·{' '}
                            {candidate.start.join(', ')} → {candidate.end.join(', ')} mm ·{' '}
                            {candidate.thickness} mm
                          </p>
                        </>
                      ) : (
                        <p>
                          {t(
                            'No compatible host. Review removal or mapping manually.',
                            'Sem parede compatível. Reveja a remoção ou o mapeamento.',
                          )}
                        </p>
                      )}
                      {reason && <p role="alert">{reason}</p>}
                      <select
                        aria-label={key}
                        value={choices[key] ?? ''}
                        onChange={(e) =>
                          choose({ ...choices, [key]: e.target.value as 'keep' | 'use' })
                        }
                      >
                        <option value="">{t('Choose resolution', 'Escolher resolução')}</option>
                        <option value="keep">{t('Keep local', 'Manter local')}</option>
                        <option value="use" disabled={!candidate || !!reason}>
                          {t('Use IFC geometry', 'Usar geometria IFC')}
                        </option>
                      </select>
                    </article>
                  ))}
                  {conflict && <p role="alert">{conflict}</p>}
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
              disabled={!valid || detached || unresolved || !!conflict}
              onClick={() => submit(false)}
            >
              {same && !moved
                ? t('Reconnect IFC', 'Religar IFC')
                : delta
                  ? t('Update reference', 'Atualizar referência')
                  : t('Attach to project', 'Associar ao projeto')}
            </button>
            <button className="primary" disabled={!validPosition} onClick={() => submit(true)}>
              {t('Create IFC draft', 'Criar rascunho IFC')}
            </button>
          </div>
        </>
      )}
    </dialog>
  )
}
