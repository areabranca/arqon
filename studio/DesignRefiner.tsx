import { useLayoutEffect, useRef, useState } from 'react'
import { designPrompt, type DesignReply } from '../sdk/design'
import type { DesignReview, DesignStudy } from '../sdk/refinement'
import examples from '../examples/design-refinements.json'
import { saveDesign } from './DesignBoard'

export const localCodex = import.meta.env.DEV && import.meta.env.MODE === 'codex'
export async function requestCodex(
  request: Parameters<typeof designPrompt>[0],
  feedback: string,
  signal: AbortSignal,
): Promise<DesignReply> {
  if (!localCodex) throw Error('Use o Studio local para gerar com Codex.')
  const res = await fetch('/__arqon/design', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Arqon-Action': 'generate' },
    body: JSON.stringify({ request, feedback }),
    signal,
  })
  const data = await res.json()
  if (!res.ok) throw Error(data.error ?? 'Erro do serviço local.')
  return data
}

type Props = {
  review: DesignReview
  record: DesignStudy
  selected: number
  demo: boolean
  reuse: (id: string) => void
  back: () => void
  compare: (study: DesignStudy, origin: string, signal: AbortSignal) => Promise<void>
}

export function DesignRefiner({ review, record, selected, demo, back, compare, reuse }: Props) {
  const row = review.report.options[selected]!
  const parentId = row.id
  const step = review.report.refinements.find((r) => r.id === parentId)
  const sample = demo
    ? examples.find(
        (e) =>
          !review.report.refinements.some(
            (r) => r.parentId === parentId && r.instruction === e.instruction,
          ) &&
          (step
            ? e.parentId === 'R1' &&
              step.parentId === 'B' &&
              step.instruction === examples[0]!.instruction
            : e.parentId === parentId),
      )
    : undefined
  const [instruction, edit] = useState(sample?.instruction ?? '')
  const previous = review.report.refinements.filter(
    (r) => r.parentId === parentId && r.parentRevision === row.revision,
  )
  const matches = previous.filter((r) => r.instruction.trim() === instruction.trim())
  const [prompt, write] = useState('')
  const [response, answer] = useState('')
  const [error, warn] = useState('')
  const [busy, working] = useState(false)
  const task = useRef<AbortController | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    field.current?.focus()
    return () => task.current?.abort()
  }, [])
  function cancel() {
    task.current?.abort()
    working(false)
  }
  async function run(mode: 'sample' | 'request' | 'codex' | 'import', file?: File) {
    task.current?.abort()
    const { signal } = (task.current = new AbortController())
    working(true)
    warn('')
    try {
      const goal = { parentId, instruction }
      const request = await review.prepareRefinement(goal)
      if (signal.aborted) return
      if (mode === 'request') {
        write(designPrompt(request))
        return
      }
      let reply: DesignReply
      if (mode === 'sample' && sample && instruction === sample.instruction)
        reply = { requestId: request.requestId, options: [sample.option] }
      else if (mode === 'codex') {
        reply = await requestCodex(request, error, signal)
        if (!signal.aborted) answer(JSON.stringify(reply, null, 2))
      } else if (mode === 'import') {
        if (file && file.size > 1048576) throw Error('Use uma resposta até 1 MiB.')
        const raw = file ? await file.text() : response
        if (raw.length > 1048576) throw Error('Use uma resposta até 1 MiB.')
        if (!signal.aborted) answer(raw)
        reply = JSON.parse(raw)
      } else throw Error('Escolha uma resposta para o pedido atual.')
      if (signal.aborted) return
      const refinements = [...(record.refinements ?? []), { ...goal, reply }]
      await compare(
        { ...record, refinements, selectedId: request.id },
        mode === 'sample'
          ? 'Exemplo fictício'
          : mode === 'codex'
            ? 'Codex CLI'
            : 'Resposta importada',
        signal,
      )
    } catch (e) {
      if (!signal.aborted)
        warn(
          e instanceof SyntaxError ? 'JSON inválido. Use apenas o objeto da resposta.' : String(e),
        )
    } finally {
      if (!signal.aborted) working(false)
    }
  }
  const ready = !!instruction.trim()
  return (
    <div className="design-refiner">
      <div className="design-bar">
        <h3>
          Refinar {parentId} · {row.label}
        </h3>
        <button data-design-cancel-refine onClick={back}>
          Voltar à comparação
        </button>
      </div>
      <div className="design-setup">
        <fieldset disabled={busy}>
          <label>
            O que quer alterar nesta versão?
            <textarea
              ref={field}
              data-design-instruction
              rows={4}
              maxLength={2000}
              value={instruction}
              placeholder="Ex. Aumenta a cozinha para 16 m² sem deslocar os pilares. Mantém a janela da sala e procura ficar dentro do orçamento."
              onChange={(e) => {
                edit(e.target.value)
                write('')
                answer('')
                warn('')
              }}
            />
          </label>
          {previous.length > 0 && (!ready || matches.length > 0) && (
            <div className="design-reuse">
              <strong>
                {ready
                  ? 'Já fez este pedido nesta versão.'
                  : 'Já existem propostas para esta versão.'}
              </strong>{' '}
              Abra uma proposta do histórico sem gastar créditos de IA.
              <div className="design-bar">
                {(ready ? matches : previous).map((r) => (
                  <button
                    type="button"
                    key={r.id}
                    title={r.instruction}
                    className="design-primary"
                    data-design-reuse={r.id}
                    onClick={() => reuse(r.id)}
                  >
                    Abrir {r.id} · {review.entries.find((e) => e.id === r.id)?.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="design-fine">
            O pedido inclui a fonte completa de {parentId}, o programa, os pedidos anteriores deste
            percurso, as medições e os dados de coordenação.
            {localCodex &&
              ' A geração direta inclui os critérios de projeto ativos da Areabranca, se instalados.'}{' '}
            Confirme se pode partilhá-los com o Codex.
          </p>
          <div className="design-bar">
            {localCodex && (
              <button
                data-design-refine-generate
                disabled={!ready}
                className={matches.length ? '' : 'design-primary'}
                onClick={() => run('codex')}
              >
                {error
                  ? 'Tentar de novo com Codex'
                  : matches.length
                    ? 'Pedir outra solução ao Codex'
                    : 'Gerar refinamento com Codex'}
              </button>
            )}
            <button data-design-refine-prompt disabled={!ready} onClick={() => run('request')}>
              Preparar pedido para o Codex
            </button>
            {sample &&
              (instruction === sample.instruction ? (
                <button
                  data-design-refine-example
                  className={localCodex ? '' : 'design-primary'}
                  onClick={() => run('sample')}
                >
                  Experimentar exemplo local
                </button>
              ) : (
                <button
                  onClick={() => {
                    edit(sample.instruction)
                    write('')
                    answer('')
                    warn('')
                  }}
                >
                  Repor pedido de exemplo
                </button>
              ))}
          </div>
          {prompt && (
            <>
              <textarea
                data-design-refine-text
                aria-label="Pedido de refinamento"
                value={prompt}
                readOnly
                onFocus={(e) => e.target.select()}
              />
              <button onClick={() => saveDesign('Pedido-' + parentId + '.txt', prompt)}>
                Descarregar pedido
              </button>
            </>
          )}
          <hr />
          <p>
            Para trabalhar por ficheiro, entregue o pedido preparado ao Codex e importe a resposta
            JSON.{' '}
            {!localCodex && (
              <>
                Para geração direta, use <code>npm run studio:codex</code>.
              </>
            )}
          </p>
          <label>
            Resposta do Codex
            <textarea
              data-design-refine-response
              value={response}
              placeholder="Cole aqui a proposta em JSON"
              onChange={(e) => answer(e.target.value)}
            />
          </label>
          <div className="design-bar">
            <input
              type="file"
              accept=".json"
              data-design-refine-file
              aria-label="Importar refinamento"
              disabled={!ready}
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void run('import', f)
                e.target.value = ''
              }}
            />
            <button
              data-design-refine-compare
              disabled={!ready || !response.trim()}
              onClick={() => run('import')}
            >
              Validar e comparar
            </button>
          </div>
        </fieldset>
        <div className="design-context">
          <small className="design-origin">Ponto de partida · {row.revision.slice(0, 10)}</small>
          {step && <p>Pedido anterior · {step.instruction}</p>}
          <p>{record.program.brief}</p>
          <h4>Critérios mantidos</h4>
          {row.brief.checks.map((q) => (
            <p key={q.id}>
              {q.label}
              {q.priority === 'preference' ? ' · preferência' : ''}
            </p>
          ))}
          {row.budget.limitEUR !== null && (
            <p>Orçamento · {row.budget.limitEUR.toLocaleString('pt-PT')} €</p>
          )}
          {row.budget.estimateEUR !== null && (
            <p>Estimativa · {row.budget.estimateEUR.toLocaleString('pt-PT')} €</p>
          )}
          {row.conflicts.length > 0 && (
            <p className="design-warning">{row.conflicts.join(' · ')}</p>
          )}
          <p className="design-fine">
            Os requisitos e o orçamento de referência mantêm-se para medir o impacto. A nova versão
            será um rascunho independente.
          </p>
        </div>
      </div>
      {busy && (
        <p role="status">
          A preparar o refinamento… <button onClick={cancel}>Cancelar</button>
        </p>
      )}
      {error && (
        <p role="alert" className="design-warning">
          {error}
        </p>
      )}
    </div>
  )
}
