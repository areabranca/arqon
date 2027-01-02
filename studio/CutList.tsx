import type { TileLayout } from '../sdk/bill.js'
import { t, locale } from '../web/locale'
import { finishKey } from './element-names'

const cm = (mm: number) => (mm / 10).toLocaleString(locale() === 'pt' ? 'pt-PT' : 'en-GB') + ' cm'
export function CutList({
  layouts,
  labels,
}: {
  layouts: TileLayout[]
  labels: Map<string, string>
}) {
  if (!layouts.length) return null
  const warnings = new Map<string, string>()
  const title = (l: TileLayout) =>
    labels.get(l.edge === null ? finishKey(l.element) : l.element) ?? l.element
  for (const l of layouts) {
    const place = l.room + ' · ' + title(l)
    if (l.topTrimMm)
      warnings.set(
        l.element,
        place +
          ' — ' +
          t('top strip of ', 'remate superior de ') +
          cm(l.topTrimMm) +
          t(' for a visible height of ', ' para uma altura visível de ') +
          cm(l.visibleHeightMm) +
          t(' with tiles ', ' com peças de ') +
          cm(l.tileHeightMm) +
          t(' high.', ' de altura.'),
      )
    if (l.partialCeiling)
      warnings.set(
        l.element + '/ceiling',
        place +
          t(
            ' — Check the joint at the partial ceiling.',
            ' — Confirme a junta junto ao teto falso parcial.',
          ),
      )
    if (l.areaOnly)
      warnings.set(
        l.element + '/area',
        place +
          t(
            ' — Area estimate only. Check cuts on plan.',
            ' — Estimativa por área. Reveja os cortes na planta.',
          ),
      )
  }
  return (
    <>
      {!!warnings.size && (
        <div className="cut-warnings" role="status">
          <strong>
            {t('Check the layout before ordering', 'Rever a paginação antes de encomendar')}
          </strong>
          <ul>
            {[...warnings].map(([key, message]) => (
              <li key={key}>{message}</li>
            ))}
          </ul>
        </div>
      )}
      <details className="cut-list">
        <summary>
          {t('Cut list by room and wall', 'Cortes por compartimento e parede')} · {layouts.length}
        </summary>
        <p>
          {t(
            'Start with a whole tile at the bottom, in the declared orientation. Keep factory edges at joints and cut edges at the perimeter. No joint width, saw kerf or rotation. Counts exclude the margin.',
            'Comece em baixo com uma peça inteira na orientação declarada. Mantenha os bordos de fábrica nas juntas e os cortes nos remates. Sem espessura de junta, perda de serra ou rotação. Contagem antes da margem.',
          )}
        </p>
        <div className="bill-scroll">
          <table>
            <thead>
              <tr>
                {[
                  t('Room', 'Compartimento'),
                  t('Finish', 'Acabamento'),
                  t('Side', 'Lado'),
                  t('Tile (mm)', 'Peça (mm)'),
                  t('Cuts', 'Recortes'),
                  t('Reused', 'Aproveitados'),
                  t('Stock', 'Peças novas'),
                  t('Top strip', 'Remate superior'),
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {layouts.map((l) => (
                <tr key={l.element + '/' + l.edge}>
                  <td>{l.room}</td>
                  <td title={l.element}>{title(l)}</td>
                  <td>{l.edge === null ? '—' : l.edge + 1}</td>
                  <td>
                    {l.tileWidthMm} × {l.tileHeightMm}
                  </td>
                  <td>{l.areaOnly ? '—' : l.cuts}</td>
                  <td>{l.areaOnly ? '—' : l.reused}</td>
                  <td>{l.areaOnly ? '—' : l.pieces - l.reused}</td>
                  <td>{l.topTrimMm ? cm(l.topTrimMm) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  )
}
