import { useEffect, type RefObject, useState } from 'react'
import { t } from '../web/locale'
import lounge from '../examples/views/calibrated.json'
import { readCatalogue, schedule } from '../sdk/catalogue.js'
import type { ViewerHandle } from '../web/view.js'
import type { Placement as Piece } from '../web/furniture.js'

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
export function RenderAssets({
  sample,
  viewer,
  level,
}: {
  sample: boolean
  viewer: RefObject<ViewerHandle | null>
  level: string
}) {
  const [catalogue, replace] = useState(() => readCatalogue(lounge.catalogue))
  const [error, warn] = useState('')
  const [pieces, set] = useState<Piece[]>(sample ? lounge.assets : [])
  const [preview, toggle] = useState(sample)
  const displayed = pieces.map((p) => {
    const product = catalogue.products.find((v) => v.sku === p.sku)
    return product ? { ...p, color: product.color } : p
  })
  const estimate = schedule(catalogue, displayed)
  useEffect(() => {
    const handle = viewer.current
    handle?.furniture?.(preview ? displayed : [], level)
    return () => handle?.furniture?.([], level)
  }, [viewer, level, pieces, preview, catalogue])
  const money = (c: number) =>
    new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(c / 100)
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
      <label>
        <input type="checkbox" checked={preview} onChange={(e) => toggle(e.target.checked)} />
        {t('3D preview · simplified shapes', 'Pré-visualizar em 3D · formas simplificadas')}
      </label>
      <small>
        {t(
          'Render settings only. Base centre in metres, rotation in degrees.',
          'Opções de renderização. Centro da base em metros, rotação em graus.',
        )}
      </small>
      <input
        type="hidden"
        name="catalogue"
        value={JSON.stringify({
          ...catalogue,
          products: catalogue.products.filter((p) => pieces.some((a) => a.sku === p.sku)),
        })}
      />
      <strong>
        {catalogue.demo
          ? t('Demo catalogue · fictional prices', 'Catálogo de teste · preços fictícios')
          : t('Local catalogue', 'Catálogo local')}
      </strong>
      <label>
        {t(
          'Load Leg-Up JSON · clears SKU links',
          'Importar JSON Leg-Up · remove associações a referências',
        )}
        <input
          type="file"
          accept=".json"
          onChange={async (event) => {
            const f = event.target.files?.[0]
            if (!f) return
            try {
              if (f.size > 524288) throw Error('512 KiB')
              const next = readCatalogue(JSON.parse(await f.text()))
              set((items) => items.map(({ sku, ...p }) => p))
              replace(next)
              warn('')
            } catch {
              warn(
                t(
                  'Invalid catalogue. Check the format and size.',
                  'Catálogo inválido. Verifique o formato e o tamanho.',
                ),
              )
            }
          }}
        />
      </label>
      {error && <small role="alert">{error}</small>}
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
          <label>
            {t('Product', 'Produto')}
            <select
              aria-label="SKU"
              value={current.sku ?? ''}
              onChange={(e) => {
                const sku = e.target.value
                set(
                  pieces.map((item, k) => {
                    if (k !== selected) return item
                    const { sku: old, color, ...rest } = item
                    return sku ? { ...rest, sku } : rest
                  }),
                )
              }}
            >
              <option value="">{t('Unassigned', 'Sem referência')}</option>
              {catalogue.products
                .filter((p) => p.asset === current.id)
                .map((p) => (
                  <option key={p.sku} value={p.sku}>
                    {p.sku} · {p.name} · {p.unitCents === null ? '—' : money(p.unitCents)}
                  </option>
                ))}
            </select>
          </label>
          <small>
            {t('Priced subtotal', 'Subtotal com preço')} · {money(estimate.subtotalCents)}
            <br />
            {t('Unassigned', 'Sem referência')} · {estimate.unmatched} ·{' '}
            {t('Unpriced SKUs', 'Referências sem preço')} · {estimate.missing.length}
          </small>
          <button
            type="button"
            onClick={() => {
              const a = document.createElement('a')
              a.href = URL.createObjectURL(
                new Blob([JSON.stringify(estimate, null, 2)], { type: 'application/json' }),
              )
              a.download = 'furniture-estimate.json'
              a.click()
              setTimeout(() => URL.revokeObjectURL(a.href), 1000)
            }}
          >
            {t('Export estimate', 'Exportar estimativa')}
          </button>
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
