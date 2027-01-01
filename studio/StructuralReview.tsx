import { useEffect, useRef, useState } from 'react'
import { compareStructure } from '../sdk/structural-review'
import type { Result } from '../sdk/model'
import { t } from '../web/locale'
type Report = Awaited<ReturnType<typeof compareStructure>>
export function StructuralReview({
  source,
  compile,
  close,
}: {
  source: string
  compile: (s: string) => Result
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const generation = useRef(0)
  const [report, set] = useState<Report>()
  const [error, warn] = useState('')
  useEffect(() => {
    ref.current!.showModal()
  }, [])
  async function pick(file?: File) {
    const id = ++generation.current
    set(undefined)
    warn('')
    if (!file) return
    try {
      if (file.size > 262144 || !file.name.toLowerCase().endsWith('.arq'))
        throw Error('Escolha um .arq até 256 KiB.')
      const result = await compareStructure(await file.text(), source, compile)
      if (id === generation.current) set(result)
    } catch (e) {
      if (id === generation.current) warn(String(e))
    }
  }
  function download(d: Report) {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }),
    )
    link.download = d.building + '-estruturas-' + d.candidateRevision.slice(0, 10) + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }
  return (
    <dialog
      data-structural
      ref={ref}
      onCancel={close}
      aria-labelledby="structure-title"
      style={{ width: 820 }}
    >
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <h2 id="structure-title">
          {t('Structural change review', 'Alterações com impacto nas estruturas')}
        </h2>
        <button onClick={close}>{t('Close', 'Fechar')}</button>
      </div>
      <p>
        Abra no Studio a proposta da moradia. Selecione abaixo o .arq completo da revisão de
        arquitetura fornecida ao engenheiro. Confirme a mesma obra, os eixos, as cotas e os
        identificadores.
      </p>
      <label>
        Revisão de referência ·{' '}
        <input type="file" accept=".arq" onChange={(e) => pick(e.target.files?.[0])} />
      </label>
      <p>
        <strong>Revisão pelo engenheiro necessária.</strong> Esta comparação deteta diferenças
        geométricas. Não verifica capacidade resistente, armaduras, cargas, ligações ou fundações
        reais. Mesmo sem diferenças, é necessário validar a intervenção.
      </p>
      {error && <p role="alert">{error}</p>}
      {report && (
        <>
          <h3>
            {report.building} · {report.differences.length} diferenças
          </h3>
          <p>
            Base {report.baseRevision.slice(0, 12)} → proposta{' '}
            {report.candidateRevision.slice(0, 12)} · {report.units}
          </p>
          {(report.skipped.before.length > 0 || report.skipped.after.length > 0) && (
            <p role="alert">
              Fora da análise de contactos ·{' '}
              {[...new Set([...report.skipped.before, ...report.skipped.after])].join(', ')}
            </p>
          )}
          <button onClick={() => download(report)}>
            Descarregar comparação para o engenheiro · JSON
          </button>
          {report.differences.map((r) => (
            <details
              key={r.kind + r.id}
              style={{ padding: '12px 0', borderBottom: '1px solid var(--line)' }}
            >
              <summary style={{ cursor: 'pointer' }}>
                {r.change} · {r.kind} · <strong>{r.id}</strong>
              </summary>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                {[r.before, r.after].map((v, i) => (
                  <div key={i}>
                    <p>{i ? 'Proposta' : 'Base'}</p>
                    <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                      {v === null ? '—' : JSON.stringify(v, null, 2)}
                    </pre>
                  </div>
                ))}
              </div>
            </details>
          ))}
        </>
      )}
    </dialog>
  )
}
