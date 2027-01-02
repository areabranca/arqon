import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { designRequest, designPrompt, type DesignProgram, type DesignReply } from '../sdk/design'
import type { ImpactReference } from '../sdk/support-impact'
import type { Model, Result } from '../sdk/model'
import { reviewDesign, type DesignReview, type DesignStudy } from '../sdk/refinement'
import { DesignRefiner, localCodex as local, requestCodex } from './DesignRefiner'
import { DesignBoard, saveDesign, visibleIndices } from './DesignBoard'
import fixture from '../examples/design-program.json'
import demoSource from '../examples/design-house.arq?raw'
import { t } from '../web/locale'
import './design.css'

type Props = {
  source: string
  compile: (s: string) => Result
  close: () => void
  show: (m: Model | null) => void
  ifc: ImpactReference | undefined
}
type Rule = DesignProgram['requirements'][number]
const metric = {
  roomArea: 'Área de divisão · m²',
  openingWidth: 'Largura do vão · m',
  totalArea: 'Área das divisões · m²',
  exists: 'Presença da divisão',
  manual: 'Verificação manual',
}
const blank: DesignProgram = {
  brief: '',
  count: 3,
  requirements: [
    { id: 'Objetivo', label: 'Rever o programa descrito', priority: 'required', metric: 'manual' },
  ],
  budgetEUR: null,
  unitEUR: null,
  fixedEUR: 0,
  costBasis: '',
}
type Mode = 'example' | 'request' | 'codex' | 'import'
export function DesignAssistant({ source, compile, close, show, ifc }: Props) {
  const demo = source === demoSource && !ifc
  const [program, change] = useState<DesignProgram>(() =>
    demo ? (fixture.program as DesignProgram) : blank,
  )
  const [study, set] = useState<{ comparison: DesignReview; record: DesignStudy }>()
  const [refining, refine] = useState(false)
  const [focus, focusOn] = useState('')
  const comparison = study?.comparison
  const [selected, select] = useState(1)
  const [board, view] = useState(false)
  const [previewing, preview] = useState(false)
  const [error, warn] = useState('')
  const [prompt, write] = useState('')
  const [response, answer] = useState('')
  const [busy, working] = useState(false)
  const [origin, mark] = useState('')
  const dialog = useRef<HTMLDialogElement>(null),
    task = useRef<AbortController | null>(null)
  const isExample = demo && JSON.stringify(fixture.program) === JSON.stringify(program)
  const indices = comparison ? visibleIndices(comparison, focus) : []
  function showVersion(id: string) {
    if (!comparison) return
    focusOn(id)
    select(id ? comparison.entries.findIndex((e) => e.id === id) : 1)
    refine(false)
    dialog.current?.scrollTo(0, 0)
  }
  function present(record: DesignStudy, next: DesignReview, origin: string) {
    set({ comparison: next, record })
    select(next.entries.findIndex((e) => e.id === next.selectedId))
    focusOn(next.report.refinements.some((r) => r.id === next.selectedId) ? next.selectedId : '')
    mark(origin)
    refine(false)
    view(true)
    dialog.current?.scrollTo(0, 0)
  }
  function patch(data: Partial<DesignProgram>) {
    change({ ...program, ...data })
    write('')
    answer('')
    warn('')
  }
  function edit(i: number, rule: Rule) {
    patch({ requirements: program.requirements.map((r, j) => (i === j ? rule : r)) })
  }
  async function run(mode: Mode, raw = response, restored?: DesignStudy) {
    task.current?.abort()
    const controller = (task.current = new AbortController())
    const ready = () => !controller.signal.aborted
    working(true)
    warn('')
    try {
      const current = restored ? restored.program : program
      let reply: DesignReply
      if (restored) reply = restored.reply
      else if (mode === 'import') {
        if (raw.length > 1048576) throw Error('Use uma resposta até 1 MiB.')
        reply = JSON.parse(raw)
      } else {
        const request = await designRequest(source, current, compile, ifc)
        if (!ready()) return
        if (mode === 'request') {
          write(designPrompt(request))
          return
        }
        if (mode === 'example' && isExample)
          reply = { requestId: request.requestId, options: fixture.options }
        else if (mode === 'codex' && local) {
          reply = await requestCodex(request, error, controller.signal)
          if (ready()) answer(JSON.stringify(reply, null, 2))
        } else throw Error('Gerador indisponível.')
      }
      const record: DesignStudy = restored ?? {
        format: 'arqon.design-study.v1',
        program: current,
        reply,
      }
      const next = await reviewDesign(source, record, compile, ifc)
      if (ready()) {
        if (restored) {
          change(current)
          answer(JSON.stringify(reply, null, 2))
          write('')
        }
        present(
          record,
          next,
          restored
            ? 'Estudo revalidado'
            : mode === 'example'
              ? 'Exemplo fictício'
              : mode === 'codex'
                ? 'Codex CLI'
                : 'Resposta importada',
        )
      }
    } catch (e) {
      if (ready())
        warn(
          e instanceof SyntaxError
            ? 'JSON inválido. Cole apenas o objeto devolvido pelo Codex.'
            : String(e),
        )
    } finally {
      if (ready()) working(false)
    }
  }
  useLayoutEffect(() => {
    dialog.current!.showModal()
    if (demo) void run('example')
    return () => {
      task.current?.abort()
      show(null)
    }
  }, [])
  function cancel() {
    task.current?.abort()
    working(false)
  }
  async function file(f: File, brief = false) {
    try {
      if (f.size > (brief ? 4194304 : 1048576)) throw Error('Ficheiro demasiado grande.')
      const raw = await f.text()
      if (brief) {
        const b = JSON.parse(raw)
        if (b?.format === 'arqon.design-study.v1') return await run('import', '', b)
        if (b?.format !== 'arqon.briefing.v1' || !Array.isArray(b.requirements))
          throw Error('Escolha um briefing ou estudo de alternativas do Arqon.')
        const next = { ...program, requirements: b.requirements, quality: b.quality }
        await designRequest(
          source,
          { ...next, brief: next.brief || 'Importar requisitos' },
          compile,
          ifc,
        )
        patch(next)
      } else {
        answer(raw)
        await run('import', raw)
      }
    } catch (e) {
      warn(String(e))
    }
  }
  function inspect(i: number) {
    dialog.current?.close()
    preview(true)
    select(i)
    show(comparison!.entries[i]!.model)
  }
  function back() {
    show(null)
    preview(false)
    dialog.current!.showModal()
  }
  const level = useMemo(() => compile(source), [compile, source])
  const { rooms, openings } = useMemo(() => {
    const floors = level.success ? level.model.floors : []
    return {
      rooms: floors.flatMap((f) =>
        f.rooms.filter((r) => r.kind === 'room').map((r) => f.name + '.' + r.name),
      ),
      openings: floors.flatMap((f) =>
        f.walls.flatMap((w) => w.openings.map((o) => f.name + '.' + o.id)),
      ),
    }
  }, [level])
  return (
    <>
      {previewing && comparison && (
        <div className="design-dock">
          {indices.map((i) => {
            const o = comparison.entries[i]!
            return (
              <button
                key={o.id}
                aria-pressed={i === selected}
                title={o.label}
                onClick={() => inspect(i)}
              >
                {o.id === 'base' ? 'Base' : o.id}
              </button>
            )
          })}
          <button data-design-back onClick={back}>
            Voltar à comparação
          </button>
        </div>
      )}
      <dialog ref={dialog} data-design onCancel={close} aria-labelledby="design-heading">
        <div className="design-bar">
          <h2 id="design-heading">
            {t('Architectural design assistant', 'Assistente de arquitetura')}
          </h2>
          {comparison && !refining && (
            <button
              data-design-toggle
              disabled={busy}
              onClick={() => {
                if (!board) {
                  change(comparison.report.program)
                  warn('')
                  write('')
                  answer('')
                }
                view(!board)
                dialog.current?.scrollTo(0, 0)
              }}
            >
              {board ? 'Editar programa' : 'Voltar à comparação'}
            </button>
          )}
          <button data-design-close onClick={close}>
            {t('Close', 'Fechar')}
          </button>
        </div>
        {ifc && (
          <p className="design-fine">
            IFC · {ifc.reference.digest.slice(0, 12)} · alinhamento e associações de cálculo comuns
            a todas as propostas.
          </p>
        )}
        {refining && study && comparison ? (
          <DesignRefiner
            review={comparison}
            record={study.record}
            reuse={showVersion}
            selected={selected}
            demo={
              isExample &&
              JSON.stringify(study.record.reply.options) === JSON.stringify(fixture.options)
            }
            back={() => {
              refine(false)
              dialog.current?.scrollTo(0, 0)
            }}
            compare={async (record, origin, signal) => {
              const next = await reviewDesign(source, record, compile, ifc)
              if (!signal.aborted) present(record, next, origin)
            }}
          />
        ) : board && comparison && study ? (
          <>
            <small className="design-origin">
              {origin} · {program.count} alternativas
              {comparison.report.refinements.length > 0
                ? ' · ' +
                  comparison.report.refinements.length +
                  (comparison.report.refinements.length === 1 ? ' refinamento' : ' refinamentos')
                : ''}{' '}
              para revisão
            </small>
            <DesignBoard
              data={comparison}
              record={study.record}
              indices={indices}
              focus={focus}
              switchTo={showVersion}
              refine={() => {
                refine(true)
                dialog.current?.scrollTo(0, 0)
              }}
              selected={selected}
              select={select}
              preview={() => inspect(selected)}
            />
          </>
        ) : (
          <>
            <p>
              Trabalhe a partir da revisão aberta. O Arqon recompila as alternativas e verifica o
              programa, a implantação, o custo e os apoios.
            </p>
            {!!comparison?.report.refinements.length && (
              <p className="design-warning">
                Uma nova comparação substitui o estudo atual. Para manter o histórico, descarregue o
                estudo antes de gerar outras alternativas. Pode voltar à comparação para descartar
                as alterações ao programa.
              </p>
            )}
            <fieldset disabled={busy}>
              <div className="design-setup">
                <div>
                  <label>
                    Objetivo do estudo
                    <textarea
                      data-design-brief
                      maxLength={4000}
                      value={program.brief}
                      placeholder="Descreva as necessidades do cliente, prioridades e compromissos a explorar."
                      onChange={(e) => patch({ brief: e.target.value })}
                    />
                  </label>
                  <div className="design-prices">
                    <label>
                      Alternativas
                      <select
                        data-design-count
                        value={program.count}
                        onChange={(e) => patch({ count: Number(e.target.value) })}
                      >
                        {[2, 3, 4].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                    {(['budgetEUR', 'unitEUR', 'fixedEUR'] as const).map((field, i) => (
                      <label key={field}>
                        {['Orçamento €', 'Preço €/m²', 'Outros custos €'][i]}
                        <input
                          data-design-price={field}
                          type="number"
                          min={0}
                          step="any"
                          value={program[field] ?? ''}
                          placeholder="Por indicar"
                          onChange={(e) =>
                            patch({
                              [field]: e.target.value
                                ? Number(e.target.value)
                                : field === 'fixedEUR'
                                  ? 0
                                  : null,
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <label>
                    Fonte, data e âmbito do preço
                    <input
                      maxLength={500}
                      value={program.costBasis}
                      onChange={(e) => patch({ costBasis: e.target.value })}
                      placeholder="Indique o que está incluído e o regime de IVA"
                    />
                  </label>
                </div>
                <div className="design-context">
                  <h3>Dados da revisão</h3>
                  {level.success && (
                    <>
                      <p>
                        {level.model.building} · {level.model.floors.length} piso(s)
                      </p>
                      <p>
                        {level.model.routingMm?.terrain
                          ? 'Superfície existente'
                          : 'Sem superfície de terreno'}
                      </p>
                      <p>
                        {/\/\/\s*@parcel\b/.test(source) ? 'Parcela declarada' : 'Sem parcela'} ·{' '}
                        {/\/\/\s*@pdm\b/.test(source) ? 'PDM declarado' : 'sem PDM'}
                      </p>
                      <p>
                        {
                          level.model.floors
                            .flatMap((f) => f.members ?? [])
                            .filter((m) => ['column', 'beam'].includes(m.kind)).length
                        }{' '}
                        pilares e vigas no .arq
                      </p>
                    </>
                  )}
                  {!ifc && (
                    <small>
                      Para juntar o IFC, inicie o estudo em IA → IFC · Coordenação estrutural.
                    </small>
                  )}
                  <label>
                    Importar briefing ou retomar estudo
                    <input
                      data-design-program
                      type="file"
                      accept=".json"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) void file(f, true)
                        e.target.value = ''
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="design-bar">
                <h3>Requisitos do cliente</h3>
                <button
                  disabled={program.requirements.length >= 100}
                  onClick={() => {
                    let i = 1
                    while (program.requirements.some((r) => r.id === 'R' + i)) i++
                    patch({
                      requirements: [
                        ...program.requirements,
                        {
                          id: 'R' + i,
                          label: '',
                          metric: 'roomArea',
                          target: rooms[0] ?? '',
                          min: 1,
                          priority: 'required',
                        },
                      ],
                    })
                  }}
                >
                  + Requisito
                </button>
              </div>
              <datalist id="design-rooms">
                {rooms.map((target) => (
                  <option key={target}>{target}</option>
                ))}
              </datalist>
              <datalist id="design-openings">
                {openings.map((target) => (
                  <option key={target}>{target}</option>
                ))}
              </datalist>
              {program.requirements.map((r, i) => {
                const numeric = !['exists', 'manual'].includes(r.metric)
                return (
                  <div key={r.id} className="design-rule">
                    <input
                      aria-label="Descrição"
                      maxLength={200}
                      value={r.label}
                      placeholder="Descrição"
                      onChange={(e) => edit(i, { ...r, label: e.target.value })}
                    />
                    <select
                      aria-label="Medição"
                      value={r.metric}
                      onChange={(e) => {
                        const m = e.target.value as Rule['metric']
                        const targets = m === 'openingWidth' ? openings : rooms
                        edit(i, {
                          id: r.id,
                          label: r.label,
                          priority: r.priority,
                          metric: m,
                          ...(!['manual', 'totalArea'].includes(m)
                            ? {
                                target:
                                  r.target && targets.includes(r.target)
                                    ? r.target
                                    : (targets[0] ?? ''),
                              }
                            : {}),
                          ...(!['manual', 'exists'].includes(m) ? { min: r.min ?? 1 } : {}),
                        })
                      }}
                    >
                      {Object.entries(metric).map(([v, n]) => (
                        <option key={v} value={v}>
                          {n}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label="Elemento"
                      disabled={['manual', 'totalArea'].includes(r.metric)}
                      value={r.target ?? ''}
                      placeholder="Piso.Elemento"
                      list={r.metric === 'openingWidth' ? 'design-openings' : 'design-rooms'}
                      onChange={(e) => edit(i, { ...r, target: e.target.value })}
                    />
                    {(['min', 'max'] as const).map((k) => (
                      <input
                        aria-label={k === 'min' ? 'Mínimo' : 'Máximo'}
                        key={k}
                        type="number"
                        step="any"
                        min={0}
                        disabled={!numeric}
                        placeholder={k === 'min' ? 'Mín.' : 'Máx.'}
                        value={r[k] ?? ''}
                        onChange={(e) => {
                          const next = { ...r }
                          if (e.target.value) next[k] = Number(e.target.value)
                          else delete next[k]
                          edit(i, next)
                        }}
                      />
                    ))}
                    <select
                      aria-label="Prioridade"
                      value={r.priority}
                      onChange={(e) =>
                        edit(i, { ...r, priority: e.target.value as Rule['priority'] })
                      }
                    >
                      <option value="required">Obrigatório</option>
                      <option value="preference">Preferência</option>
                    </select>
                    <button
                      aria-label={'Remover ' + r.id}
                      disabled={program.requirements.length === 1}
                      onClick={() =>
                        patch({ requirements: program.requirements.filter((_, j) => i !== j) })
                      }
                    >
                      ×
                    </button>
                  </div>
                )
              })}
              <hr />
              <p className="design-fine">
                O pedido inclui a fonte .arq completa, os requisitos e as medições
                {ifc ? ', incluindo limites e identificadores de até 150 elementos IFC' : ''}.
                {local &&
                  ' A geração direta inclui os critérios de projeto ativos da Areabranca, se instalados.'}{' '}
                Confirme a autorização para partilhar estes dados com o Codex. As decisões ficam com
                a equipa.
              </p>
              <div className="design-bar">
                {local && (
                  <button
                    data-design-generate
                    className="design-primary"
                    onClick={() => run('codex')}
                  >
                    {error ? 'Tentar de novo com Codex' : 'Gerar com Codex'}
                  </button>
                )}
                <button data-design-prompt onClick={() => run('request')}>
                  Preparar pedido para o Codex
                </button>
                {isExample && <button onClick={() => run('example')}>Comparar exemplo</button>}
              </div>
              {!local && (
                <p>
                  Copie o pedido para o Codex e importe a resposta JSON abaixo. Para gerar
                  diretamente com o CLI, inicie o Studio com <code>npm run studio:codex</code>.
                </p>
              )}
              {prompt && (
                <div>
                  <textarea
                    data-design-text
                    aria-label="Pedido para o Codex"
                    value={prompt}
                    readOnly
                    onFocus={(e) => e.target.select()}
                  />
                  <button onClick={() => saveDesign('Pedido-Codex.txt', prompt)}>
                    Descarregar pedido
                  </button>
                </div>
              )}
              <label>
                Resposta do Codex
                <textarea
                  data-design-response
                  value={response}
                  placeholder="Cole aqui o JSON das alternativas"
                  onChange={(e) => answer(e.target.value)}
                />
              </label>
              <div className="design-bar">
                <input
                  data-design-file
                  aria-label="Importar resposta"
                  type="file"
                  accept=".json"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void file(f)
                    e.target.value = ''
                  }}
                />
                <button data-design-compare disabled={!response} onClick={() => run('import')}>
                  Validar e comparar
                </button>
              </div>
            </fieldset>
            {busy && (
              <p role="status">
                A preparar e verificar as alternativas… <button onClick={cancel}>Cancelar</button>
              </p>
            )}
            {error && (
              <p role="alert" className="design-warning">
                {error}
              </p>
            )}
          </>
        )}
      </dialog>
    </>
  )
}
