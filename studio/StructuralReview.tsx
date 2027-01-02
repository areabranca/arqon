import { useEffect, useRef, useState } from 'react'
import { structuralImpact, type ImpactReference, type SupportImpact } from '../sdk/support-impact'
import type { Result } from '../sdk/model'
import { t } from '../web/locale'
import demoBase from '../examples/support-base.arq?raw'
import './support-impact.css'

type Option = SupportImpact['options'][number]
const labels: Record<string, string> = {
  changed: 'Apoios alterados',
  interference: 'Rever interferências',
  incomplete: 'Dados parciais',
  retained: 'Apoios mantidos',
}
const hitLabels: Record<string, string> = {
  new: 'Nova',
  existing: 'Anterior',
  changed: 'Alterada',
  resolved: 'Resolvida',
}
const faces = { base: 'Base', top: 'Topo', start: 'Início', end: 'Fim' }
const fmt = (n: number) => n.toLocaleString('pt-PT', { maximumFractionDigits: 6 })
const metres = (n: number) =>
  (n / 1000).toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 3 }) + ' m'
async function read(file: File) {
  if (!file.size || file.size > 262144 || !file.name.toLowerCase().endsWith('.arq'))
    throw Error('Escolha um .arq completo até 256 KiB.')
  return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
}
function download(name: string, data: unknown) {
  const link = document.createElement('a')
  link.download = name + '.json'
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  )
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
function Diagram({ report, option }: { report: SupportImpact; option: Option }) {
  const profile = report.profiles[0]
  if (
    !profile ||
    profile.opening.axis === null ||
    (!option.suggestion && option !== report.options[0])
  )
    return null
  const { opening, spans } = profile
  const width = opening.lengthMm
  const offset = option.suggestion?.offsetMm ?? opening.offsetMm
  const left = (offset / width) * 100
  return (
    <figure className="support-diagram">
      <figcaption>
        <strong>{opening.id}</strong> · {opening.host} · {metres(width)}
      </figcaption>
      <div className="support-track" aria-label="Posição do vão ao longo do eixo da parede">
        <span
          className="support-window"
          style={{ left: left + '%', width: (opening.widthMm / width) * 100 + '%' }}
        />
        {spans.map((s) => (
          <span
            className="support-block"
            key={s.id}
            title={s.id}
            style={{
              left: (Math.max(0, s.start) / width) * 100 + '%',
              width: ((Math.min(width, s.end) - Math.max(0, s.start)) / width) * 100 + '%',
            }}
          />
        ))}
      </div>
      <div className="support-key">
        <span>Vão · {metres(opening.widthMm)}</span>
        <span>Estrutura ao nível do vão</span>
      </div>
      <p>
        Início a {metres(offset)} da origem da parede
        {option.suggestion ? ' · deslocação de ' + fmt(option.suggestion.shiftMm) + ' mm' : ''}.
      </p>
    </figure>
  )
}
function Evidence({
  option: o,
  report,
  preview,
}: {
  option: Option
  report: SupportImpact
  preview: Props['preview']
}) {
  const c = o.coverage
  const gaps = [...new Set([...c.beforeGaps, ...c.afterGaps])],
    omitted = [...new Set([...c.beforeOmitted, ...c.afterOmitted])]
  return (
    <>
      <div className="support-heading">
        <h3>{o.label}</h3>
        <code title={o.candidateRevision}>{o.candidateRevision.slice(0, 12)}</code>
        {o.suggestion && (
          <button
            data-support-preview
            onClick={() => preview(JSON.stringify(o.suggestion!.request))}
          >
            Pré-visualizar em IA
          </button>
        )}
        {o.suggestion && (
          <button
            data-support-request
            onClick={() =>
              download('Proposta-' + o.candidateRevision.slice(0, 10), o.suggestion!.request)
            }
          >
            Proposta de edição · JSON
          </button>
        )}
      </div>
      <Diagram option={o} report={report} />
      {o.suggestion && (
        <p>
          A proposta desloca apenas o vão. A pré-visualização fecha esta comparação e mantém a fonte
          inalterada.
        </p>
      )}
      {!c.baseMembers && (
        <p className="support-alert">
          Sem pilares, vigas ou sapatas de estudo na base. A manutenção dos apoios não pode ser
          verificada.
        </p>
      )}
      {!!gaps.length && (
        <p className="support-alert">
          Faces sem contacto direto na base ou na opção · {gaps.join(', ')}
        </p>
      )}
      {!!omitted.length && (
        <p className="support-alert">Fora da análise de contactos · {omitted.join(', ')}</p>
      )}
      {o.interferences.slice(0, 60).map((h) => (
        <p
          className={h.state === 'resolved' ? '' : 'support-alert'}
          key={h.target + '|' + h.member}
        >
          <strong>
            {hitLabels[h.state]} · {h.target} × {h.member}
          </strong>{' '}
          ·{' '}
          {h.ifc?.method === 'bounds'
            ? 'desvio de limites · ' + h.ifc.deltaMm + ' mm'
            : h.ifc?.method === 'unmatched'
              ? 'sem correspondência'
              : 'centro de referência XYZ · ' + h.centerMm.join(' / ') + ' mm'}
          {!!h.ifc?.analysisIds.length && ' · Cálculo ' + h.ifc.analysisIds.join(', ')}
        </p>
      ))}
      {o.contacts.slice(0, 60).map((r) => (
        <p
          key={JSON.stringify([r.id, r.face, r.support, r.via])}
          className={r.lostM2 ? 'support-alert' : ''}
        >
          <strong>
            {r.id} · {faces[r.face]} → {r.support}
          </strong>
          {r.via ? ' via ' + r.via : ''} · {fmt(r.beforeM2)} → {fmt(r.afterM2)} m² · na mesma
          posição {fmt(r.keptM2)} m²
        </p>
      ))}
      {o.openings.slice(0, 60).map((w) => (
        <p key={w.id}>
          <strong>{w.id}</strong> ·{' '}
          {[w.before, w.after]
            .map((x) =>
              x
                ? metres(x.widthMm) + ' × ' + metres(x.heightMm) + ' a ' + metres(x.offsetMm)
                : 'ausente',
            )
            .join(' → ')}
        </p>
      ))}
      <details open={o.affected.length > 0 && o.affected.length < 7}>
        <summary>Elementos e ligações a rever · {o.affected.length}</summary>
        {o.affected.slice(0, 60).map((a) => (
          <p key={a.id}>
            <b>{a.id}</b> · {a.reasons.join(' · ')}
          </p>
        ))}
      </details>
      <details>
        <summary>Diferenças geométricas · {o.detail.differences.length}</summary>
        {o.detail.differences.slice(0, 60).map((d) => (
          <details key={d.id + '|' + d.kind}>
            <summary>
              {d.change} · {d.kind} · {d.id}
            </summary>
            <div className="support-values">
              {[d.before, d.after].map((v, i) => (
                <div key={i}>
                  <strong>{i ? 'Alternativa' : 'Base'}</strong>
                  <pre>{v === null ? '—' : JSON.stringify(v, null, 2)}</pre>
                </div>
              ))}
            </div>
          </details>
        ))}
      </details>
      {[o.interferences, o.affected, o.contacts, o.openings, o.detail.differences].some(
        (a) => a.length > 60,
      ) && (
        <p>Primeiros 60 registos por lista. Descarregue o relatório para consultar os restantes.</p>
      )}
      <button onClick={() => download('Estruturas-' + o.candidateRevision.slice(0, 10), o.detail)}>
        Comparação desta revisão · JSON
      </button>
    </>
  )
}

type Props = {
  source: string
  compile: (s: string) => Result
  close: () => void
  preview: (request: string) => void
  demo: boolean
  ifc: ImpactReference | undefined
}
export function StructuralReview({ source, compile, close, demo, ifc, preview }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [base, setBase] = useState<File | null>(() =>
    demo ? new File([demoBase], 'support-base.arq') : null,
  )
  const [others, add] = useState<File[]>([])
  const [gap, setGap] = useState(demo ? '100' : '0')
  const [report, set] = useState<SupportImpact>()
  const [selected, select] = useState(0)
  const [error, warn] = useState('')
  const [busy, working] = useState(false)
  const [generation, reload] = useState(0)
  useEffect(() => {
    ref.current!.showModal()
  }, [])
  useEffect(() => {
    let active = true
    set(undefined)
    select(0)
    warn('')
    working(!!base)
    if (!base) return
    async function run() {
      try {
        if (others.length > 11) throw Error('Use até 11 ficheiros adicionais por comparação.')
        if (!/^\d+$/.test(gap)) throw Error('Indique a folga em mm inteiros.')
        const before = await read(base!)
        const additional = await Promise.all(
          others.map(async (f, i) => ({ id: 'file' + i, label: f.name, source: await read(f) })),
        )
        if (!active) return
        const data = await structuralImpact(
          before,
          [{ id: 'current', label: 'Projeto aberto', source }, ...additional],
          compile,
          { suggestOffsets: true, gapMm: Number(gap), ...(ifc ? { ifc } : {}) },
        )
        if (active) set(data)
      } catch (e) {
        if (active) warn(String(e))
      } finally {
        if (active) working(false)
      }
    }
    const timer = setTimeout(run, 150)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [source, base, others, gap, ifc, compile, generation])
  const option = report?.options[selected]
  return (
    <dialog data-structural ref={ref} onCancel={close} aria-labelledby="structure-title">
      <div className="support-heading">
        <h2 id="structure-title">{t('Structural change impact', 'Impacto nas estruturas')}</h2>
        <button onClick={close}>{t('Close', 'Fechar')}</button>
      </div>
      <p>
        Compare a proposta aberta com a arquitetura entregue ao engenheiro. Confirme a obra, os
        eixos, as cotas e os identificadores. Use ficheiros .arq completos.
      </p>
      <div className="support-inputs">
        <label>
          Revisão de referência
          <span>
            Escolher base
            <input
              data-support-base
              type="file"
              accept=".arq"
              onChange={(e) => {
                setBase(e.target.files?.[0] ?? null)
                e.target.value = ''
              }}
            />
          </span>
          <small>{base?.name ?? 'Escolha a base para iniciar'}</small>
        </label>
        <label>
          Outras alternativas
          <span>
            Escolher alternativas
            <input
              data-support-options
              type="file"
              multiple
              accept=".arq"
              onChange={(e) => {
                add(Array.from(e.target.files ?? []))
                e.target.value = ''
              }}
            />
          </span>
          <small>
            {others.length ? others.map((f) => f.name).join(' · ') : 'Opcional · até 11 ficheiros'}
          </small>
        </label>
        <label>
          Folga lateral (mm)
          <input
            data-support-gap
            type="number"
            step={1}
            min={0}
            value={gap}
            onChange={(e) => setGap(e.target.value)}
          />
          <small>Para sugestões de vãos</small>
        </label>
      </div>
      {others.length > 0 && <button onClick={() => add([])}>Retirar ficheiros adicionais</button>}
      {!demo && !base && (
        <p>Para experimentar com dados fictícios, abra SupportImpact.arq no seletor de projetos.</p>
      )}
      {ifc && (
        <p>
          IFC · {ifc.reference.digest.slice(0, 12)} · O mesmo alinhamento e tabela de cálculo
          aplicam-se a todas as opções.
        </p>
      )}
      {busy && <p role="status">A comparar os apoios…</p>}
      {error && (
        <p role="alert">
          {error} <button onClick={() => reload((v) => v + 1)}>Repetir</button>
        </p>
      )}
      {report && option && (
        <>
          <div className="support-heading">
            <h3>
              {report.building} · Base {report.baseRevision.slice(0, 12)}
            </h3>
            <button
              data-support-report
              onClick={() =>
                download(report.building + '-impacto-' + report.baseRevision.slice(0, 10), report)
              }
            >
              Relatório completo · JSON
            </button>
          </div>
          <div className="support-table">
            <table>
              <thead>
                <tr>
                  <th>Alternativa</th>
                  <th>Apoios alterados</th>
                  <th>Contactos reduzidos</th>
                  <th>Interferências</th>
                  <th>Resultado geométrico</th>
                </tr>
              </thead>
              <tbody>
                {report.options.map((o, i) => (
                  <tr key={o.id} aria-selected={selected === i} data-state={o.status}>
                    <td>
                      <button
                        data-support-option
                        aria-pressed={selected === i}
                        onClick={() => select(i)}
                      >
                        {o.label}
                      </button>
                    </td>
                    <td>{o.summary.membersChanged}</td>
                    <td>{o.summary.contactsLostOrReduced}</td>
                    <td>{o.summary.remainingInterferences}</td>
                    <td>{labels[o.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
          <section>
            <Evidence preview={preview} key={option.id} option={option} report={report} />
          </section>
        </>
      )}
      <p className="support-scope">
        {report?.scope ?? 'Comparação geométrica parcial. A revisão pelo engenheiro é necessária.'}{' '}
        {ifc ? '' : 'Para incluir um IFC, inicie a comparação em Coordenação estrutural IFC.'}
      </p>
    </dialog>
  )
}
