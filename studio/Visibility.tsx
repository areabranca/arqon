import { useRef } from 'react'
import { disciplineLabel } from './services'
import type { Discipline } from '../sdk/services'
import type { Layers } from '../web/view'
import { t } from '../web/locale'

export function Visibility({
  layers,
  update,
  disciplines,
}: {
  layers: Layers
  update: (l: Layers) => void
  disciplines: Discipline[]
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const hidden = layers.hidden ?? []
  const off = !layers.services
  const count = off ? 0 : disciplines.filter((d) => !hidden.includes(d)).length
  const title = t('Visibility', 'Visibilidade')
  const mode = off
    ? t('Services hidden', 'Instalações ocultas')
    : layers.pointsOnly
      ? t('Points only', 'Só pontos')
      : title
  return (
    <>
      <button className="space-check" aria-label={title} onClick={() => ref.current?.showModal()}>
        {mode} {disciplines.length > 0 && ' · ' + count + '/' + disciplines.length}
      </button>
      <dialog ref={ref} className="visibility-panel" aria-label={title}>
        <header>
          <strong>{title}</strong>
          <button onClick={() => ref.current?.close()}>{t('Done', 'Concluir')}</button>
        </header>
        {(['architecture', 'structure'] as const).map((k) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={layers[k]}
              onChange={() => update({ ...layers, [k]: !layers[k] })}
            />
            {k === 'architecture' ? t('Architecture', 'Arquitetura') : t('Structure', 'Estrutura')}
          </label>
        ))}
        <hr />
        <strong>{t('Services', 'Instalações')}</strong>
        <label>
          <input
            type="checkbox"
            checked={!off && !layers.pointsOnly && layers.tubes !== false}
            onChange={() =>
              update({
                ...layers,
                services: true,
                pointsOnly: false,
                tubes: off || !!layers.pointsOnly || layers.tubes === false,
              })
            }
          />
          {t('Tubes and conduits', 'Tubos e condutas elétricas')}
        </label>
        <section>
          <button
            aria-pressed={!off && !layers.pointsOnly && layers.tubes !== false && !hidden.length}
            onClick={() =>
              update({ ...layers, services: true, pointsOnly: false, tubes: true, hidden: [] })
            }
          >
            {t('Show all', 'Mostrar tudo')}
          </button>
          <button
            aria-pressed={!off && !!layers.pointsOnly}
            onClick={() => update({ ...layers, services: true, pointsOnly: true })}
          >
            {t('Points only', 'Só pontos')}
          </button>
          <button aria-pressed={off} onClick={() => update({ ...layers, services: false })}>
            {t('Hide all', 'Ocultar tudo')}
          </button>
        </section>
        {disciplines.map((d) => (
          <label key={d}>
            <input
              type="checkbox"
              checked={!off && !hidden.includes(d)}
              onChange={() => {
                const next = off
                  ? disciplines.filter((v) => v !== d)
                  : hidden.includes(d)
                    ? hidden.filter((v) => v !== d)
                    : [...hidden, d]
                const none = disciplines.every((v) => next.includes(v))
                update({ ...layers, services: !none, hidden: none ? [] : next })
              }}
            />
            {disciplineLabel(d)}
          </label>
        ))}
        <p>
          {t(
            'Points only hides pipes, ducts, boxes, cables and control links. Quantities stay unchanged.',
            'Só pontos oculta tubos, condutas, caixas, cabos e ligações de comando. As quantidades mantêm-se.',
          )}
        </p>
        <button
          onClick={() =>
            update({ architecture: true, structure: true, services: true, tubes: true })
          }
        >
          {t('Reset visibility', 'Repor visibilidade')}
        </button>
      </dialog>
    </>
  )
}
