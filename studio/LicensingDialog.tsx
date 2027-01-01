import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { zipSync } from 'fflate'
import type { Result } from '../sdk/model'
import type { TextEdit } from '../sdk/room-edit'
import { reform } from '../sdk/licensing-dates'
import {
  fields,
  figures,
  procedures,
  licensingEdit,
  prepareLicensing,
  numberPT,
  type Settings,
  type Dossier,
} from '../sdk/licensing'
import type { BillItem } from '../sdk/bill'
import { itemLabel } from './Bill'
import { licensingFiles } from './licensing-export'
import './licensing.css'

export type LicensingProps = {
  source: string
  compile: (s: string) => Result
  commit: (s: string, edits: TextEdit[]) => void
}
type Form = { draft: Settings; change: (s: Settings) => void }
const tabs = ['Memória', 'Quadro de áreas', 'Custos', 'Instrução']
const ptItem = (item: BillItem) => itemLabel(item, (_, pt) => pt)
const euro = (n: number | null) => (n === null ? 'Por apurar' : numberPT(n) + ' €')

function Inputs({ draft: s, change }: Form) {
  function edit(k: keyof Settings, v: string | number | undefined) {
    const next = { ...s }
    if (
      k === 'municipality' &&
      s.municipality.trim().toLowerCase() !== String(v).trim().toLowerCase()
    ) {
      for (const field of ['zoning', 'localRules', 'constraints', 'justification'] as const)
        delete next[field]
    }
    if (k === 'start') next.stage = 'unknown'
    if (v === undefined) delete next[k]
    change(v === undefined ? next : { ...next, [k]: v })
  }
  const note = (k: keyof typeof fields) => (
    <label key={k}>
      {fields[k]}
      <textarea
        name={k}
        maxLength={4000}
        rows={3}
        value={s[k] ?? ''}
        onChange={(e) => edit(k, e.target.value || undefined)}
      />
    </label>
  )
  const figure = (k: keyof typeof figures) => (
    <label key={k}>
      {figures[k]}
      <input
        name={k}
        type="number"
        step={['dwellings', 'affordable', 'parking'].includes(k) ? 1 : 'any'}
        min={0}
        value={s[k] ?? ''}
        onChange={(e) => edit(k, e.target.value === '' ? undefined : e.target.valueAsNumber)}
      />
    </label>
  )
  return (
    <div className="lic-inputs">
      <label>
        Procedimento
        <select
          name="procedure"
          value={s.procedure}
          onChange={(e) => edit('procedure', e.target.value)}
        >
          {Object.entries(procedures).map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <label>
        Município
        <input
          name="municipality"
          list="municipalities"
          value={s.municipality}
          placeholder="Indicar concelho"
          onChange={(e) => edit('municipality', e.target.value)}
        />
      </label>
      <datalist id="municipalities">
        <option>Santa Maria da Feira</option>
        <option>Ovar</option>
        <option>Vila Nova de Gaia</option>
        <option>Porto</option>
      </datalist>
      <small>
        Perfis de Santa Maria da Feira, Ovar, Vila Nova de Gaia e Porto. Escolha o PDM em Terreno.
        Nos outros concelhos, indique as fontes em Enquadramento local. Mudar de concelho limpa
        estes campos.
      </small>
      <div className="lic-pair">
        {(['start', 'action'] as const).map((k, i) => (
          <label key={k}>
            {i ? 'Ato a rever' : 'Início'}
            <input type="date" name={k} value={s[k]} onChange={(e) => edit(k, e.target.value)} />
          </label>
        ))}
      </div>
      {s.start && s.start < reform && (
        <label>
          Fase em 01/10/2026
          <select name="stage" value={s.stage} onChange={(e) => edit('stage', e.target.value)}>
            <option value="unknown">Por confirmar</option>
            <option value="preliminary">Saneamento e apreciação liminar</option>
            <option value="later">Fase já ultrapassada</option>
          </select>
        </label>
      )}
      <details>
        <summary>Identificação e programa</summary>
        {note('applicant')}
        {note('location')}
        {note('property')}
        {note('purpose')}
      </details>
      <details>
        <summary>Enquadramento local</summary>
        {note('zoning')}
        {note('localRules')}
        {note('constraints')}
        {note('justification')}
      </details>
      <details>
        <summary>Proposta e áreas</summary>
        {note('surroundings')}
        {note('design')}
        {note('networks')}
        {note('allocation')}
        {s.procedure !== 'terrain' &&
          (['dwellings', 'affordable', 'parking', 'heightM', 'facadeM', 'volumeM3'] as const).map(
            figure,
          )}
      </details>
      <details>
        <summary>Superfícies e usos</summary>
        {(Object.keys(figures) as (keyof typeof figures)[])
          .filter(
            (k) =>
              k.endsWith('M2') &&
              (s.procedure !== 'terrain' ||
                ['sealedM2', 'permeableM2', 'roadsM2', 'collectiveM2', 'equipmentM2'].includes(k)),
          )
          .map(figure)}
      </details>
      <details open>
        <summary>Base da estimativa</summary>
        {s.procedure !== 'terrain' && (
          <>
            {figure('unitEUR')}
            {figure('otherEUR')}
          </>
        )}
        {note('costSource')}
      </details>
    </div>
  )
}
function Preview({ d, tab }: { d: Dossier; tab: number }) {
  const c = d.cost
  if (tab === 0)
    return (
      <>
        {d.memo.map(({ title, text }, i) => (
          <section key={title}>
            <h3>
              {String(i + 1).padStart(2, '0')} · {title}
            </h3>
            <p>{text}</p>
          </section>
        ))}
      </>
    )
  if (tab === 1)
    return (
      <table>
        <thead>
          <tr>
            <th>Parâmetro</th>
            <th>Valor</th>
            <th>Base de medição</th>
          </tr>
        </thead>
        <tbody>
          {d.areaRows.map((r) => (
            <tr key={r.label} data-rule={r.rule?.status}>
              <td>{r.label}</td>
              <td>
                {r.value === null
                  ? 'Por confirmar'
                  : numberPT(
                      r.value,
                      r.unit === 'un'
                        ? 0
                        : !r.unit || r.unit === 'm²/m²' || r.unit === 'm³'
                          ? 3
                          : 2,
                    ) +
                    ' ' +
                    r.unit}
              </td>
              <td>{r.basis}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  if (tab === 2)
    return (
      <>
        <h3>Estimativa por área · {euro(c.benchmark)}</h3>
        {c.benchmark !== null && (
          <p>
            {numberPT(c.gross!)} m² × {euro(d.settings.unitEUR!)} / m² +{' '}
            {euro(d.settings.otherEUR ?? 0)} de adicionais
          </p>
        )}
        <p>{d.settings.costSource || 'Indique a origem, data e âmbito dos preços.'}</p>
        <h3>Subtotal com preço · {euro(c.estimate.length > c.missing ? c.subtotal : null)}</h3>
        <p>
          {c.missing} artigos sem preço. As quantidades incluem desperdício. Não somar os dois
          métodos.
        </p>
        <table>
          <thead>
            <tr>
              <th>Piso</th>
              <th>Artigo</th>
              <th>Quantidade</th>
              <th>Custo</th>
            </tr>
          </thead>
          <tbody>
            {c.estimate.map((r, i) => (
              <tr key={i}>
                <td>{r.floor}</td>
                <td>
                  {ptItem(r.item)}
                  <small>{[r.material, r.detail].filter(Boolean).join(' · ')}</small>
                </td>
                <td>
                  {numberPT(r.withWaste, 3)} {r.unit}
                </td>
                <td>{euro(r.costEUR)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </>
    )
  return (
    <table>
      <thead>
        <tr>
          <th>Peça a conferir</th>
          <th>Aplicação</th>
          <th>Responsável</th>
        </tr>
      </thead>
      <tbody>
        {d.list.map((r) => (
          <tr key={r.code}>
            <td>
              {r.title}
              <small>{r.basis}</small>
            </td>
            <td>
              {r.requirement}
              <small>{r.condition}</small>
            </td>
            <td>{r.owner}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function LicensingDialog({
  source,
  compile,
  commit,
  close,
  draft,
  change,
}: LicensingProps & Form & { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [tab, select] = useState(0)
  const [state, set] = useState<{ input: Settings; data: Dossier } | null>(null)
  const [error, warn] = useState('')
  const d = state?.data
  const ready = !!d && state.input === draft
  useEffect(() => {
    ref.current!.showModal()
  }, [])
  useEffect(() => {
    let current = true
    warn('')
    const timer = setTimeout(() => {
      prepareLicensing(source, compile, draft).then(
        (data) => {
          if (current) set({ input: draft, data })
        },
        (e) => {
          if (current) {
            set(null)
            warn(String(e))
          }
        },
      )
    }, 150)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [source, compile, draft])
  function apply() {
    if (!ready) return
    try {
      const e = licensingEdit(source, draft)
      const result = compile(source.slice(0, e.start) + e.text + source.slice(e.end))
      if (!result.success) throw Error(result.diagnostics[0]?.message)
      commit(source, [e])
      close()
    } catch (e) {
      warn(String(e))
    }
  }
  function download() {
    if (!ready) return
    try {
      const files = licensingFiles(d, ptItem)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(
        new Blob([new Uint8Array(zipSync(files, { level: 0 }))], { type: 'application/zip' }),
      )
      a.download = d.building + '-Licenciamento-' + d.draftRevision.slice(0, 10) + '.zip'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    } catch (e) {
      warn(String(e))
    }
  }
  return createPortal(
    <dialog
      data-dossier
      ref={ref}
      aria-labelledby="lic-title"
      className="lic-file"
      onCancel={close}
    >
      <div className="lic-header">
        <h2 id="lic-title">Licenciamento · Portugal</h2>
        <span>Rascunho para revisão</span>
        <button onClick={close}>Fechar</button>
      </div>
      <div className="lic-body">
        <Inputs draft={draft} change={change} />
        <div className="lic-output">
          <div className="lic-tabs">
            {tabs.map((t, i) => (
              <button key={i} data-doc={i} aria-pressed={i === tab} onClick={() => select(i)}>
                {t}
              </button>
            ))}
          </div>
          <div className="lic-preview" key={tab} aria-busy={!ready && !error}>
            {d && (
              <>
                <small>
                  {d.building} · {d.municipal} · {d.operation}
                </small>
                <details className="lic-notes">
                  <summary>{d.issues.length} pontos a rever · Fontes</summary>
                  <p>
                    {d.advice} Revisão de {d.reviewed}.
                  </p>
                  <ul>
                    {d.issues.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                  {d.sources.map(([label, url]) => (
                    <a href={url} key={url} target="_blank" rel="noreferrer">
                      {label} ↗
                    </a>
                  ))}
                </details>
                <Preview d={d} tab={tab} />
              </>
            )}
            {!d && !error && 'A preparar documentos…'}
          </div>
        </div>
      </div>
      <div className="lic-footer">
        {error ? (
          <span role="alert">{error}</span>
        ) : (
          <small>
            DOCX + 3 XLSX · Sem assinatura ou submissão.
            {ready && ' ' + d.draftRevision.slice(0, 10)}
          </small>
        )}
        <button
          data-apply-licensing
          disabled={!ready || d.draftRevision === d.revision}
          onClick={apply}
        >
          Aplicar ficha ao rascunho
        </button>
        <button data-download-licensing disabled={!ready} onClick={download}>
          Descarregar 4 documentos
        </button>
      </div>
    </dialog>,
    document.body,
  )
}
