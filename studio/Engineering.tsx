import type { ImpactReference } from '../sdk/support-impact'
import { useEffect, useRef, useState } from 'react'
import {
  analysisTemplate,
  coordinateStructure,
  engineeringRequest,
  structuralTypes,
  type EngineeringReport,
} from '../sdk/engineering'
import { alignMesh } from '../sdk/engineering-mesh'
import { origin, type Alignment } from '../sdk/reference'
import type { Model, Result } from '../sdk/model'
import type { Imported } from './ifc-reader'
import { loadIFC } from './load-ifc'
import type { ReferenceGroup } from '../web/view'
import { t } from '../web/locale'
import './engineering.css'

export interface EngineeringOverlay {
  groups: ReferenceGroup[]
  source: string
  focus?: { globalId: string; target: string }
}
function display(ref: Imported, model: Model, position: Alignment) {
  const bases = model.floors.map((f) => Math.round(f.elevation * 1000))
  return ref.groups
    .filter((g) => structuralTypes.some((k) => k === g.kind))
    .map((g) => {
      const z = ref.levels[g.level]!.elevationMm
      const index = bases.reduce(
        (best, n, i) =>
          Math.abs(n - z - position.z) < Math.abs(bases[best]! - z - position.z) ? i : best,
        0,
      )
      return { ...alignMesh(g, z, position, index, bases[index]!), kind: 'Engineering' }
    })
}
function download(filename: string, value: string, type: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([value], { type: type + ';charset=utf-8' }))
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
type Props = {
  source: string
  model: Model
  compile: (s: string) => Result
  open: boolean
  close: () => void
  show: (o: EngineeringOverlay | null) => void
  design: (reference: ImpactReference) => void
  compare: (reference: ImpactReference) => void
  linked: Imported | undefined
  alignment: Alignment | undefined
}
export function Engineering({
  source,
  model,
  compile,
  open,
  close,
  show,
  linked,
  compare,
  design,
  alignment,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [file, pick] = useState<File>()
  const [ref, setRef] = useState<Imported>()
  const [position, setPosition] = useState<Alignment>(origin)
  const [csv, table] = useState<File>()
  const [confirmed, confirm] = useState(false)
  const [busy, working] = useState(false)
  const [error, warn] = useState('')
  const verified = useRef<ImpactReference | null>(null)
  const [report, setReport] = useState<EngineeringReport>()
  const generation = useRef(0)
  useEffect(() => {
    if (open) dialog.current!.showModal()
  }, [open])
  useEffect(() => {
    if (!file) return
    return loadIFC(
      file,
      (loaded) => {
        setRef(loaded)
        working(false)
      },
      (s) => {
        warn(s)
        working(false)
      },
    )
  }, [file])
  function invalidate() {
    generation.current++
    verified.current = null
    setReport(undefined)
    warn('')
    show(null)
  }
  useEffect(() => {
    confirm(false)
    invalidate()
    working(false)
    return () => {
      generation.current++
    }
  }, [source])
  function choose(f?: File) {
    invalidate()
    table(undefined)
    confirm(false)
    pick(f)
    setRef(f ? undefined : linked)
    working(!!f)
    setPosition(f ? origin : (alignment ?? origin))
  }
  function move(next: Alignment) {
    invalidate()
    confirm(false)
    setPosition(next)
  }
  async function check() {
    if (!ref || !confirmed) return
    invalidate()
    const token = generation.current
    working(true)
    try {
      if (csv && (!csv.size || csv.size > 4194304))
        throw Error('Escolha um CSV entre 1 byte e 4 MiB.')
      const text = csv
        ? new TextDecoder('utf-8', { fatal: true }).decode(await csv.arrayBuffer())
        : ''
      if (csv && !text.trim()) throw Error('O CSV está vazio.')
      const result = await coordinateStructure(source, compile, ref, {
        alignment: position,
        csv: text,
      })
      if (token === generation.current) {
        verified.current = { reference: ref, options: { alignment: position, csv: text } }
        setReport(result)
      }
    } catch (e) {
      if (token === generation.current) warn(String(e))
    } finally {
      if (token === generation.current) working(false)
    }
  }
  if (!open) return null
  const products = ref?.products.filter((p) => structuralTypes.some((k) => k === p.kind)) ?? []
  const eligible = products.length > 0
  const valid = Object.values(position).every((n) => Number.isSafeInteger(n) && Math.abs(n) <= 1e9)
  const request = report ? engineeringRequest(report) : ''
  const stem = report
    ? report.building + '-estruturas-' + report.architectureRevision.slice(0, 10)
    : ''
  function view(focus?: EngineeringOverlay['focus']) {
    if (!ref || !valid) return
    show({ source, groups: display(ref, model, position), ...(focus ? { focus } : {}) })
    close()
  }
  const byId = new Map(report?.products.map((p) => [p.globalId, p]))
  return (
    <dialog data-engineering ref={dialog} onCancel={close} aria-labelledby="eng-heading">
      <header>
        <div>
          <small>
            {model.building} · {t('Structures', 'Estruturas')}
          </small>
          <h2 id="eng-heading">{t('Structural IFC coordination', 'Coordenação estrutural IFC')}</h2>
        </div>
        <button onClick={close}>{t('Close', 'Fechar')}</button>
      </header>
      <div className="eng-body">
        <section>
          <h3>1 · Referência de estruturas</h3>
          <p>
            IFC métrico local até 64 MiB. A referência fica nesta sessão, fora da fonte e da
            exportação.
          </p>
          <label className="eng-picker">
            {ref ? 'Substituir IFC' : 'Selecionar IFC do engenheiro'}
            <input
              data-eng-file
              type="file"
              accept=".ifc"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) choose(f)
              }}
            />
          </label>
          {linked && (
            <button disabled={busy} onClick={() => choose()}>
              Usar IFC ligado ao projeto
            </button>
          )}
          {ref && (
            <>
              <p className="eng-note">
                {file?.name ?? 'IFC do projeto'} · {ref.schema} · {products.length} elementos ·{' '}
                Ligações analíticas IFC · {ref.analysis.length}
              </p>
              <button
                disabled={busy}
                onClick={() => {
                  invalidate()
                  setRef(undefined)
                  pick(undefined)
                  table(undefined)
                  confirm(false)
                }}
              >
                Retirar IFC
              </button>
              <details>
                <summary>Identificação e pisos</summary>
                <p>SHA-256 · {ref.digest}</p>
                {ref.levels.map((l) => (
                  <div key={l.id}>
                    {l.name} · {l.elevationMm} mm
                  </div>
                ))}
                <p>
                  {ref.skipped} sem geometria · {ref.fallback} atribuições de piso inferidas
                </p>
              </details>
              {!eligible ? (
                <p role="alert">
                  Sem produtos estruturais reconhecidos. Verifique a classificação do IFC.
                </p>
              ) : (
                <>
                  <p>
                    Rotação na origem, seguida da translação em mm. Confira os eixos e níveis com o
                    levantamento.
                  </p>
                  <div className="eng-grid">
                    {(['x', 'y', 'z'] as const).map((k) => (
                      <label key={k}>
                        {k.toUpperCase()} (mm)
                        <input
                          type="number"
                          step={1}
                          value={Number.isFinite(position[k]) ? position[k] : ''}
                          disabled={busy}
                          onChange={(e) => move({ ...position, [k]: e.target.valueAsNumber })}
                        />
                      </label>
                    ))}
                    <label>
                      Rotação
                      <select
                        value={position.rotation}
                        disabled={busy}
                        onChange={(e) =>
                          move({
                            ...position,
                            rotation: Number(e.target.value) as Alignment['rotation'],
                          })
                        }
                      >
                        {[0, 90, 180, 270].map((n) => (
                          <option key={n} value={n}>
                            {n}°
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <button data-eng-overlay disabled={!valid || busy} onClick={() => view()}>
                    Ver sobreposição 3D
                  </button>
                  <h3>2 · Modelo de cálculo</h3>
                  <p>
                    As associações explícitas no IFC são lidas automaticamente. Para completar a
                    ligação, peça ao engenheiro a tabela desta revisão.
                  </p>
                  <button
                    data-eng-template
                    onClick={() =>
                      download(
                        'Modelo-' + ref.digest.slice(0, 10) + '.csv',
                        analysisTemplate(ref),
                        'text/csv',
                      )
                    }
                  >
                    Descarregar modelo CSV
                  </button>
                  <label className="eng-picker">
                    {csv ? 'Substituir tabela' : 'Abrir CSV preenchido · opcional'}
                    <input
                      data-eng-csv
                      type="file"
                      accept=".csv"
                      disabled={busy}
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        e.target.value = ''
                        if (f) {
                          invalidate()
                          confirm(false)
                          table(f)
                        }
                      }}
                    />
                  </label>
                  {csv && (
                    <button
                      disabled={busy}
                      onClick={() => {
                        invalidate()
                        confirm(false)
                        table(undefined)
                      }}
                    >
                      Retirar · {csv.name}
                    </button>
                  )}
                  <label className="eng-confirm">
                    <input
                      data-eng-confirm
                      type="checkbox"
                      checked={confirmed}
                      disabled={busy}
                      onChange={(e) => {
                        invalidate()
                        confirm(e.target.checked)
                      }}
                    />
                    Conferi a obra, as revisões e o alinhamento.
                  </label>
                  <button
                    className="eng-main"
                    data-eng-run
                    disabled={!valid || !confirmed || busy}
                    onClick={check}
                  >
                    Verificar interferências
                  </button>
                </>
              )}
            </>
          )}
          {busy && <p role="status">A processar…</p>}
          {error && <p role="alert">{error}</p>}
        </section>
        <section>
          <h3>3 · Revisão pelo engenheiro</h3>
          {!report ? (
            <>
              <p>
                Verifique portas, janelas e instalações em todos os pisos. Para comparar posições e
                secções, associe pilares, vigas e plataformas através da coluna <code>arqId</code>.
              </p>
              <p>
                O pedido identifica cada elemento pelo GlobalId, inclui as medições de estudo e
                indica as ligações em falta.
              </p>
              <p className="eng-note">
                Sem recálculo de estabilidade. A equipa revê a minuta antes do envio. O Studio não
                envia mensagens.
              </p>
            </>
          ) : (
            <>
              <div className="eng-stats">
                {[
                  [report.products.length, 'Elementos'],
                  [report.findings.length, 'Ocorrências'],
                  [report.coverage.unlinked, 'Sem ligação'],
                ].map(([n, s]) => (
                  <div key={s}>
                    <b>{n}</b>
                    {s}
                  </div>
                ))}
              </div>
              <p>
                {report.analysisModel ? (
                  <span title={report.analysisRevision ?? ''}>
                    {report.analysisModel} · rev.{' '}
                    {report.analysisRevision?.length === 64
                      ? report.analysisRevision.slice(0, 12) + '…'
                      : report.analysisRevision}
                  </span>
                ) : (
                  'Sem tabela externa'
                )}{' '}
                · {report.coverage.targets} vãos e instalações em análise
              </p>
              {!report.coverage.targets && <p role="alert">Nenhum vão ou instalação elegível.</p>}
              <p>{report.scope}</p>
              {report.findings.slice(0, 100).map((hit, i) => {
                const p = byId.get(hit.globalId)!
                return (
                  <article key={i}>
                    <b>
                      {hit.target} · Ifc{p.kind} {p.name}
                    </b>
                    <div>
                      {hit.method === 'unmatched'
                        ? 'Correspondência Arqon por confirmar'
                        : hit.method === 'bounds'
                          ? 'Desvio da caixa · ' + hit.deltaMm + ' mm'
                          : hit.method === 'uncertain'
                            ? 'Malha a confirmar'
                            : 'Possível interferência'}{' '}
                      · {p.storey}
                    </div>
                    <small>
                      {p.globalId} ·{' '}
                      {p.table[0]?.analysisId ?? p.analysis[0]?.member ?? 'Pedir correspondência'}
                    </small>
                    <div>XYZ de referência · {hit.centerMm.join(' / ')} mm</div>
                    {hit.boundsOverlapMm && (
                      <div>Sobreposição das caixas · {hit.boundsOverlapMm.join(' × ')} mm</div>
                    )}
                    <button data-eng-focus onClick={() => view(hit)}>
                      Localizar em 3D
                    </button>
                  </article>
                )
              })}
              {report.findings.length > 100 && (
                <p>Primeiras 100 ocorrências. Consulte o relatório completo.</p>
              )}
              <details>
                <summary>Correspondências IFC e cálculo</summary>
                {report.products.slice(0, 100).map((p) => (
                  <p key={p.globalId}>
                    Ifc{p.kind} {p.name} · {p.globalId}
                    <br />
                    {[
                      ...p.analysis.map((a) => a.member),
                      ...p.table.map((a) => a.analysisId + ' ' + a.combination),
                    ].join(' · ') || 'Sem ligação'}
                  </p>
                ))}
                {report.products.length > 100 && <p>Primeiros 100 produtos. Ver JSON completo.</p>}
              </details>
              <details>
                <summary>Pré-visualizar pedido</summary>
                <pre>{request}</pre>
              </details>
              <button
                data-eng-design
                onClick={() => {
                  if (verified.current) {
                    close()
                    design(verified.current)
                  }
                }}
              >
                Estudar alternativas com Codex e este IFC
              </button>
              <button
                data-eng-impact
                onClick={() => {
                  if (verified.current) {
                    close()
                    compare(verified.current)
                  }
                }}
              >
                Comparar alternativas com este IFC
              </button>
              <div className="eng-files">
                <button
                  data-eng-request
                  className="eng-main"
                  onClick={() => download(stem + '.txt', request, 'text/plain')}
                >
                  Minuta · TXT
                </button>
                <button
                  data-eng-report
                  onClick={() =>
                    download(stem + '.json', JSON.stringify(report, null, 2), 'application/json')
                  }
                >
                  Relatório · JSON
                </button>
              </div>
              <small>Revisão técnica necessária. Sem envio automático.</small>
            </>
          )}
        </section>
      </div>
    </dialog>
  )
}
