import { useState } from 'react'
import { masonry } from '../sdk/masonry'
import type { Model, Result } from '../sdk/model'
import { configuration } from './construction'
import { t } from '../web/locale'
type Props = {
  model: Model
  source: string
  compile: (s: string) => Result
  save: (s: string) => void
  disabled: boolean
}
type Spec = ReturnType<typeof masonry>[number]['spec']
const kinds = {
  brick: t('Brick', 'Tijolo'),
  thermal: t('Thermal block', 'Bloco térmico'),
  eps: 'EPS',
  xps: 'XPS',
  air: t('Air cavity', 'Caixa de ar'),
  finish: t('Finish', 'Acabamento'),
}
export function Masonry(props: Props) {
  const rows = masonry(props.model)
  const targets = props.model.floors.flatMap((f) =>
    f.walls
      .filter((w) => w.assembly && w.sides.length === 1)
      .map((w) => ({ f, w, host: f.name + '/' + w.id })),
  )
  const [pick, set] = useState('')
  const target = targets.find((a) => a.host === (pick || rows[0]?.spec.host)) ?? targets[0]
  if (!target)
    return (
      <p>
        {t(
          'Open Masonry.arq or add an exterior assembly wall.',
          'Abra Masonry.arq ou crie uma parede exterior com camadas.',
        )}
      </p>
    )
  return (
    <section className="membranes">
      <label>
        {t('Wall', 'Parede')}
        <select value={target.host} onChange={(e) => set(e.target.value)}>
          {targets.map((a) => (
            <option key={a.host}>{a.host}</option>
          ))}
        </select>
      </label>
      <Editor
        key={target.host + props.source}
        {...props}
        host={target.host}
        assembly={target.w.assembly!}
      />
    </section>
  )
}
function Editor({
  model,
  source,
  compile,
  save,
  disabled,
  host,
  assembly,
}: Props & { host: string; assembly: string }) {
  const row = masonry(model).find((a) => a.spec.host === host)
  const [floor, wall] = host.split('/')
  const [spec, update] = useState<Spec>(
    row?.spec ?? { host, role: 'infill', frame: [], materials: {} },
  )
  const [choice, choose] = useState(assembly)
  const layers = model.assemblies.find((a) => a.id === choice)!.layers
  const [error, warn] = useState('')
  const [preview, show] = useState<{
    next: string
    rows: ReturnType<typeof masonry>[number]['layers']
  }>()
  function review() {
    try {
      const lines = source.split('\n'),
        annotation = '// @masonry ' + JSON.stringify(spec)
      if (row) lines[row.line - 1] = annotation
      else lines.push(annotation)
      let next = lines.join('\n')
      if (choice !== assembly)
        next = configuration(
          next,
          model,
          { floor: floor!, wall: wall! },
          layers.map((l) => ({
            material: l.material,
            mm: Math.round(l.thickness * 1000),
            project: true,
          })),
          compile,
        ).next
      const r = compile(next)
      if (!r.success) throw Error(r.diagnostics[0]?.message)
      const result = masonry(r.model).find((a) => a.spec.host === host)
      if (!result) throw Error(host)
      show({ next, rows: result.layers })
      warn('')
    } catch (e) {
      warn(String(e))
    }
  }
  return (
    <>
      <fieldset
        disabled={disabled}
        onChange={() => {
          show(undefined)
          warn('')
        }}
        style={{ border: 0, padding: 0, minWidth: 0 }}
      >
        <label>
          {t('Assembly', 'Composição')}
          <select id="infill-assembly" value={choice} onChange={(e) => choose(e.target.value)}>
            {model.assemblies.map((a) => (
              <option key={a.id}>{a.id}</option>
            ))}
          </select>
        </label>
        <label>
          {t('Role', 'Função')}
          <select
            value={spec.role}
            onChange={(e) =>
              update({ ...spec, role: e.target.value as Spec['role'], frame: [], clearanceMm: 0 })
            }
          >
            <option value="infill">{t('Infill', 'Preenchimento')}</option>
            <option value="loadBearing">{t('Load-bearing', 'Resistente')}</option>
          </select>
        </label>
        {spec.role === 'infill' && (
          <label>
            {t('Member IDs', 'Pilares, vigas e lajes')}
            <input
              value={spec.frame.join(',')}
              onChange={(e) =>
                update({ ...spec, frame: e.target.value.split(',').map((s) => s.trim()) })
              }
            />
          </label>
        )}
        {spec.role === 'infill' && (
          <label>
            {t('Leaf clearance (mm)', 'Folga do pano (mm)')}
            <input
              type="number"
              min="0"
              max="500"
              value={spec.clearanceMm ?? 0}
              onChange={(e) => update({ ...spec, clearanceMm: Number(e.target.value) })}
            />
          </label>
        )}
        <details open={!row}>
          <summary>{t('Materials and bond', 'Materiais e aparelho')}</summary>
          {[...new Set(layers.map((l) => l.material))].map((name) => {
            const r = spec.materials[name] ?? { kind: 'finish' }
            const change = (value: Spec['materials'][string]) =>
              update({ ...spec, materials: { ...spec.materials, [name]: value } })
            return (
              <div key={name}>
                <label>
                  {name}
                  <select
                    value={r.kind}
                    onChange={(e) => {
                      const kind = e.target.value as keyof typeof kinds
                      change(
                        kind === 'brick' || kind === 'thermal'
                          ? { kind, length: 300, height: 200, joint: 10, bond: 'running' }
                          : kind === 'air'
                            ? { kind, ventilated: false }
                            : { kind },
                      )
                    }}
                  >
                    {Object.entries(kinds).map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                {r.kind === 'air' && (
                  <label>
                    <input
                      type="checkbox"
                      checked={r.ventilated}
                      onChange={(e) => change({ ...r, ventilated: e.target.checked })}
                    />
                    {t('Ventilated', 'Ventilada')}
                  </label>
                )}
                {(r.kind === 'brick' || r.kind === 'thermal') && (
                  <>
                    {(['length', 'height', 'joint'] as const).map((key, i) => (
                      <label key={key}>
                        {t(key, ['Comprimento', 'Altura', 'Junta'][i]!)} (mm)
                        <input
                          type="number"
                          value={r[key]}
                          onChange={(e) => change({ ...r, [key]: Number(e.target.value) })}
                        />
                      </label>
                    ))}
                    <select
                      aria-label={t('Bond', 'Aparelho')}
                      value={r.bond}
                      onChange={(e) =>
                        change({ ...r, bond: e.target.value as 'running' | 'stack' })
                      }
                    >
                      <option value="running">{t('Running', 'Desencontrado')}</option>
                      <option value="stack">{t('Stack', 'Alinhado')}</option>
                    </select>
                  </>
                )}
              </div>
            )
          })}
        </details>
      </fieldset>
      <button disabled={disabled} id="infill-review" onClick={review}>
        {t('Preview quantities', 'Pré-visualizar medições')}
      </button>
      {error && <p role="alert">{error}</p>}
      {row && (
        <strong>
          {row.grossM2} m² · {t('Gross area', 'Área bruta')}
        </strong>
      )}
      {(preview?.rows ?? row?.layers)?.map((l) => (
        <div key={l.index}>
          <b>
            {l.material} · {l.mm} mm
          </b>{' '}
          {l.kind === 'air' ? t('Void', 'Vazio') : l.netM2.toFixed(2) + ' m²'}
          {l.whole + l.cut > 0 && (
            <div>
              {l.whole} {t('whole', 'inteiras')} · {l.cut} {t('cut', 'cortadas')}
            </div>
          )}
        </div>
      ))}
      {preview && (
        <button id="infill-save" disabled={disabled} onClick={() => save(preview.next)}>
          {t('Apply to wall', 'Aplicar à parede')}
        </button>
      )}
      <small>
        {t(
          'Equivalent areas. Check structure separately.',
          'Áreas equivalentes. Validar a estrutura em separado.',
        )}
      </small>
    </>
  )
}
