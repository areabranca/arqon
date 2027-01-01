import { useState } from 'react'
import { LicensingDialog, type LicensingProps } from './LicensingDialog'
import { readLicensing } from '../sdk/licensing'
import { t } from '../web/locale'
import { licensingDates, reviewed, reform, type Stage } from '../sdk/licensing-dates'

const dr = 'https://diariodarepublica.pt/dr/detalhe/'
const sources = [
  ['DL 108/2026 · art. 12.º', 'decreto-lei/108-2026-1128002421'],
  ['DL 155-B/2026 · art. 2.º', 'decreto-lei/155-b-2026-1153967387'],
  ['Portaria 320/2026/1', 'portaria/320-2026-1153698591'],
  ['Portaria 588/2026/1', 'portaria/588-2026-1207374461'],
] as const
export function Licensing(props: LicensingProps) {
  try {
    return <Review {...props} initial={readLicensing(props.source)} />
  } catch (e) {
    return <p role="alert">Rever a ficha @licensing · {String(e)}</p>
  }
}
function Review({
  initial,
  ...props
}: LicensingProps & { initial: ReturnType<typeof readLicensing> }) {
  const [open, show] = useState(false)
  const [draft, setDraft] = useState(initial)
  const [start, setStart] = useState(initial.start),
    [action, setAction] = useState(initial.action),
    [stage, setStage] = useState<Stage>(initial.stage)
  const status = licensingDates(start, action, stage)
  const notices = {
    missing: t(
      'Enter the start date and the date of the act under review.',
      'Indique o início do procedimento e a data do ato a rever.',
    ),
    invalid: t(
      'The act predates the procedure. Check dates.',
      'O ato é anterior ao procedimento. Confirme as datas.',
    ),
    future: t(
      'Check for changes after the review date.',
      'Confirme alterações posteriores à data de revisão.',
    ),
    boundary: t(
      'Procedure started on the transition date. Verify the applicable regime.',
      'Início no dia da transição. Confirmar o regime aplicável.',
    ),
    stage: t(
      'Verify the documented stage on 1 October 2026.',
      'Confirme a fase documentada em 1 de outubro de 2026.',
    ),
    prior: t(
      'Review the prior regime and any applicable transitional provisions.',
      'Consultar o regime anterior e as disposições transitórias aplicáveis.',
    ),
    original: t(
      'Review the original Portaria 320/2026/1 for this act.',
      'Consultar a versão inicial da Portaria 320/2026/1 para este ato.',
    ),
    amended: t(
      'Review Portaria 320/2026/1 as amended by Portaria 588/2026/1.',
      'Consultar a Portaria 320/2026/1 com as alterações da Portaria 588/2026/1.',
    ),
  }
  const checks = [
    t(
      'For changed topography or siting, check the georeferenced survey and responsibility statement. Check permeable and sealed areas on the site plan. Annex V, 7–8.',
      'Se a topografia ou implantação mudar, conferir levantamento georreferenciado e termo. Rever áreas permeáveis e impermeabilizadas na implantação. Anexo V, 7 e 8.',
    ),
    t(
      'Confirm the last valid urban planning record or evidence of exemption. RJUE art. 2(r).',
      'Confirmar o último antecedente válido ou a prova de dispensa de título. RJUE, art. 2.º, al. r).',
    ),
    t(
      'For a building licence, verify sections showing existing and proposed grade, adjacent land, floor and threshold levels and parking access. Annex V, 25(b).',
      'Para a licença de edificação, conferir cortes com perfis existente e proposto, arranque dos terrenos vizinhos, pisos, soleira e acessos ao estacionamento. Anexo V, 25, b).',
    ),
    t(
      'Check total cost and noise study. The separate noise study responsibility statement has been removed from 25(i).',
      'Rever estimativa do custo total e estudo de ruído. O n.º 25, i), deixou de pedir o termo específico desse estudo.',
    ),
    t(
      'Check stability and excavation design with the relevant consultants. Separate earth remodelling licences require a works execution design. Annex V, 26 and 32.',
      'Conferir estabilidade, escavação e contenção com as especialidades. Para licença autónoma de remodelação de terrenos, juntar projeto de execução. Anexo V, 26 e 32.',
    ),
    t(
      'Check A4 PDF/A texts. Vector drawings must retain layers, searchable text and measurable units. Check permitted alternatives and qualified signatures.',
      'Conferir peças escritas em PDF/A A4, desenhos vetoriais com camadas, texto pesquisável e escala mensurável, formatos alternativos admitidos e assinaturas qualificadas.',
    ),
    t(
      'Include a dimensioned georeferenced DWG for the site plan. IFC is optional. Verify current forms and responsibility statements. Annexes VI and VII.',
      'Juntar DWG cotado e georreferenciado da implantação. IFC facultativo. Conferir modelos e termos atualizados. Anexos VI e VII.',
    ),
  ]
  return (
    <>
      <button
        className="primary"
        data-open-dossier
        onClick={() => {
          setDraft({ ...draft, start, action, stage })
          show(true)
        }}
      >
        {t('Prepare licensing documents', 'Preparar processo')}
      </button>
      {open && (
        <LicensingDialog
          {...props}
          draft={draft}
          change={setDraft}
          close={() => {
            setStart(draft.start)
            setAction(draft.action)
            setStage(draft.stage)
            show(false)
          }}
        />
      )}
      <details data-licensing>
        <summary>{t('Licensing · Portugal', 'Licenciamento · Portugal')}</summary>
        <div className="licensing-check">
          <small>
            {t('National review', 'Revisão nacional')} · {reviewed} ·{' '}
            {t('Informational only', 'Apoio informativo')}
          </small>
          <label>
            {t('Procedure start', 'Início do procedimento')}
            <input
              type="date"
              name="pt-start"
              value={start}
              onChange={(e) => {
                setStart(e.target.value)
                setStage('unknown')
              }}
            />
          </label>
          {start && start < reform && (
            <label>
              {t('Stage on 1 Oct 2026', 'Fase em 01/10/2026')}
              <select
                name="pt-stage"
                value={stage}
                onChange={(e) => setStage(e.target.value as Stage)}
              >
                <option value="unknown">{t('Unconfirmed', 'Por confirmar')}</option>
                <option value="preliminary">
                  {t('Preliminary review · art. 11', 'Saneamento e apreciação liminar · art. 11.º')}
                </option>
                <option value="later">{t('Beyond this stage', 'Fase já ultrapassada')}</option>
              </select>
            </label>
          )}
          <label>
            {t('Act to review', 'Data do ato a rever')}
            <input
              type="date"
              name="pt-act"
              value={action}
              onChange={(e) => setAction(e.target.value)}
            />
          </label>
          <strong role="status">{notices[status]}</strong>
          <small>
            {t(
              'Check pending acts, municipal rules and constraints separately. No permission to excavate is inferred.',
              'Rever atos pendentes, regulamentação municipal e condicionantes em separado. O estudo não autoriza a escavação.',
            )}
          </small>
          {(status === 'missing' || status === 'amended') && (
            <details key={[start, action, stage].join('/')}>
              <summary>{t('Checklist from 29 Dec 2026', 'Verificações desde 29/12/2026')}</summary>
              <small>
                {t(
                  'Session notes only. Not a complete filing checklist.',
                  'Notas temporárias. Lista parcial para revisão técnica.',
                )}
              </small>
              {checks.map((check, i) => (
                <label key={i}>
                  <input type="checkbox" />
                  {check}
                </label>
              ))}
            </details>
          )}
          {sources.map(([name, url]) => (
            <a href={dr + url} key={url} target="_blank" rel="noreferrer">
              {name} ↗
            </a>
          ))}
        </div>
      </details>
    </>
  )
}
