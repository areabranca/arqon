import { Layers3 } from 'lucide-react'
import { useState } from 'react'
import { disciplineLabel } from './services'
import type { Discipline } from '../sdk/services'
import type { Layers } from '../web/view'
import { t } from '../web/locale'

export function Visibility({
  drawing, layers,
  update,
  disciplines,
}: {
  drawing:()=>string|undefined
  layers: Layers
  update: (l: Layers) => void
  disciplines: Discipline[]
}) {
  const [open, toggle] = useState(false)
  const [name, rename] = useState('')
  const [warning, warn] = useState('')
  const storage = 'arqon.layer.settings.1'
  const [presets, set] = useState<{ name: string; layers: Layers }[]>(() => {
    try {
      const a = JSON.parse(localStorage.getItem(storage) ?? '[]')
      return Array.isArray(a)
        ? a.filter(
            (x) =>
              typeof x?.name === 'string' &&
              typeof x.layers?.services === 'boolean' &&
              Array.isArray(x.layers.hidden ?? []) &&
              Array.isArray(x.layers.fade ?? []),
          )
        : []
    } catch {
      return []
    }
  })
  function persist(a: typeof presets) {
    set(a)
    try {
      localStorage.setItem(storage, JSON.stringify(a))
    } catch {
      warn(t('Session only', 'Apenas nesta sessão'))
    }
  }
  function actions(k: Discipline | 'architecture' | 'structure', label: string) {
    const faded = layers.fade ?? []
    return (
      <>
        <button
          aria-label={t('Isolate ', 'Isolar ') + label}
          onClick={() =>
            update({
              architecture: k === 'architecture',
              structure: k === 'structure',
              services: !['architecture', 'structure'].includes(k),
              hidden: disciplines.filter((d) => d !== k),
              tubes: true,
            })
          }
        >
          {t('Solo', 'Isolar')}
        </button>
        <button
          aria-pressed={faded.includes(k)}
          aria-label={t('Transparent ', 'Transparente ') + label}
          onClick={() =>
            update({
              ...layers,
              fade: faded.includes(k) ? faded.filter((x) => x !== k) : [...faded, k],
            })
          }
        >
          {t('Fade', 'Atenuar')}
        </button>
      </>
    )
  }
  const hidden = layers.hidden ?? []
  const off = !layers.services
  const count = off ? 0 : disciplines.filter((d) => !hidden.includes(d)).length
  const title = t('Visibility', 'Visibilidade')
  const section = layers.section
  return (
    <>
      <button
        className="layers-open"
        aria-label={title}
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <Layers3 />
        <span>{title}</span> {disciplines.length > 0 && count + '/' + disciplines.length}
      </button>
      {open && (
        <div
          role="region"
          aria-label={title}
          className="visibility-panel"
          onKeyDown={(e) => {
            if (e.key === 'Escape') toggle(false)
          }}
        >
          <header>
            <strong>{title}</strong>
            <button onClick={() => toggle(false)}>{t('Done', 'Concluir')}</button>
          </header>
          {(['architecture', 'structure'] as const).map((k) => (
            <div className="layer-row" key={k}>
              <label>
                <input
                  type="checkbox"
                  checked={layers[k]}
                  onChange={() => update({ ...layers, [k]: !layers[k] })}
                />
                {k === 'architecture'
                  ? t('Architecture', 'Arquitetura')
                  : t('Structure', 'Estrutura')}
              </label>
              {actions(
                k,
                k === 'architecture'
                  ? t('Architecture', 'Arquitetura')
                  : t('Structure', 'Estrutura'),
              )}
            </div>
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
            <div className="layer-row" key={d}>
              <label>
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
              {actions(d, disciplineLabel(d))}
            </div>
          ))}
          <hr />
          <label>
            {t('Section', 'Secção')}
            <select
              aria-label={t('Section axis', 'Eixo de corte')}
              value={section?.axis ?? ''}
              onChange={(e) => {
                const { section: _, ...rest } = layers
                update(
                  e.target.value
                    ? {
                        ...rest,
                        section: {
                          axis: e.target.value as 'X' | 'Y' | 'Z',
                          percent: 50,
                          reverse: false,
                        },
                      }
                    : rest,
                )
              }}
            >
              <option value="">{t('Off', 'Desligada')}</option>
              {['X', 'Y', 'Z'].map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          {section && <button onClick={()=>{try{
            const svg=drawing();if(!svg)return
            const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));a.download='Section-'+section.axis+'.svg';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);warn('')
          }catch{warn(t('No intersection','Sem interseção'))}}}>{t('Section SVG','Corte SVG')}</button>}
          {section && (
            <div className="layer-row">
              <input
                type="range"
                min="0"
                max="100"
                aria-label={t('Section position', 'Posição do corte')}
                value={section.percent}
                onChange={(e) =>
                  update({ ...layers, section: { ...section, percent: Number(e.target.value) } })
                }
              />
              {section.percent}%
              <button
                aria-pressed={section.reverse}
                onClick={() =>
                  update({ ...layers, section: { ...section, reverse: !section.reverse } })
                }
              >
                {t('Flip', 'Inverter')}
              </button>
            </div>
          )}
          <hr />
          <div className="layer-row">
            <input
              type="text"
              placeholder={t('Preset name', 'Nome da vista')}
              maxLength={50}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
            <button
              disabled={!name.trim()}
              onClick={() => {
                persist([
                  ...presets.filter((p) => p.name !== name.trim()),
                  { name: name.trim(), layers },
                ])
                rename('')
              }}
            >
              {t('Save preset', 'Guardar vista')}
            </button>
          </div>
          {presets.map((p) => (
            <div key={p.name} className="layer-row">
              <button onClick={() => update(p.layers)}>{p.name}</button>
              <button
                aria-label={t('Delete ', 'Eliminar ') + p.name}
                onClick={() => persist(presets.filter((v) => v !== p))}
              >
                ×
              </button>
            </div>
          ))}
          {warning}
          <button
            onClick={() =>
              update({ architecture: true, structure: true, services: true, tubes: true })
            }
          >
            {t('Reset visibility', 'Repor visibilidade')}
          </button>
        </div>
      )}
    </>
  )
}
