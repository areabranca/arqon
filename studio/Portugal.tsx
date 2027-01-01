import { Licensing } from './Licensing'
import { useState, type FormEvent } from 'react'
import {
  evidenceEdit,
  portugalPack,
  portugalHTML,
  portugalReport,
  screenPortugal,
  type PTRecord,
  type Finding,
} from '../sdk/portugal.js'
import type { Model, Result } from '../sdk/model.js'
import type { TextEdit } from '../sdk/room-edit.js'
import type { EditOperation } from '../sdk/review.js'
import { findingCheck, findingReason, t } from '../web/locale'

type Props = {
  compile: (s: string) => Result
  source: string
  model: Model
  commit: (s: string, edits: TextEdit[]) => void
  focus: (key: string) => void
  preview: (op: EditOperation) => void
}
const labels = {
  get pass() {
    return t('Pass', 'Conforme')
  },
  get fail() {
    return t('Fail', 'Não conforme')
  },
  get missing() {
    return t('Missing', 'Em falta')
  },
  get review() {
    return t('Review', 'Revisão')
  },
}
export function Portugal({ compile, source, model, commit, focus, preview }: Props) {
  const [target, setTarget] = useState('')
  const [error, setError] = useState('')
  let report
  try {
    report = screenPortugal(source, model)
  } catch (e) {
    return <p role="alert">{String(e)} · {t('Fix the annotation in source.', 'Corrija a anotação na fonte.')}</p>
  }
  const { summary, context, evidence, findings } = report
  const options = model.floors.flatMap((f) => [
    ...(f.stair ? [{ key: f.name + '.' + f.stair.id, element: 'stair' }] : []),
    ...f.rooms
      .filter((r) => r.kind === 'room')
      .map((r) => ({ key: f.name + '.' + r.name, element: 'room' })),
    ...f.walls.flatMap((w) =>
      w.openings
        .filter((o) => o.kind === 'door')
        .map((o) => ({ key: f.name + '.' + o.id, element: 'door' })),
    ),
  ])
  const selected = options.find((o) => o.key === target) ?? options[0]
  const record = evidence.find((r) => r.target === selected?.key)
  function write(value: Parameters<typeof evidenceEdit>[1]) {
    try {
      const edit = evidenceEdit(source, value)
      if (
        new TextEncoder().encode(source.slice(0, edit.start) + edit.text + source.slice(edit.end))
          .length > 262144
      )
        throw Error('Source exceeds 256 KiB.')
      commit(source, [edit])
    } catch (e) {
      setError(String(e))
    }
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!selected) return
    const data = new FormData(e.currentTarget)
    const base = { target: selected.key, reference: String(data.get('reference') ?? '') }
    const fields: Record<string, string | number | boolean> = {}
    for (const [key, value] of data.entries()) {
      if (!value || key === 'reference') continue
      fields[key] = key.endsWith('Mm')
        ? Number(value)
        : value === 'yes'
          ? true
          : value === 'no'
            ? false
            : String(value)
    }
    // evidenceEdit validates all fields before modifying the document.
    write({ ...base, ...fields } as PTRecord)
  }
  async function download(html = false) {
    try {
      const result = await portugalReport(source, compile)
      const link = document.createElement('a')
      link.href = URL.createObjectURL(
        new Blob([html ? portugalHTML(result) : JSON.stringify(result, null, 2)], {
          type: html ? 'text/html;charset=utf-8' : 'application/json',
        }),
      )
      link.download = model.building + (html ? '.pt.html' : '.pt.json')
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    } catch (e) {
      setError(String(e))
    }
  }
  const ordered = (['fail', 'missing', 'pass', 'review'] as const).flatMap((status) =>
    findings.filter((f) => f.status === status),
  )
  function card(f: Finding) {
    const locate = options.some((o) => o.key === f.target)
    return (
      <article className={'finding ' + f.status} key={f.target + f.check}>
        <div>
          <strong>{findingCheck(f.check)}</strong>
          <b>{labels[f.status]}</b>
        </div>
        {locate ? (
          <button
            className="locatePT"
            title={t('Locate in model', 'Localizar no modelo')}
            onClick={() => {
              setTarget(f.target)
              focus(f.target)
            }}
          >
            {f.target}
          </button>
        ) : (
          <small>{f.target}</small>
        )}
        {f.clearMm !== undefined && (
          <div className="measure">
            {f.clearMm} mm <span>/ {f.minimumMm} mm min.</span>
          </div>
        )}
        <p>{findingReason(f.reason)}</p>
        <small>
          {f.clause}
          {f.reference ? ' · ' + f.reference : ''}
        </small>
        {f.proposal && (
          <button className="primary" onClick={() => preview(f.proposal!)}>
            {t('Preview correction', 'Pré-visualizar correção')}
          </button>
        )}
      </article>
    )
  }
  return (
    <div className="ptPanel">
      <Licensing key={source} source={source} compile={compile} commit={commit} />
      <div>
        <strong>{t('Portugal · Accessibility', 'Portugal · Acessibilidade')}</strong>
        <p>{t('New dwellings · National pilot', 'Habitações novas · Piloto nacional')}</p>
      </div>
      <div className="ptSummary">
        {(['pass', 'fail', 'missing', 'review'] as const).map((s) => (
          <div key={s} className={s}>
            <b>{summary[s]}</b>
            {labels[s]}
          </div>
        ))}
      </div>
      <p>
        {t(
          'Checks use declared measurements and deductions. A qualified designer must verify scope and evidence. No permit decision.',
          'As verificações usam medições e deduções declaradas. Um técnico habilitado deve confirmar o âmbito e a evidência. Não há decisão de licenciamento.',
        )}
      </p>
      <button className="primary" onClick={() => download(true)}>
        Relatório PT
      </button>
      <button onClick={() => download()}>{t('Export JSON report', 'Exportar relatório JSON')}</button>
      <details open={!context}>
        <summary>{context?.municipality || t('Project scope', 'Âmbito do projeto')}</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const d = new FormData(e.currentTarget)
            write({
              country: 'PT',
              scope: String(d.get('scope')),
              municipality: String(d.get('municipality')).trim(),
            })
          }}
        >
          <label>
            {t('Portugal · Municipality', 'Portugal · Município')}
            <input
              name="municipality"
              defaultValue={context?.municipality}
              placeholder={t('Municipality', 'Município')}
            />
          </label>
          <label>
            {t('Work type', 'Tipo de obra')}
            <select
              name="scope"
              defaultValue={
                context?.scope === 'new-dwelling' && context.country === 'PT'
                  ? 'new-dwelling'
                  : 'other'
              }
            >
              <option value="other">{t('Other / uncertain', 'Outro / incerto')}</option>
              <option value="new-dwelling">{t('New dwelling', 'Habitação nova')}</option>
            </select>
          </label>
          <button>{t('Save scope', 'Guardar âmbito')}</button>
        </form>
      </details>
      {selected && (
        <details>
          <summary>{t('Element evidence', 'Evidência do elemento')}</summary>
          <form key={selected.key} onSubmit={save}>
            <label>
              {t('Element', 'Elemento')}
              <select
                aria-label={t('Evidence target', 'Alvo da evidência')}
                value={selected.key}
                onChange={(e) => setTarget(e.target.value)}
              >
                {options.map((o) => (
                  <option key={o.key}>{o.key}</option>
                ))}
              </select>
            </label>
            <EvidenceFields element={selected.element} record={record} />
            <label>
              {t('Detail reference', 'Referência de pormenor')}
              <input name="reference" defaultValue={record?.reference} />
            </label>
            <button>{t('Save evidence', 'Guardar evidência')}</button>
          </form>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      <a href={portugalPack.source} target="_blank" rel="noreferrer">
        {t('DL 163/2006 · Annex ↗', 'DL 163/2006 · Anexo ↗')}
      </a>
      <small>
        {t('Checked', 'Verificado')} {portugalPack.checkedOn} · {t('Pack', 'Pacote')} {portugalPack.version}
      </small>
      {ordered.map(card)}
    </div>
  )
}
function EvidenceFields({ element, record }: { element: string; record: PTRecord | undefined }) {
  const [kind, setKind] = useState<string>(record?.kind ?? 'review')
  const known: Record<string, unknown> = record ?? {}
  function number(name: string, label: string) {
    return (
      <label key={name}>
        {label} (mm)
        <input type="number" min="0" name={name} defaultValue={String(known[name] ?? '')} />
      </label>
    )
  }
  function question(name: string, label: string) {
    return (
      <label>
        {label}
        <select
          name={name}
          defaultValue={known[name] === undefined ? '' : known[name] ? 'yes' : 'no'}
        >
          <option value="">{t('Unknown', 'Desconhecido')}</option>
          <option value="yes">{t('Yes', 'Sim')}</option>
          <option value="no">{t('No', 'Não')}</option>
        </select>
      </label>
    )
  }
  return (
    <>
      <label>
        {t('Use', 'Uso')}
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="review">{t('Professional review', 'Revisão profissional')}</option>
          {element === 'room' ? (
            <>
              <option value="entrance">{t('Dwelling entrance', 'Entrada da habitação')}</option>
              <option value="kitchen">{t('Kitchen', 'Cozinha')}</option>
              <option value="corridor">{t('Corridor segment', 'Troço de corredor')}</option>
            </>
          ) : element === 'stair' ? (
            <option value="stair">{t('Internal stair', 'Escada interior')}</option>
          ) : (
            <option value="single-door">{t('Single-leaf door', 'Porta de uma folha')}</option>
          )}
        </select>
      </label>
      {kind === 'corridor' && (
        <>
          <label>
            {t('Width measured along', 'Largura medida ao longo de')}
            <select
              name="across"
              defaultValue={record?.kind === 'corridor' ? record.across : 'width'}
            >
              <option value="width">{t('X axis', 'Eixo X')}</option>
              <option value="depth">{t('Y axis', 'Eixo Y')}</option>
            </select>
          </label>
          {question('lateralDoors', t('Lateral room doors', 'Portas laterais de compartimento'))}
        </>
      )}
      {kind === 'single-door' && (
        <p>
          {t(
            'For hinged or pivot doors measure clear passage at 90°. Include the leaf and opposite stop.',
            'Em portas de batente ou pivot, meça a passagem livre a 90°. Inclua a folha e o batente oposto.',
          )}
        </p>
      )}
      {kind === 'stair' && (
        <>
          {question('habitable', t('Serves habitable rooms?', 'Serve compartimentos habitáveis?'))}
          {question('alternative', t('Alternative ramp or mechanical lift?', 'Rampa ou meio mecânico alternativo?'))}
          <p>
            {t(
              'Measure the narrowest landing and intermediate platform. Measure depths along travel.',
              'Meça o patamar e a plataforma intermédia mais estreitos. Meça as profundidades no sentido do percurso.',
            )}
          </p>
          {number('landingWidthMm', t('Minimum landing width', 'Largura mínima do patamar'))}
          {number('topMm', t('Top landing depth', 'Profundidade do patamar superior'))}
          {number('bottomMm', t('Bottom landing depth', 'Profundidade do patamar inferior'))}
        </>
      )}
      {['stair', 'corridor', 'single-door'].includes(kind) &&
        number(
          'lossMm',
          kind === 'stair'
            ? t('Flight width deduction', 'Dedução da largura do lanço')
            : t('Total width deduction', 'Dedução total da largura'),
        )}
      {kind === 'single-door' && number('headLossMm', t('Total height deduction', 'Dedução total da altura'))}
      {(kind === 'entrance' || kind === 'kitchen') && (
        <>
          <p>
            {t(
              'Measure one unobstructed rectangle for a 360° turn after finishes and fittings. Exclude counter overlap here.',
              'Meça um retângulo livre para uma volta de 360° após acabamentos e equipamentos. Exclua aqui a sobreposição da bancada.',
            )}
          </p>
          {number('clearWidthMm', t('Clear X', 'Livre X'))}
          {number('clearDepthMm', t('Clear Y', 'Livre Y'))}
        </>
      )}
      {kind === 'kitchen' && (
        <>
          {number('gapMm', t('Minimum counter gap to wall or counter', 'Folga mínima da bancada à parede ou bancada'))}
          <p>
            {t(
              'Optional overlap along one axis. Up to 100 mm per side counts with a plinth at least 300 mm high.',
              'Sobreposição opcional num eixo. Até 100 mm por lado conta com um rodapé de pelo menos 300 mm de altura.',
            )}
          </p>
          <label>
            {t('Overlap axis', 'Eixo de sobreposição')}
            <select name="axis" defaultValue={record?.kind === 'kitchen' ? record.axis : ''}>
              <option value="">{t('None specified', 'Nenhum indicado')}</option>
              <option value="x">{t('X axis', 'Eixo X')}</option>
              <option value="y">{t('Y axis', 'Eixo Y')}</option>
            </select>
          </label>
          {number('startMm', t('Overlap at start', 'Sobreposição no início'))}
          {number('endMm', t('Overlap at end', 'Sobreposição no fim'))}
          {number('plinthMm', t('Minimum plinth height', 'Altura mínima do rodapé'))}
        </>
      )}
    </>
  )
}
