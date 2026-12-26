import { useRef, useState } from 'react'
import type { Model } from '../sdk/model.js'
import type { TextEdit } from '../sdk/room-edit.js'
import {
  circuitPack,
  proposeCircuits,
  screenCircuits,
  type CircuitFinding,
  type CircuitUse,
} from '../sdk/circuits.js'
import { locale, t } from '../web/locale'

const left = { textAlign: 'left' } as const
const colors = { fail: '#c0392b', review: '#c98a10', missing: '#6b7f86', pass: '#1f7a5c' }
const order = ['fail', 'review', 'missing', 'pass'] as const

function useLabel(u: CircuitUse) {
  const labels: Record<CircuitUse, string> = {
    lighting: t('Lighting', 'Iluminação'),
    sockets: t('Sockets', 'Tomadas'),
    washing: t('Washing machines', 'Máquinas de lavar e secar'),
    cooking: t('Cooking', 'Fogão, forno e placa'),
    water_heating: t('Water heating', 'Aquecimento de água'),
    climate: t('Heating and cooling', 'Climatização'),
    vehicle: t('Vehicle', 'Veículo elétrico'),
    solar: t('Solar', 'Solar'),
    control: t('Control', 'Automação'),
    shutters: t('Shutters', 'Estores'),
    other: t('Other', 'Outros'),
  }
  return labels[u]
}
function statusLabel(s: CircuitFinding['status']) {
  return {
    pass: t('Pass', 'Conforme'),
    fail: t('Fail', 'Não conforme'),
    missing: t('Missing', 'Em falta'),
    review: t('Review', 'Rever'),
  }[s]
}
/** The SDK explains each finding in English. Studio adds the Portuguese text. */
function reason(f: CircuitFinding) {
  if (locale() !== 'pt') return f.reason
  const ok = f.status === 'pass'
  switch (f.check) {
    case 'points':
      return `O circuito alimenta ${f.value} pontos de utilização. Em regra, o máximo é ${f.limit}.`
    case 'climate_separate':
      return ok
        ? 'A climatização fixa tem circuito próprio.'
        : 'A climatização fixa partilha o circuito com outras utilizações. Precisa de circuitos distintos.'
    case 'climate_count':
      return `O circuito alimenta ${f.value} aparelhos fixos de climatização. O máximo é ${f.limit}.`
    case 'section':
      return f.value === null
        ? `Declare a secção dos condutores. O mínimo para esta utilização é ${f.limit} mm².`
        : f.status === 'review'
          ? `Tomadas num circuito de iluminação de ${f.value} mm² exigem comando próprio e climatização fixa distinta no compartimento.`
          : `Os condutores têm ${f.value} mm². O mínimo para esta utilização é ${f.limit} mm².`
    case 'separate_uses':
      return 'O circuito mistura utilizações. As partes a comandar separadamente exigem circuitos distintos, e é prática corrente separar por utilização.'
    case 'dedicated':
      return 'Várias máquinas partilham um circuito. É prática corrente ter um circuito por máquina. O texto exige dimensionar para a potência total.'
    case 'vehicle_dedicated':
      return ok
        ? 'O carregador de veículo tem circuito dedicado.'
        : 'Cada carregador de veículo elétrico exige um circuito dedicado.'
    case 'vehicle_rcd':
      return f.value === null
        ? 'Declare o diferencial do carregador de veículo. Não pode exceder 30 mA.'
        : `O carregador de veículo tem diferencial de ${f.value} mA. O máximo é 30 mA.`
    case 'rcd':
      return ok
        ? `Tem declarado um diferencial de ${f.value} mA.`
        : 'Não há diferencial declarado. O disjuntor de entrada ou outro dispositivo tem de proteger este circuito.'
    case 'bath_zone':
      return ok
        ? 'O aparelho está fora dos volumes 0, 1 e 2 da banheira ou do duche.'
        : `O aparelho está no volume ${f.value} da banheira ou do duche. Aí não são permitidas tomadas nem interruptores à tensão da rede.`
    case 'bath_equipment':
      return f.status === 'fail'
        ? `Este equipamento não é permitido no volume ${f.value} da banheira ou do duche.`
        : `No volume ${f.value}, use equipamento adequado e um diferencial de 30 mA ou menos.`
    case 'bath_rcd':
      return f.value === null
        ? 'Declare um diferencial de 30 mA ou menos para este circuito da casa de banho.'
        : `O circuito da casa de banho tem diferencial de ${f.value} mA. O máximo é 30 mA.`
    case 'no_circuit':
      return 'O ponto usa eletricidade e não tem circuito.'
    case 'floor_panel':
      return ok
        ? 'O piso tem quadro elétrico próprio.'
        : 'Em regra, cada piso tem o seu quadro. Confirme o motivo para o alimentar a partir de outro piso.'
  }
}

export function Circuits({
  model,
  source,
  disabled,
  commit,
}: {
  model: Model
  source: string
  disabled: boolean
  commit: (source: string, edits: TextEdit[]) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const [passed, setPassed] = useState(false)
  const [error, setError] = useState('')
  const report = open ? screenCircuits(model) : null
  const proposal = open ? proposeCircuits(source, model) : null
  const findings = report?.findings
    .filter((f) => passed || f.status !== 'pass')
    .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status))
  const title = t('Electrical circuits', 'Circuitos elétricos')
  function apply() {
    if (!proposal) return
    try {
      commit(source, proposal.edits)
      setError('')
    } catch (e) {
      setError(String(e))
    }
  }
  const chip = (s: CircuitFinding['status']) => (
    <span
      style={{
        background: colors[s],
        color: 'white',
        borderRadius: 9,
        padding: '2px 8px',
        fontSize: 11,
        whiteSpace: 'nowrap',
      }}
    >
      {statusLabel(s)}
    </span>
  )
  return (
    <>
      <button
        className="space-check"
        disabled={disabled}
        onClick={() => {
          setOpen(true)
          setError('')
          dialog.current?.showModal()
        }}
      >
        {t('Circuits', 'Circuitos')}
      </button>
      <dialog
        className="space-study"
        aria-label={title}
        ref={dialog}
        onClose={() => setOpen(false)}
      >
        {report && proposal && (
          <>
            <div className="tools">
              <h2>{title}</h2>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="checkbox"
                  checked={passed}
                  onChange={(e) => setPassed(e.target.checked)}
                />
                {t('Show passed checks', 'Mostrar verificações conformes')}
              </label>
              <button onClick={() => dialog.current?.close()}>{t('Close', 'Fechar')}</button>
            </div>
            <p>
              {order.map((s) => (
                <span key={s} style={{ marginRight: 14 }}>
                  {chip(s)} {report.summary[s]}
                </span>
              ))}
            </p>
            {proposal.changes.length > 0 && (
              <details open>
                <summary>
                  <b>
                    {t('Suggested separation', 'Separação sugerida')} · {proposal.changes.length}
                  </b>
                </summary>
                <p>
                  {proposal.changes
                    .map((c) => c.element + ': ' + (c.from ?? '—') + ' → ' + c.to)
                    .join(' · ')}
                </p>
                <button onClick={apply}>{t('Apply to the source', 'Aplicar ao código')}</button>{' '}
                <small>{t('You can undo it in the editor.', 'Pode anular no editor.')}</small>
              </details>
            )}
            {error && <p role="alert">{error}</p>}
            <div style={{ overflow: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th style={left}>{t('Circuit', 'Circuito')}</th>
                    <th style={left}>{t('Use', 'Utilização')}</th>
                    <th>{t('Points', 'Pontos')}</th>
                    <th>mm²</th>
                    <th>{t('Breaker', 'Disjuntor')} A</th>
                    <th>{t('RCD', 'Diferencial')} mA</th>
                  </tr>
                </thead>
                <tbody>
                  {report.circuits.map((c) => (
                    <tr key={c.circuit}>
                      <td style={left}>{c.circuit}</td>
                      <td style={left}>{c.uses.map(useLabel).join(', ') || '—'}</td>
                      <td>{c.points}</td>
                      <td>{c.sectionMm2 ?? '—'}</td>
                      <td>{c.breakerA ?? '—'}</td>
                      <td>{c.rcdMa ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <table style={{ marginTop: 24 }}>
                <thead>
                  <tr>
                    <th style={left}>{t('Result', 'Resultado')}</th>
                    <th style={left}>RTIEBT</th>
                    <th style={left}>{t('Where', 'Onde')}</th>
                    <th style={left}>{t('Reason', 'Motivo')}</th>
                  </tr>
                </thead>
                <tbody>
                  {findings!.map((f, i) => (
                    <tr key={i}>
                      <td style={left}>{chip(f.status)}</td>
                      <td style={left}>{f.clause}</td>
                      <td style={left}>{f.target}</td>
                      <td style={{ ...left, whiteSpace: 'normal', minWidth: 220 }}>{reason(f)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              {t(
                'A screen of the declared data against the Portuguese rules for dwellings, checked on ',
                'Verificação dos dados declarados face às regras portuguesas para habitação, consultadas em ',
              )}
              {circuitPack.checkedOn}.{' '}
              <a href={circuitPack.source} target="_blank" rel="noopener noreferrer">
                RTIEBT
              </a>
              .{' '}
              {t(
                'It does not calculate loads, breakers or voltage drop, and does not certify the installation. A qualified professional must design it.',
                'Não calcula cargas, disjuntores nem quedas de tensão e não certifica a instalação. O projeto cabe a um técnico habilitado.',
              )}
            </p>
          </>
        )}
      </dialog>
    </>
  )
}
