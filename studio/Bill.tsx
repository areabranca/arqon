import { CutList } from './CutList'
import { finishKey } from './element-names'
import { useMemo, useRef, useState } from 'react'
import type { BoxType, Model, PointType, ServiceSystem, ShutterType } from '../sdk/model.js'
import {
  billOfQuantities,
  type BillChapter,
  type BillItem,
  type BillRow,
  type PurchaseOptions,
} from '../sdk/bill.js'
import { locale, t } from '../web/locale'
import { boxLabel, pointLabel, shutterLabel } from './services'
import { materialLabel, systemLabel, translatedSystemLabel } from '../web/labels'

const left = { textAlign: 'left' } as const

function chapterLabel(c: BillChapter) {
  const labels: Record<BillChapter, string> = {
    electrical: t('Electrical devices', 'Aparelhagem elétrica'),
    lighting: t('Lighting', 'Iluminação'),
    data: t('Data and sound', 'Dados e som'),
    security: t('Alarms', 'Alarmes'),
    sanitary: t('Sanitary ware', 'Loiças sanitárias'),
    taps: t('Taps and valves', 'Torneiras e válvulas'),
    appliances: t('Appliances', 'Máquinas e eletrodomésticos'),
    climate: t('Heating, cooling and hot water', 'Climatização e águas quentes'),
    solar: t('Solar', 'Solar'),
    cabinets: t('Chambers, meters and boxes', 'Caixas, contadores e equipamentos'),
    tubes: t('Tubes', 'Tubos'),
    cables: t('Cables and wires', 'Cabos e fios'),
    ducts: t('Ducts', 'Condutas'),
    floors: t('Floors', 'Pavimentos'),
    tiles: t('Wall finishes', 'Revestimentos de parede'),
    ceilings: t('Ceilings', 'Tetos'),
    walls: t('Wall layers', 'Camadas de parede'),
    openings: t('Doors and windows', 'Portas e janelas'),
    sills: t('Sills', 'Soleiras'),
    shutters: t('Shutters and boxes', 'Estores e caixas'),
    slats: t('Slat screens', 'Ripados'),
    structure: t('Structure', 'Estrutura'),
  }
  return labels[c]
}
const translate = t
export function itemLabel(item: BillItem, t = translate) {
  if (item.startsWith('box_')) return boxLabel(item.slice(4) as BoxType, t)
  if (item.startsWith('system_')) return translatedSystemLabel(item.slice(7) as ServiceSystem, t)
  const labels: Partial<Record<BillItem, string>> = {
    site_excavation: t('Footing and trench excavation', 'Escavação de sapatas e valas'),
    site_backfill: t('Footing and trench backfill', 'Reaterro de sapatas e valas'),
    pad_footing: t('Retaining wall footing', 'Sapata de muro de suporte'),
    pad_membrane: t('Wall waterproofing', 'Impermeabilização de muro'),
    pad_drain: t('Wall drain', 'Dreno de muro'),
    pad_wall: t('Pad retaining wall', 'Muro de suporte da plataforma'),
    site_cut: t('Cut', 'Escavação'),
    site_fill: t('Fill', 'Aterro'),
    buried_run: t('Buried service', 'Rede enterrada'),
    base_liner: t('Membrane', 'Membrana'),
    perimeter_drain: t('Perimeter drain', 'Dreno periférico'),
    drain_gravel: t('Gravel', 'Brita'),
    geotextile: t('Geotextile', 'Geotêxtil'),
    foundation: t('Foundation', 'Fundação'),
    service_opening: t('Service opening', 'Abertura técnica'),
    sleeve: t('Sleeve', 'Manga'),
    duct: t('Duct', 'Conduta'),
    mixer_tap: t('Mixer tap', 'Torneira misturadora'),
    circuit_breaker: t('Circuit breaker', 'Disjuntor'),
    floor_finish: t('Floor finish', 'Pavimento'),
    skirting: t('Skirting', 'Rodapé'),
    wall_tiles: t('Wall finish', 'Revestimento'),
    suspended_ceiling: t('Suspended ceiling', 'Teto falso'),
    ceiling_finish: t('Ceiling finish', 'Acabamento de teto'),
    wall_layer: t('Layer', 'Camada'),
    profile_wall: t('Profile wall', 'Parede de perfil'),
    collector: t('Collector', 'Coletor pluvial'),
    chamber: t('Inspection chamber', 'Caixa de visita'),
    overflow: t('Overflow', 'Descarregador'),
    outfall: t('Outfall', 'Descarga'),
    gutter: t('Gutter', 'Caleira'),
    downpipe: t('Downpipe', 'Tubo de queda'),
    lintel: t('Lintel', 'Verga'),
    window_sill: t('Window sill', 'Soleira de janela'),
    door_sill: t('Door sill', 'Soleira de porta'),
    sill_stone: t('Sill stone', 'Pedra de soleira'),
    shutter_curtain: t('Shutter curtain', 'Pano do estore'),
    shutter_box: t('Shutter box', 'Caixa de estore'),
    slat_screen: t('Slat screen', 'Ripado'),
    slat: t('Slat', 'Ripa'),
    slat_profile: t('Slat profile', 'Perfil de ripa'),
    door: t('Door', 'Porta'),
    window: t('Window', 'Janela'),
    beam: t('Beams', 'Vigas'),
    column: t('Columns', 'Pilares'),
    deck: t('Decks', 'Plataformas'),
    slab: t('Slab', 'Laje'),
    roof: t('Flat roof', 'Cobertura plana'),
    stair: t('Stair', 'Escada'),
  }
  if (labels[item]) return labels[item]
  if (item.startsWith('shutter_') && item !== 'shutter_motor')
    return shutterLabel(item.slice(8) as ShutterType, t)
  return pointLabel(item as PointType, t)
}
const units = { un: 'un', m: 'm', m2: 'm²', m3: 'm³' }

export function Bill({
  model,
  disabled,
  labels,
  options,
  editLayout,
  purchase,
  setPurchase,
}: {
  model: Model
  disabled: boolean
  labels: Map<string, string>
  options: PurchaseOptions & { valid: boolean }
  editLayout: (key: string) => void
  purchase: { margin: string; reuse: boolean; preferMaterial: boolean }
  setPurchase: (v: typeof purchase) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const { margin, reuse, preferMaterial } = purchase
  const { valid } = options
  const all = useMemo(
    () => (open ? billOfQuantities(model, options) : undefined),
    [model, open, options],
  )
  const display = (r: BillRow) =>
    [
      ...new Set(
        r.elements
          .map((id) => labels.get(r.item === 'floor_finish' ? finishKey(id) : id))
          .filter(Boolean),
      ),
    ].join(' · ')

  const [floor, setFloor] = useState('')
  const [chapter, setChapter] = useState<BillChapter | ''>('')
  const language = locale() === 'pt' ? 'pt-PT' : 'en-GB'
  const formatQuantity = (item: BillItem, n: number) => {
    const terrain =
      item.startsWith('pad_') ||
      item.startsWith('site_') ||
      item === 'drain_gravel' ||
      item === 'geotextile'
    return n.toLocaleString(language, { maximumFractionDigits: terrain ? 3 : 2 })
  }
  const euro = (n: number) => n.toLocaleString(language, { style: 'currency', currency: 'EUR' })
  const chosen = (all ?? []).filter(
    (r) => (!floor || r.floor === floor) && (!chapter || r.chapter === chapter),
  )
  // Without a floor filter, equal items on several floors become one line.
  const merged = new Map<string, BillRow>()
  for (const r of chosen) {
    const key = JSON.stringify([r.chapter, r.item, r.unit, r.material, r.detail, r.inferred])
    const row = merged.get(key)
    if (!row) merged.set(key, { ...r })
    else {
      row.quantity += r.quantity
      row.withWaste += r.withWaste
      row.pieces = row.pieces === null ? null : row.pieces + (r.pieces ?? 0)
      row.costEUR = row.costEUR === null ? null : row.costEUR + (r.costEUR ?? 0)
      row.elements = [...row.elements, ...r.elements]
      if (r.purchaseArea !== undefined) row.purchaseArea = (row.purchaseArea ?? 0) + r.purchaseArea
    }
  }
  const rows = [...merged.values()]
  const chapters = [...new Set(rows.map((r) => r.chapter))]
  const total = rows.reduce((n, r) => n + (r.costEUR ?? 0), 0)
  function save() {
    const quote = (v: string) => '"' + v.replaceAll('"', '""') + '"'
    const lines = [
      'Chapter,Item,Floor,Unit,Quantity,With_waste,Pieces,Material,Detail,Inferred,Rate_EUR,Cost_EUR,Elements,Display_names,Margin_pct,Purchase_m2,Cut_policy,Layout_by_room_mm',
      ...chosen.map((r) =>
        [
          r.chapter,
          r.item,
          r.floor,
          r.unit,
          r.quantity,
          r.withWaste,
          r.pieces ?? '',
          r.material ?? '',
          quote(r.detail ?? ''),
          r.inferred,
          r.rateEUR ?? '',
          r.costEUR ?? '',
          r.elements.join(' '),
          quote((/^\s*[=+@-]/.test(display(r)) ? "'" : '') + display(r)),
          r.marginPercent,
          r.purchaseArea ?? '',
          r.layouts ? (reuse ? 'compatible_edges' : 'new_pieces') : '',
          quote(JSON.stringify(r.layouts ?? [])),
        ].join(','),
      ),
    ]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }),
    )
    a.download = model.building + '-bill.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const title = t('Bill of quantities', 'Mapa de quantidades')
  return (
    <>
      <button
        className="space-check"
        disabled={disabled}
        onClick={() => {
          setFloor('')
          setChapter('')
          setOpen(true)
          dialog.current?.showModal()
        }}
      >
        {title}
      </button>
      <dialog
        className="space-study purchase-bill"
        aria-label={title}
        ref={dialog}
        onClose={() => setOpen(false)}
      >
        {all && (
          <>
            <div className="tools">
              <h2>{title}</h2>
              {model.floors.length > 1 && (
                <select
                  aria-label={t('Floor', 'Piso')}
                  value={floor}
                  onChange={(e) => setFloor(e.target.value)}
                >
                  <option value="">{t('Whole building', 'Todo o edifício')}</option>
                  {model.floors.map((f) => (
                    <option key={f.name}>{f.name}</option>
                  ))}
                </select>
              )}
              <select
                aria-label={t('Chapter', 'Capítulo')}
                value={chapter}
                onChange={(e) => setChapter(e.target.value as BillChapter | '')}
              >
                <option value="">{t('All chapters', 'Todos os capítulos')}</option>
                {[...new Set(all.map((r) => r.chapter))].map((c) => (
                  <option key={c} value={c}>
                    {chapterLabel(c)}
                  </option>
                ))}
              </select>
              <button disabled={!valid} onClick={save}>
                {t('Save CSV', 'Guardar CSV')}
              </button>
              <button onClick={() => dialog.current?.close()}>{t('Close', 'Fechar')}</button>
            </div>
            <div className="purchase-options">
              <label>
                {t('Margin (%)', 'Margem (%)')}
                <input
                  type="number"
                  step="any"
                  min="0"
                  max="100"
                  value={margin}
                  aria-invalid={!valid}
                  onChange={(e) => setPurchase({ ...purchase, margin: e.target.value })}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={preferMaterial}
                  onChange={(e) => setPurchase({ ...purchase, preferMaterial: e.target.checked })}
                />
                {t('Prefer specified material waste', 'Usar a margem do material quando definida')}
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={reuse}
                  onChange={(e) => setPurchase({ ...purchase, reuse: e.target.checked })}
                />
                {t('Reuse only matching factory edges', 'Reaproveitar só com bordos compatíveis')}
              </label>
            </div>
            {!valid ? (
              <p role="alert">
                {t('Enter a margin from 0 to 100%.', 'Indique uma margem entre 0 e 100%.')}
              </p>
            ) : (
              <>
                <p>
                  {t('Priced items', 'Artigos com preço')} <strong>{euro(total)}</strong> ·{' '}
                  {t(
                    'The margin applies to measured amounts, not unit counts. Tile costs use whole pieces.',
                    'A margem aplica-se às medições em m, m² e m³. O custo dos revestimentos com formato definido considera peças inteiras.',
                  )}
                </p>
                <CutList
                  layouts={chosen.flatMap((r) => r.layouts ?? [])}
                  labels={labels}
                  editLayout={editLayout}
                />
                <div className="bill-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th style={left}>{t('Item', 'Artigo')}</th>
                        <th style={left}>{t('Material', 'Material')}</th>
                        <th style={left}>{t('Detail', 'Detalhe')}</th>
                        <th>{t('Quantity', 'Quantidade')}</th>
                        <th style={left}>{t('Unit', 'Un.')}</th>
                        <th>{t('Margin', 'Margem')}</th>
                        <th>{t('With margin', 'Com margem')}</th>
                        <th>{t('Purchase (m²)', 'Compra (m²)')}</th>
                        <th>{t('Pieces', 'Peças')}</th>
                        <th>{t('Cost', 'Custo')}</th>
                      </tr>
                    </thead>
                    {chapters.map((c) => (
                      <tbody key={c}>
                        <tr>
                          <th colSpan={10} style={{ ...left, paddingTop: 16 }}>
                            {chapterLabel(c)}
                          </th>
                        </tr>
                        {rows
                          .filter((r) => r.chapter === c)
                          .map((r, i) => (
                            <tr key={i} title={r.elements.join(', ')}>
                              <td style={left}>
                                {itemLabel(r.item)}
                                {r.inferred ? ' *' : ''}
                                {display(r) && <small className="bill-names">{display(r)}</small>}
                              </td>
                              <td style={left} title={r.material ?? ''}>
                                {r.material ? materialLabel(r.material) : '—'}
                              </td>
                              <td style={left}>
                                {r.item.startsWith('box_')
                                  ? r.detail
                                      ?.split(' + ')
                                      .map((s) => systemLabel(s as ServiceSystem))
                                      .join(', ')
                                  : (r.detail ?? '—')}
                              </td>
                              <td>{formatQuantity(r.item, r.quantity)}</td>
                              <td style={left}>{units[r.unit]}</td>
                              <td>{r.unit === 'un' ? '—' : r.marginPercent + '%'}</td>
                              <td>{r.unit === 'un' ? '—' : formatQuantity(r.item, r.withWaste)}</td>
                              <td>
                                {r.purchaseArea === undefined
                                  ? '—'
                                  : formatQuantity(r.item, r.purchaseArea)}
                              </td>
                              <td>
                                {r.pieces === null
                                  ? '—'
                                  : r.pieces.toLocaleString(language, { maximumFractionDigits: 0 })}
                              </td>
                              <td>{r.costEUR === null ? '—' : euro(r.costEUR)}</td>
                            </tr>
                          ))}
                      </tbody>
                    ))}
                  </table>
                </div>
                <p>
                  {t(
                    '* Inferred by Arqon: estimated runs, one mixer tap for each fixture, one breaker for each circuit, and skirting without doors and tiled walls. Floors and tiles are measured between finished walls. Takeoff follows wall axes, so its areas are larger.',
                    '* Deduzido pelo Arqon: troços estimados, uma misturadora por loiça, um disjuntor por circuito e rodapé sem portas nem paredes com azulejo. Pisos e azulejos são medidos entre paredes acabadas. As Medições seguem os eixos das paredes, por isso as áreas são maiores.',
                  )}
                </p>
              </>
            )}
          </>
        )}
      </dialog>
    </>
  )
}
