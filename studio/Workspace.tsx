import { useEffect, useRef, useState } from 'react'
import { PanelLeft, PanelRight, Maximize2, Minimize2, Search, X, Check } from 'lucide-react'
import { t } from '../web/locale'
import { version } from '../package.json'

export function useLayout() {
  const [layout, change] = useState(() => {
    try {
      return Number(localStorage.getItem('arqon.layout')) & 3
    } catch {
      return 0
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('arqon.layout', String(layout))
    } catch {
      /* Session only */
    }
  }, [layout])
  return { layout, change }
}

type Action = [string, () => void, string?]
export function Workspace({
  layout,
  change,
  actions,
}: {
  layout: number
  change: (n: number) => void
  actions: Action[]
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [query, search] = useState('')
  const [active, setActive] = useState(0)
  const label = t('Quick actions', 'Ações rápidas')
  function open() {
    if (document.querySelector('dialog[open],[aria-modal="true"]')) return
    search('')
    setActive(0)
    dialog.current?.showModal()
    input.current?.focus()
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyK') {
        e.preventDefault()
        open()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  const layouts = [
    t('All panels', 'Todos os painéis'),
    t('Model and inspector', 'Modelo e inspetor'),
    t('Source and model', 'Fonte e modelo'),
    t('Model only', 'Apenas modelo'),
  ]
  const normalize = (text: string) =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
  const words=normalize(query.trim()).split(/\s+/)
  const items=actions.filter(([name,_,terms])=>{
    const haystack=normalize(name+' '+(terms??''))
    return words.every(word=>haystack.includes(word))
  })
  const exact=items.findIndex(([name])=>normalize(name)===normalize(query.trim()))
  if(exact>0)items.unshift(...items.splice(exact,1))
  function run(action: Action) {
    dialog.current?.close()
    action[1]()
  }
  return (
    <>
      <div className="work-layout" role="group" aria-label={t('Workspace', 'Área de trabalho')}>
        {[PanelLeft, layout === 3 ? Minimize2 : Maximize2, PanelRight].map((Icon, i) => {
          const next = i === 1 ? (layout === 3 ? 0 : 3) : layout ^ (i === 0 ? 1 : 2)
          return (
            <button
              key={i}
              title={layouts[next]}
              aria-label={layouts[next]}
              aria-pressed={i === 1 ? layout === 3 : !(layout & (i === 0 ? 1 : 2))}
              onClick={() => change(next)}
            >
              <Icon />
            </button>
          )
        })}
      </div>
      <button
        className="quick"
        onClick={open}
        aria-label={label}
        title={label + ' · Alt+K'}
        aria-keyshortcuts="Alt+K"
      >
        <Search />
        <span>{t('Search','Pesquisar')}</span> <kbd>Alt K</kbd>
      </button>
      <dialog ref={dialog} className="command-menu" aria-label={label}>
        <div>
          <Search />
          <input
            placeholder={label}
            aria-label={label}
            ref={input}
            value={query}
            onChange={(e) => {
              search(e.target.value)
              setActive(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && items[active]) {
                e.preventDefault()
                run(items[active]!)
              }
              if (items.length && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
                e.preventDefault()
                const n = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
                setActive(n)
                dialog.current
                  ?.querySelectorAll('section button')
                  [n]?.scrollIntoView({ block: 'nearest' })
              }
            }}
          />
          <button aria-label={t('Close', 'Fechar')} onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <section>
          {items.map((action, i) => (
            <button key={action[0]} data-active={active === i} onClick={() => run(action)}>
              {action[0]}
              {active === i && <Check />}
            </button>
          ))}
          {!items.length && <p>{t('No matching actions', 'Sem ações correspondentes')}</p>}
        </section>
        <footer>
          Arqon Studio by Areabranca · {version}{' '}
          <a href="https://arqon.areabranca.pt/#docs" target="_blank" rel="noopener noreferrer">
            {t('Guide', 'Guia')}
          </a>
        </footer>
      </dialog>
    </>
  )
}
