import { useEffect, useRef, useState } from 'react'
import {
  planDefaults,
  planSource,
  type Drawing,
  type PlanReview,
  type PlanCandidate,
} from '../sdk/cad'
import type { Result } from '../sdk/model'
import { mount } from '../web/view'
import { Viewport } from './Viewport'
import { t } from '../web/locale'

type Compiler = (s: string) => Result
export function ModelPreview({ source, compile }: { source: string; compile: Compiler }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const v = mount(compile, source, { root: host.current!, embedded: true })
    return () => v.dispose()
  }, [source, compile])
  return <Viewport host={host} />
}
function reason(key: string) {
  const pt: Record<string, string> = {
    'four enclosing walls': 'quatro paredes fechadas',
    'closed room layer': 'contorno na camada de compartimentos',
    'parallel pair': 'linhas paralelas',
    'joined through openings': 'troços unidos por vãos',
    'layer + rectangle': 'camada e retângulo',
    'block + footprint': 'bloco e contorno',
    'thin rectangle': 'retângulo estreito',
    'unlabelled rectangle': 'retângulo sem classificação',
    'conflicting labels': 'classificações contraditórias',
    'non-axis or empty line': 'linha oblíqua ou nula',
    'requires closed rectangle': 'requer retângulo fechado',
    'non-rectangular': 'contorno não retangular',
    'conflicting block hints': 'blocos contraditórios',
    'unknown layer': 'camada desconhecida',
    'ambiguous parallels': 'paralelas ambíguas',
    'unpaired line': 'linha sem par',
    'implausible footprint': 'dimensões improváveis',
    'no matching wall': 'sem parede correspondente',
    'ambiguous or overlapping hosts': 'paredes ambíguas ou sobrepostas',
    'half-mm centre line': 'eixo a meio milímetro',
  }
  return t(key, pt[key] ?? key)
}
function measures(c: PlanCandidate) {
  if (c.kind === 'wall')
    return (
      Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1]) +
      ' × ' +
      c.thickness +
      ' mm' +
      (c.required.length ? ' + ' + c.required.join(', ') : '')
    )
  if (c.kind === 'room') return c.size.join(' × ') + ' mm'
  return c.width + ' mm · ' + c.host + ' + ' + c.offset + ' mm'
}
export function Conversion({
  drawing,
  review,
  compile,
  back,
  open,
}: {
  drawing: Drawing
  review: PlanReview
  compile: Compiler
  back: () => void
  open: (s: string) => void
}) {
  const [chosen, set] = useState<string[]>([]),
    [source, show] = useState(''),
    [error, fail] = useState('')
  const [heights, change] = useState<Record<keyof typeof planDefaults, number>>({ ...planDefaults })
  function preview() {
    try {
      const text = planSource(drawing, chosen, heights)
      const r = compile(text)
      if (!r.success) throw Error(r.diagnostics.map((d) => d.message).join(' · '))
      show(text)
    } catch (e) {
      fail(String(e))
    }
  }
  const titles = {
    wall: t('Wall', 'Parede'),
    window: t('Window', 'Janela'),
    door: t('Door', 'Porta'),
    sill: t('Sill', 'Peitoril'),
  }
  const refs = (sources: number[]) =>
    sources.map((i) => '#' + (i + 1) + ' ' + drawing.entities[i]!.layer).join(' · ')
  return (
    <div className="conversion">
      <div className="cad-row">
        <strong>2D → BIM</strong>
        <span>
          {chosen.length} / {review.candidates.length}
        </span>
        <button onClick={back}>{t('Back to DXF', 'Voltar ao DXF')}</button>
      </div>
      <p>
        {t(
          'Visible entities only. Review estimated dimensions in mm. The original drawing stays unchanged.',
          'Apenas entidades visíveis. Confirme as dimensões estimadas em mm. O desenho original mantém-se intacto.',
        )}
      </p>
      <div className="cad-row">
        {(Object.keys(titles) as (keyof typeof titles)[]).map((k) => (
          <label key={k}>
            {titles[k]}{' '}
            <input
              type="number"
              value={heights[k]}
              min={k === 'sill' ? 0 : 1}
              max={30000}
              onChange={(e) => {
                change({ ...heights, [k]: Number(e.target.value) })
                show('')
                fail('')
              }}
            />
          </label>
        ))}
      </div>
      <div className="cad-body">
        {source ? (
          <ModelPreview source={source} compile={compile} />
        ) : (
          <div className="instructions">
            <strong>{t('Review candidates', 'Rever propostas')}</strong>
            <p>
              {t(
                'Select walls with their openings, then preview in 3D.',
                'Selecione as paredes com os respetivos vãos e pré-visualize em 3D.',
              )}
            </p>
            {review.unresolved.map((u, i) => (
              <p key={i}>
                {refs(u.sources)} · {reason(u.reason)}
              </p>
            ))}
          </div>
        )}
        <div className="cad-layers">
          {review.candidates.map((c) => (
            <label key={c.id}>
              <input
                type="checkbox"
                checked={chosen.includes(c.id)}
                onChange={(e) => {
                  set(e.target.checked ? [...chosen, c.id] : chosen.filter((id) => id !== c.id))
                  show('')
                  fail('')
                }}
              />
              <span>
                <b>{c.id}</b> · {c.confidence === 'high' ? t('High', 'Alta') : t('Medium', 'Média')}
                <br />
                {measures(c)}
                <br />
                <small>
                  {refs(c.sources)} · {reason(c.reason)}
                </small>
              </span>
            </label>
          ))}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="cad-row">
        <span>
          {review.unresolved.length} {t('unresolved groups', 'grupos por resolver')}
        </span>
        {source ? (
          <button className="primary" onClick={() => open(source)}>
            {t('Open new .arq draft', 'Abrir novo rascunho .arq')}
          </button>
        ) : (
          <button className="primary" disabled={!chosen.length} onClick={preview}>
            {t('Preview in 3D', 'Pré-visualizar em 3D')}
          </button>
        )}
      </div>
    </div>
  )
}
