import { useState } from 'react'
import { t } from '../web/locale'
import lounge from '../examples/views/lounge.json'

const names = {
  sofa: ['Sofa', 'Sofá'],
  chair: ['Armchair', 'Poltrona'],
  table: ['Coffee table', 'Mesa de centro'],
  rug: ['Rug', 'Tapete'],
  art: ['Artwork', 'Quadro'],
  lamp: ['Floor lamp', 'Candeeiro de pé'],
  pendant: ['Pendant', 'Suspensão'],
  plant: ['Plant', 'Planta'],
  curtain: ['Curtain', 'Cortina'],
} as const
type Piece = { id: string; at: number[]; rotation?: number; size?: number[]; color?: string }
export function RenderAssets({ sample }: { sample: boolean }) {
  const [pieces, set] = useState<Piece[]>(sample ? lounge.assets : [])
  const [kind, pick] = useState('sofa')
  const [selected, select] = useState(0)
  const current = pieces[selected]
  const label = (id: string) => {
    const [en, pt] = names[id as keyof typeof names]
    return t(en, pt)
  }
  return (
    <details>
      <summary>
        {t('Furniture', 'Mobiliário')} · {pieces.length}
      </summary>
      <small>
        {t(
          'Render only. Base centre in metres, rotation in degrees.',
          'Só no render. Centro da base em metros, rotação em graus.',
        )}
      </small>
      <input type="hidden" name="assets" value={JSON.stringify(pieces)} />
      <label className="study-title">
        {t('Library', 'Biblioteca')}
        <select value={kind} onChange={(e) => pick(e.target.value)}>
          {Object.keys(names).map((id) => (
            <option key={id} value={id}>
              {label(id)}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={pieces.length >= 48}
        onClick={() => {
          select(pieces.length)
          set([...pieces, { id: kind, at: [0, 0, 0] }])
        }}
      >
        {t('Add piece', 'Adicionar peça')}
      </button>
      {current && (
        <>
          <label className="study-title">
            {t('Piece', 'Peça')}
            <select value={selected} onChange={(e) => select(+e.target.value)}>
              {pieces.map((p, i) => (
                <option key={i} value={i}>
                  {i + 1} · {label(p.id)}
                </option>
              ))}
            </select>
          </label>
          {['X', 'Y', 'Z', '°'].map((axis, i) => (
            <label className="study-title" key={axis}>
              {axis}
              <input
                key={selected + '-' + pieces.length}
                type="number"
                step="any"
                required
                min={i === 3 ? -360 : -1000000}
                max={i === 3 ? 360 : 1000000}
                defaultValue={i === 3 ? (current.rotation ?? 0) : current.at[i]}
                onChange={(e) => {
                  const n = e.currentTarget.valueAsNumber
                  if (Number.isFinite(n))
                    set(
                      pieces.map((p, k) =>
                        k !== selected
                          ? p
                          : i === 3
                            ? { ...p, rotation: n }
                            : { ...p, at: p.at.map((x, j) => (j === i ? n : x)) },
                      ),
                    )
                }}
              />
            </label>
          ))}
          <button
            type="button"
            onClick={() => {
              set(pieces.filter((_, k) => k !== selected))
              select(0)
            }}
          >
            {t('Remove piece', 'Remover peça')}
          </button>
          <button
            type="button"
            onClick={() => {
              set([])
              select(0)
            }}
          >
            {t('Clear all', 'Limpar tudo')}
          </button>
        </>
      )}
    </details>
  )
}
