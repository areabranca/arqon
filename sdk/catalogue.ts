export type Product = {
  sku: string
  asset: string
  name: string
  supplier: string
  color: string
  unitCents: number | null
}
export type Catalogue = {
  format: 'legup.catalogue/1'
  currency: 'EUR'
  demo: boolean
  products: Product[]
}
export const ids = ['sofa', 'chair', 'rug', 'table', 'lamp', 'pendant', 'art', 'curtain', 'plant']
const hex = (s: unknown) => typeof s === 'string' && /^#[a-f0-9]{6}$/i.test(s)
export function readCatalogue(value: unknown): Catalogue {
  const c = value as Catalogue
  if (
    !c ||
    c.format !== 'legup.catalogue/1' ||
    c.currency !== 'EUR' ||
    typeof c.demo !== 'boolean' ||
    !Array.isArray(c.products) ||
    c.products.length > 500
  )
    throw Error('Expected legup.catalogue/1 in EUR, up to 500 products')
  const seen = new Set()
  const products = c.products.map(({ sku, asset, name, supplier, color, unitCents }) => {
    if (
      ![sku, name, supplier].every(
        (s) =>
          typeof s === 'string' &&
          s.trim() === s &&
          s.length > 0 &&
          s.length <= 120 &&
          !/[\x00-\x1f]/.test(s),
      ) ||
      seen.has(sku) ||
      !ids.includes(asset) ||
      !hex(color) ||
      (unitCents !== null &&
        (!Number.isSafeInteger(unitCents) || unitCents < 0 || unitCents > 1e10))
    )
      throw Error('Invalid or duplicate catalogue product')
    seen.add(sku)
    return { sku, name, supplier, asset, color, unitCents }
  })
  return { format: c.format, demo: c.demo, currency: 'EUR', products }
}
export function schedule(
  c: Catalogue,
  items: readonly { id: string; sku?: string; color?: string }[],
) {
  const rows = new Map<string, Product & { quantity: number; lineCents: number | null }>()
  let unmatched = 0
  for (const a of items) {
    if (a.sku === undefined) {
      unmatched++
      continue
    }
    const p = c.products.find((p) => p.sku === a.sku)
    if (
      !p ||
      p.asset !== a.id ||
      (a.color !== undefined && p.color.toLowerCase() !== a.color.toLowerCase())
    )
      throw Error('Check SKU, type and colour')
    const quantity = (rows.get(p.sku)?.quantity ?? 0) + 1
    rows.set(p.sku, {
      ...p,
      quantity,
      lineCents: p.unitCents === null ? null : quantity * p.unitCents,
    })
  }
  const lines = [...rows.values()],
    missing = lines.filter((x) => x.lineCents === null).map((x) => x.sku)
  const subtotalCents = lines.reduce((n, r) => n + (r.lineCents ?? 0), 0)
  return {
    currency: c.currency,
    demo: c.demo,
    lines,
    unmatched,
    missing,
    subtotalCents,
    complete: !missing.length && !unmatched && !!lines.length,
  }
}
function linear(s: string) {
  return [1, 3, 5].map((i) => {
    const x = parseInt(s.slice(i, i + 2), 16) / 255
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  })
}
export function calibrate(base: string, observed: string, target: string) {
  if (![base, observed, target].every(hex)) throw Error('Expected RGB hex swatches')
  const source = linear(observed),
    reference = linear(target)
  if (source.some((x) => x < 0.004)) throw Error('Calibration sample too dark')
  const gains = source.map((x, i) => reference[i]! / x)
  let clipped = false
  const color =
    '#' +
    linear(base)
      .map((v, i) => {
        const desired = v * gains[i]!
        if (desired > 1) clipped = true
        const x = Math.min(desired, 1)
        return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055))
          .toString(16)
          .padStart(2, '0')
      })
      .join('')
  return { base, observed, target, color, gains, clipped }
}
