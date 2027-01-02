import { useState } from 'react'
import { Pencil, Check, X } from 'lucide-react'
import { t } from '../web/locale'
export function NameEditor({
  id,
  value,
  save,
  close,
}: {
  id: string
  value: string
  save: (value: string) => void
  close: () => void
}) {
  const [draft, setDraft] = useState(value)
  return (
    <form
      className="name-editor"
      onSubmit={(e) => {
        e.preventDefault()
        save(draft)
        close()
      }}
    >
      <input
        autoFocus
        aria-label={t('Display name', 'Nome a apresentar')}
        placeholder={id}
        value={draft}
        maxLength={100}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            close()
          }
        }}
      />
      <button className="hide" title={t('Apply name', 'Aplicar nome')} type="submit">
        <Check />
      </button>
      <button className="hide" title={t('Cancel', 'Cancelar')} type="button" onClick={close}>
        <X />
      </button>
    </form>
  )
}
export function Rename({ id, edit }: { id: string; edit: () => void }) {
  const title = t('Rename ', 'Dar nome a ') + id
  return (
    <button className="hide rename" aria-label={title} title={title} onClick={edit}>
      <Pencil />
    </button>
  )
}
