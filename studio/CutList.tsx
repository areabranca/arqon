import { surfaceKey, type TileLayout } from '../sdk/bill.js'
import { tileAngle } from '../sdk/tile-angle.js'
import { t, locale } from '../web/locale'
import { finishKey } from './element-names'

const cm = (mm: number) => (mm / 10).toLocaleString(locale() === 'pt' ? 'pt-PT' : 'en-GB') + ' cm'
export function CutList({
  layouts,
  labels,
  editLayout,
}: {
  layouts: TileLayout[]
  labels: Map<string, string>
  editLayout: (key: string) => void
}) {
  if (!layouts.length) return null
  const warnings = new Map<string, string>()
  const title = (l: TileLayout) =>
    labels.get(l.edge === null ? finishKey(l.element) : l.element) ?? l.element
  for (const l of layouts) {
    const place =
      l.room + ' · ' + title(l) + (l.edge === null ? '' : t(' · Side ', ' · Lado ') + (l.edge + 1))
    if (l.edge === null && l.pattern.alignSide && l.alignmentMissing)
      warnings.set(
        l.element + '/wall',
        place +
          t(
            ' — The linked wall is missing. Check the stored angle and origin.',
            ' — A parede associada já não existe. Confirme o ângulo e a origem guardados.',
          ),
      )
    if (l.topTrimMm)
      warnings.set(
        surfaceKey(l.element, l.edge),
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
      <button
        style={{ marginTop: 10 }}
        onClick={() => editLayout(surfaceKey(layouts[0]!.element, layouts[0]!.edge))}
      >
        {t('Preview and edit layout', 'Ver e ajustar paginação')}
      </button>
      <details className="cut-list">
        <summary>
          {t('Cut list by room and wall', 'Cortes por compartimento e parede')} · {layouts.length}
        </summary>
        <p>
          {t(
            'The grid follows the selected origin, orientation and joint width. Keep factory edges at joints and cut edges at the perimeter. Counts exclude the margin and saw kerf.',
            'A grelha segue a origem, a orientação e a espessura de junta escolhidas. Mantenha os bordos de fábrica nas juntas e os cortes nos remates. Contagem antes da margem, sem perda de serra.',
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
                  t('Zone X / Y (mm)', 'Zona X / Y (mm)'),
                  t('Zone W × H (mm)', 'Zona L × A (mm)'),
                  t('Tile (mm)', 'Peça (mm)'),
                  t('Angle', 'Ângulo'),
                  t('Joint (mm)', 'Junta (mm)'),
                  t('Cuts', 'Recortes'),
                  t('Reused', 'Aproveitados'),
                  t('Stock', 'Peças novas'),
                  t('Top strip', 'Remate superior'),
                  t('Layout', 'Paginação'),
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
                  <td>{l.edge === null ? '—' : `${l.offsetMm} / ${l.baseMm}`}</td>
                  <td>{l.edge === null ? '—' : `${l.widthMm} × ${l.heightMm}`}</td>
                  <td>
                    {l.tileWidthMm} × {l.tileHeightMm}
                  </td>
                  <td>
                    {l.areaOnly
                      ? '—'
                      : l.pattern.rotation.toLocaleString(locale() === 'pt' ? 'pt-PT' : 'en-GB') +
                        '°'}
                  </td>
                  <td>{l.areaOnly ? '—' : l.pattern.jointMm}</td>
                  <td>{l.areaOnly ? '—' : l.cuts}</td>
                  <td>{l.areaOnly ? '—' : l.reused}</td>
                  <td>{l.areaOnly ? '—' : l.pieces - l.reused}</td>
                  <td>
                    {l.topTrimMm
                      ? cm(l.topTrimMm)
                      : !l.areaOnly && l.edge !== null && tileAngle(l.pattern.rotation).angle !== 0
                        ? t('Variable', 'Variável')
                        : '—'}
                  </td>
                  <td>
                    {!l.areaOnly && (
                      <button onClick={() => editLayout(surfaceKey(l.element, l.edge))}>
                        {t('Edit', 'Ajustar')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  )
}
