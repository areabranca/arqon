import { t } from '../web/locale'
import type { terrainReview } from '../sdk/terrain'
import type { WallFace } from '../sdk/model'
import type { XY } from '../sdk/pad-geometry'
import type { Edge, Draft } from './pad-draft'
import { Numeric } from './PadNumeric'

type Wall = NonNullable<ReturnType<typeof terrainReview>>['pads'][number]['walls'][number]
type Spec = Extract<Edge, { kind: 'wall' }>
const fmt = (n: number) => n.toLocaleString(t('en-GB', 'pt-PT'), { maximumFractionDigits: 3 })
export function wallIssue(key: string) {
  const messages: Record<string, string> = {
    outlet: t(
      'Drain ends are open. Check the connection and discharge.',
      'Dreno sem ligação. Rever destino e descarga.',
    ),
    outside: t('The drain extends beyond the survey.', 'O dreno ultrapassa o levantamento.'),
    cover: t('Cover is below the project target.', 'Recobrimento inferior ao objetivo do projeto.'),
    fall: t('No fall along the drain.', 'Dreno sem queda.'),
    'drain-face': t(
      'Check the drain side where the retained ground changes.',
      'Verificar a face do dreno onde o terreno mais alto fica do outro lado.',
    ),
    'membrane-face': t(
      'Check membrane continuity on the retained side.',
      'Verificar a continuidade da impermeabilização na face de maior cota.',
    ),
    exposed: t(
      'The drain or its surround rises above ground.',
      'O dreno ou a brita ficam acima do terreno em parte do traçado.',
    ),
    gap: t('The drain spans a break in the wall.', 'O dreno atravessa uma interrupção do muro.'),
  }
  return messages[key] ?? key
}
function Face({
  name,
  value,
  update,
}: {
  name: string
  value: WallFace
  update: (v: WallFace) => void
}) {
  return (
    <label>
      {t('Face', 'Face')}
      <select name={name} value={value} onChange={(e) => update(e.target.value as WallFace)}>
        <option value="inside">{t('Pad', 'Plataforma')}</option>
        <option value="outside">{t('Outside', 'Exterior')}</option>
      </select>
    </label>
  )
}
export function WallComponents({
  edge,
  wall,
  draft,
  index,
  select,
  change,
}: {
  edge: Spec
  wall: Wall | undefined
  draft: Draft
  index: number
  select: (i: number) => void
  change: (e: Spec) => void
}) {
  const { footing: f, membrane: m, drain: d } = edge
  const q = wall?.construction
  const components = (key: 'footing' | 'membrane' | 'drain', name: string) => {
    const defaultFace = wall?.profile.some((p) => p.insideM > p.outsideM) ? 'inside' : 'outside'
    return (
      <label className="pd-check pd-enable">
        <input
          type="checkbox"
          name={key}
          checked={!!edge[key]}
          onChange={(e) => {
            const next = { ...edge }
            if (!e.target.checked) delete next[key]
            else if (key === 'footing')
              next.footing = { width: edge.thickness + 600, depth: 300, inset: 200, embed: 250 }
            else if (key === 'membrane')
              next.membrane = { face: d?.face ?? defaultFace, thickness: 4 }
            else
              next.drain = {
                face: m?.face ?? defaultFace,
                diameter: 100,
                gravel: 75,
                fall: 1,
                fabric: true,
              }
            change(next)
          }}
        />
        {name}
      </label>
    )
  }
  return (
    <div className="pd-wall-components">
      <label>
        {t('Retaining wall', 'Muro de suporte')}
        <select name="wallSide" value={index} onChange={(e) => select(+e.target.value)}>
          {draft.edges.map(
            (a, i) =>
              a.kind === 'wall' && (
                <option key={i} value={i}>
                  {draft.id} · V{i + 1} → V{((i + 1) % draft.points.length) + 1}
                </option>
              ),
          )}
        </select>
      </label>
      <small>
        {t(
          'Dimensions in mm. Initial values are examples for study.',
          'Dimensões em mm. Os valores iniciais são hipóteses de estudo.',
        )}
      </small>
      <section>
        {components('footing', t('Strip footing', 'Sapata contínua'))}
        {f && (
          <>
            <div className="pd-pair">
              {(['width', 'depth', 'inset', 'embed'] as const).map((key, j) => (
                <Numeric
                  key={key}
                  name={'footing-' + key}
                  value={f[key]}
                  min={j < 2 ? 1 : 0}
                  step={1}
                  label={
                    [
                      t('Width', 'Largura'),
                      t('Thickness', 'Espessura'),
                      t('Inside projection', 'Projeção interior'),
                      t('Embedment', 'Enterramento'),
                    ][j]!
                  }
                  update={(v) => change({ ...edge, footing: { ...f, [key]: v } })}
                />
              ))}
            </div>
            {q && (
              <small data-footing-total>
                {fmt(q.footingM3)} m³ · {t('Buried stem', 'Muro enterrado')} {fmt(q.embeddedM3)} m³
              </small>
            )}
          </>
        )}
      </section>
      <section>
        {components('membrane', t('Waterproofing', 'Impermeabilização'))}
        {m && (
          <>
            <div className="pd-pair">
              <Face
                name="membrane-face"
                value={m.face}
                update={(face) => change({ ...edge, membrane: { ...m, face } })}
              />
              <Numeric
                name="membrane-thickness"
                label={t('Thickness', 'Espessura')}
                min={1}
                step={1}
                value={m.thickness}
                update={(thickness) => change({ ...edge, membrane: { ...m, thickness } })}
              />
            </div>
            {q && (
              <small data-membrane-total>
                {fmt(q.membraneM2)} m² · {t('Net membrane area', 'Área de impermeabilização')}
              </small>
            )}
          </>
        )}
      </section>
      <section>
        {components('drain', t('Drainage', 'Drenagem'))}
        {d && (
          <>
            <div className="pd-pair">
              <Face
                name="drain-face"
                value={d.face}
                update={(face) => change({ ...edge, drain: { ...d, face } })}
              />
              <Numeric
                name="drain-diameter"
                label={t('Diameter', 'Diâmetro')}
                value={d.diameter}
                min={1}
                step={1}
                update={(diameter) => change({ ...edge, drain: { ...d, diameter } })}
              />
              <Numeric
                name="drain-gravel"
                label={t('Gravel cover', 'Brita envolvente')}
                value={d.gravel}
                min={0}
                step={1}
                update={(gravel) => change({ ...edge, drain: { ...d, gravel } })}
              />
              <Numeric
                name="drain-fall"
                label={t('Fall (%)', 'Queda (%)')}
                value={d.fall}
                min={-100}
                max={100}
                step={1e-8}
                update={(fall) => change({ ...edge, drain: { ...d, fall } })}
              />
            </div>
            <label className="pd-check">
              <input
                type="checkbox"
                name="drain-fabric"
                checked={d.fabric}
                onChange={(e) => change({ ...edge, drain: { ...d, fabric: e.target.checked } })}
              />
              {t('Geotextile', 'Geotêxtil')}
            </label>
            <small>
              {t(
                'Positive fall follows the arrow. A negative value reverses it.',
                'A queda positiva segue a seta. Um valor negativo inverte o sentido.',
              )}
            </small>
            {q && (
              <small data-drain-total>
                {fmt(q.drainM)} m · {fmt(q.gravelM3)} m³ {t('gravel', 'de brita')} ·{' '}
                {fmt(q.fabricM2)} m² {t('fabric', 'de geotêxtil')}
              </small>
            )}
          </>
        )}
      </section>
    </div>
  )
}

// Transverse section halfway between the two edited vertices. Heights
// come from the same clipped profile and the actual drain axis in 3D.
export function WallSection({
  wall,
  a,
  b,
  datum,
}: {
  wall: Wall | undefined
  a: XY
  b: XY
  datum: number
}) {
  if (!wall?.profile.length) return <div className="pd-profile" />
  const { footing: f, membrane: m, drain: d, construction: q } = wall
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const j = wall.profile.findIndex((p) => p.distanceM * 1000 >= len / 2)
  if (j < 1) return <div className="pd-profile" />
  const left = wall.profile[j - 1]!,
    right = wall.profile[j]!
  const frac = (len / 2000 - left.distanceM) / (right.distanceM - left.distanceM)
  const at = (k: 'insideM' | 'outsideM' | 'bottomM' | 'topM') =>
    (left[k] + frac * (right[k] - left[k])) * 1000
  const seat = q?.footingTopM != null ? q.footingTopM * 1000 : at('bottomM')
  const h = at('topM'),
    w = wall.thickness
  const center = (p: number[]) =>
    ((p[0]! * 1000 - a[0]) * (b[0] - a[0]) + (p[1]! * 1000 - a[1]) * (b[1] - a[1])) / len
  const start = q?.drainStartM,
    end = q?.drainEndM
  const delta = start && end ? (len / 2 - center(start)) / (center(end) - center(start)) : -1
  const z =
    start && end && delta >= 0 && delta <= 1
      ? 1000 * (start[2] + delta * (end[2] - start[2]))
      : null
  const size = d ? d.diameter + 2 * d.gravel : 0
  const x = d
    ? (d.face === 'inside' ? 0 : w) +
      (d.face === 'inside' ? -1 : 1) * (size / 2 + (m?.face === d.face ? m.thickness : 0))
    : 0
  const l = Math.min(-(f?.inset ?? 0), x - size / 2) - 180,
    r = Math.max(f ? f.width - f.inset : w, x + size / 2) + 180
  const bottom = Math.min(seat - (f?.depth ?? 0), z != null ? z - size / 2 : seat) - 35,
    top = Math.max(h, z != null ? z + size / 2 : h) + 35
  return (
    <section className="pd-profile pd-section" data-wall-section>
      <svg
        viewBox={[l, -top, r - l, top - bottom].join(' ')}
        aria-label={t('Midpoint cross section', 'Corte transversal a meio do lado')}
      >
        <path
          d={
            'M' +
            l +
            ' ' +
            -at('insideM') +
            'H0V' +
            -bottom +
            'H' +
            l +
            'Z M' +
            w +
            ' ' +
            -at('outsideM') +
            'H' +
            r +
            'V' +
            -bottom +
            'H' +
            w +
            'Z'
          }
          fill="#e1e9e3"
        />
        {f && <rect x={-f.inset} y={-seat} width={f.width} height={f.depth} fill="#8699a8" />}
        <rect x={0} y={-h} width={w} height={h - seat} fill="#9c7d63" />
        {m && (
          <line
            x1={m.face === 'inside' ? 0 : w}
            x2={m.face === 'inside' ? 0 : w}
            y1={-h}
            y2={-seat}
            stroke="#06795f"
            strokeWidth="3"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {d && z != null && (
          <g>
            {d.gravel > 0 && (
              <rect
                x={x - size / 2}
                y={-z - size / 2}
                width={size}
                height={size}
                fill="#dbb57c"
                stroke={d.fabric ? '#107764' : 'none'}
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
                strokeDasharray="3 2"
              />
            )}
            <circle
              cx={x}
              cy={-z}
              r={d.diameter / 2}
              fill="#e3f6ff"
              stroke="#1563ac"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        )}
      </svg>
      <div>
        <strong>{t('Midpoint section', 'Corte a meio do lado')}</strong>
        <span>
          {t(
            'Pad on the left · outside on the right',
            'Plataforma à esquerda · exterior à direita',
          )}
        </span>
        {f && (
          <span>
            {t('Footing top', 'Topo da sapata')} · {fmt((datum + seat) / 1000)} m
          </span>
        )}
        {d && (
          <span>
            {t('Drain axis', 'Eixo do dreno')} · {z === null ? '—' : fmt((datum + z) / 1000) + ' m'}
          </span>
        )}
        {q?.minCoverM != null && (
          <span>
            {t('Min. cover', 'Recobrimento mín.')} · {fmt(q.minCoverM)} m
          </span>
        )}
        {q?.issues.map((key) => (
          <span className="pd-wall-issue" key={key}>
            {wallIssue(key)}
          </span>
        ))}
      </div>
    </section>
  )
}
