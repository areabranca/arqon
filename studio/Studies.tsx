import { JunctionStudy } from './JunctionStudy'
import { FacadeStudy } from './FacadeStudy'
import type { Result } from '../sdk/model'
import loungeSource from '../examples/lounge.arq?raw'
import lounge from '../examples/views/lounge.json'
import { RenderAssets } from './RenderAssets'
import { Measurements } from './Measurements'
import { useEffect, useMemo, useState, type RefObject } from 'react'
import {
  columnStress,
  solarStudy,
  defaultStudy,
  readStudy,
  writeStudy,
  type StudySettings,
} from '../sdk/studies.js'
import type { Model } from '../sdk/model.js'
import type { ViewerHandle } from '../web/view.js'
import type { ViewStudy } from '../web/study-view.js'
import { t } from '../web/locale'

const clock = (n: number | null) =>
  n === null ? '—' : [Math.floor(n / 60), n % 60].map((v) => String(v).padStart(2, '0')).join(':')
export function Studies({
  compile,
  viewer,
  model,
  source,
  save,
  selected,
  visible,
  disabled,
}: {
  compile: (source: string) => Result
  viewer: RefObject<ViewerHandle | null>
  model: Model
  source: string
  save: (next: string) => void
  selected: string
  visible: boolean
  disabled: boolean
}) {
  const sample = source === loungeSource
  const [renderLevel, setRenderLevel] = useState('')
  const [style, setStyle] = useState('realistic')
  const initial = useMemo(() => {
    try {
      return readStudy(source)
    } catch {
      return null
    }
  }, [source])
  const [s, set] = useState<StudySettings>(() => initial ?? defaultStudy())
  const [dimensions, measure] = useState<ViewStudy['dimensions']>('selection')
  const [sun, light] = useState(false),
    [pressure, paint] = useState(false)
  const [area, select] = useState('Architecture'),
    [person, name] = useState('')
  const [notice, notify] = useState('')
  const [zone, editZone] = useState(s.zone)
  useEffect(() => {
    if (initial) {
      set(initial)
      editZone(initial.zone)
    }
  }, [initial])
  const rows = useMemo(() => columnStress(model, s.loadsKN), [model, s.loadsKN])
  const peak = Math.max(0, ...rows.map((r) => r.stressMPa ?? 0))
  const calc = useMemo(() => {
    try {
      return solarStudy(s)
    } catch {
      return null
    }
  }, [s])
  const annual = useMemo(() => {
    if (!visible || !calc) return []
    return Array.from({ length: 12 }, (_, i) => {
      const date = s.date.slice(0, 5) + String(i + 1).padStart(2, '0') + '-21'
      try {
        return { date, ...solarStudy({ ...s, date, minute: 720 }) }
      } catch {
        return null
      }
    })
  }, [visible, s.latitude, s.longitude, s.date.slice(0, 4), s.zone, !!calc])
  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      viewer.current?.study({
        north: Number.isFinite(s.north) ? s.north : 0,
        dimensions,
        ...(sun && calc ? { sun: calc.direction } : {}),
        ...(pressure ? { stress: Object.fromEntries(rows.map((r) => [r.key, r.stressMPa])) } : {}),
      }),
    )
    return () => cancelAnimationFrame(frame)
  }, [dimensions, s.north, sun, pressure, calc, rows, viewer])
  function patch(v: Partial<StudySettings>) {
    set((p) => ({ ...p, ...v }))
    notify('')
  }
  function assign(key: string, value: string) {
    const responsible = { ...s.responsible }
    if (value.trim())
      Object.defineProperty(responsible, key, {
        value: value.trim(),
        enumerable: true,
        configurable: true,
      })
    else delete responsible[key]
    patch({ responsible })
  }
  function apply() {
    if (!calc) {
      notify(t('Check study settings', 'Verifique os estudos'))
      return
    }
    try {
      save(writeStudy(source, s))
      notify(t('Settings applied to source.', 'Configuração aplicada à fonte.'))
    } catch (e) {
      notify(String(e))
    }
  }
  const ruler = (
    <Measurements
      viewer={viewer}
      source={source}
      apply={apply}
      visible={visible}
      disabled={disabled || !initial}
      items={s.dimensions}
      change={(dimensions) => patch({ dimensions })}
    />
  )
  if (!visible) return <div hidden>{ruler}</div>
  if (!initial)
    return (
      <p role="alert">
        {t(
          'Invalid @study settings. Check the source.',
          'Configuração @study inválida. Verifique a fonte.',
        )}
      </p>
    )
  return (
    <div className="studies">
      {ruler}
      {notice && <small role="status">{notice}</small>}
      <section>
        <strong>{t('Rendering · Cycles', 'Renderização · Cycles')}</strong>
        <small>
          {t(
            'Export settings for Codex or the local Blender renderer.',
            'Exporte as opções para o Codex ou para renderizar localmente com o Blender.',
          )}
        </small>
        <FacadeStudy save={save} source={source} compile={compile} disabled={disabled} />
        <JunctionStudy model={model} disabled={disabled} />
        <form
          key={String(sample)}
          onSubmit={(event) => {
            event.preventDefault()
            const {
              level,
              assets,
              catalogue,
              enhance,
              swatch,
              observed,
              target,
              temperature,
              ...form
            } = Object.fromEntries(new FormData(event.currentTarget))
            const settings = {
              ...(sample && form.style === 'realistic' ? lounge : {}),
              ...form,
              ...(form.style === 'realistic' && enhance ? { enhance: true } : {}),
              ...(form.style === 'realistic' && swatch
                ? { calibration: { [String(swatch)]: { observed, target } } }
                : {}),
              catalogue: JSON.parse(String(catalogue)),
              temperature: Number(temperature),
              assets: JSON.parse(String(assets)),
            }
            const job = level ? { ...settings, floor: level } : { ...settings, scope: 'building' }
            const link = document.createElement('a')
            link.href = URL.createObjectURL(
              new Blob([JSON.stringify(job, null, 2)], { type: 'application/json' }),
            )
            link.download = 'settings.json'
            link.click()
            setTimeout(() => URL.revokeObjectURL(link.href), 1000)
          }}
        >
          <label className="study-title">
            {t('Level', 'Piso')}
            <select
              name="level"
              value={renderLevel}
              onChange={(e) => setRenderLevel(e.target.value)}
            >
              <option value="">{t('Whole building', 'Edifício completo')}</option>
              {model.floors.map((f) => (
                <option key={f.name}>{f.name}</option>
              ))}
            </select>
          </label>
          <label className="study-title">
            {t('Camera', 'Câmara')}
            <select name="view">
              {[
                ...new Set([
                  ...Array.from(
                    source.matchAll(/^[ \t]*\/\/[ \t]*@camera[ \t]+([A-Za-z][\w-]{0,47})[ \t]+/gm),
                    (m) => m[1]!,
                  ),
                  'exterior',
                  'axon',
                  'top',
                  'north',
                  'south',
                  'east',
                  'west',
                ]),
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="study-title">
            {t('Style', 'Estilo')}
            <select name="style" value={style} onChange={(e) => setStyle(e.target.value)}>
              <option value="realistic">{t('Realistic', 'Realista')}</option>
              <option value="clay">{t('Clay', 'Argila')}</option>
              <option value="depth">{t('Depth', 'Profundidade')}</option>
            </select>
          </label>
          <label className="study-title">
            {t('Resolution', 'Resolução')}
            <select name="resolution">
              <option value="preview">1024 × 768</option>
              <option>1080p</option>
              <option value="4k">4K</option>
            </select>
          </label>
          <label className="study-title">
            {t('Quality', 'Qualidade')}
            <select name="quality">
              <option value="draft">{t('Draft', 'Rascunho')}</option>
              <option value="final">Final</option>
            </select>
          </label>
          <label className="study-title">
            {t('Profile', 'Perfil')}
            <select name="profile" defaultValue={sample ? 'interior' : 'exterior'}>
              <option value="exterior">{t('Architectural exterior', 'Exterior arquitetónico')}</option>
              <option value="standard">{t('Standard', 'Normal')}</option>
              <option value="interior">Interior</option>
              <option value="presentation">{t('Presentation', 'Apresentação')}</option>
            </select>
          </label>
          <label className="study-title">
            {t('White balance · K', 'Balanço de brancos · K')}
            <input
              name="temperature"
              type="number"
              min="2000"
              max="10000"
              required
              defaultValue={sample ? lounge.temperature : 6500}
            />
          </label>
          {style === 'realistic' && (
            <>
              <details>
                <summary>{t('Material calibration', 'Calibração de materiais')}</summary>
                <small>
                  {t(
                    'Match a rendered swatch to a reference under the same light.',
                    'Compare uma amostra renderizada com a referência sob a mesma luz.',
                  )}
                </small>
                <select name="swatch" aria-label={t('Material', 'Material')}>
                  <option value="">{t('Off', 'Desligado')}</option>
                  {model.materials.map((m) => (
                    <option key={m.id}>{m.id}</option>
                  ))}
                </select>
                <label className="study-title">
                  {t('Observed', 'Observada')}
                  <input type="color" name="observed" defaultValue="#bf9062" />
                </label>
                <label className="study-title">
                  {t('Reference', 'Referência')}
                  <input type="color" name="target" defaultValue="#b28861" />
                </label>
              </details>
              <label>
                <input type="checkbox" name="enhance" />
                {t('Local AI · separate copy with masks', 'IA local · cópia separada com máscaras')}
              </label>
              <small>{t("After rendering, prepare a generative review in the CLI. No automatic upload.", "Após renderizar, prepare a revisão generativa na linha de comandos. Sem envio automático.")}</small>
            </>
          )}
          <RenderAssets sample={sample} viewer={viewer} level={renderLevel} />
          <button type="submit" disabled={disabled}>
            {t('Download settings', 'Descarregar opções')}
          </button>
        </form>
      </section>
      <section>
        <div className="study-title">
          <strong>{t('3D dimensions', 'Medidas 3D')}</strong>
          <select
            aria-label={t('3D dimensions', 'Medidas 3D')}
            value={dimensions}
            onChange={(e) => measure(e.target.value as ViewStudy['dimensions'])}
          >
            <option value="off">{t('Off', 'Desligado')}</option>
            <option value="model">{t('Visible model', 'Modelo visível')}</option>
            <option value="selection">{t('Selection', 'Seleção')}</option>
          </select>
        </div>
        {dimensions !== 'off' && (
          <small>
            {t(
              'Axis-aligned mesh bounds in metres. Select a model element for its extents.',
              'Limites da geometria nos eixos, em metros. Selecione um elemento para ver as medidas.',
            )}
          </small>
        )}
      </section>
      <section>
        <label className="study-title">
          <strong>{t('Sun and shadows', 'Sol e sombras')}</strong>
          <input type="checkbox" checked={sun} onChange={(e) => light(e.target.checked)} />
        </label>
        <div className="study-grid">
          {(['latitude', 'longitude', 'north'] as const).map((field, i) => (
            <label key={field}>
              {[t('Latitude', 'Latitude'), t('Longitude', 'Longitude'), t('North °', 'Norte °')][i]}
              <input
                type="number"
                step="any"
                value={Number.isFinite(s[field]) ? s[field] : ''}
                onChange={(e) => patch({ [field]: e.target.valueAsNumber })}
              />
            </label>
          ))}
          <label>
            {t('Time zone', 'Fuso horário')}
            <input
              value={zone}
              onChange={(e) => {
                editZone(e.target.value)
                patch({ zone: e.target.value })
              }}
            />
          </label>
          <label>
            {t('Date', 'Data')}
            <input type="date" value={s.date} onChange={(e) => patch({ date: e.target.value })} />
          </label>
          <label>
            {t('Local time', 'Hora local')}
            <input
              type="time"
              value={clock(s.minute)}
              onChange={(e) => {
                if (e.target.value) patch({ minute: e.target.valueAsNumber / 60000 })
              }}
            />
          </label>
        </div>
        <small>
          {t(
            'North turns clockwise from +Y. The default location is Santa Maria da Feira.',
            'Norte no sentido horário a partir de +Y. Local inicial em Santa Maria da Feira.',
          )}
        </small>
        <input
          aria-label={t('Time of day', 'Hora do dia')}
          type="range"
          min="0"
          max="1439"
          step="1"
          value={s.minute}
          onChange={(e) => patch({ minute: e.target.valueAsNumber })}
        />
        {calc ? (
          <>
            <div className="day-times">
              <div>
                {t('Sunrise', 'Nascer do sol')}
                <b>{clock(calc.sunrise)}</b>
              </div>
              <div>
                {t('Sunset', 'Pôr do sol')}
                <b>{clock(calc.sunset)}</b>
              </div>
            </div>
            <p>
              {t('Azimuth', 'Azimute')} {calc.azimuth.toFixed(1)}° · {t('Altitude', 'Altura')}{' '}
              {calc.elevation.toFixed(1)}°
            </p>
            <div className="annual" aria-label={t('Daylight by month', 'Luz por mês')}>
              {annual.map(
                (d) =>
                  d && (
                    <button
                      key={d.date}
                      aria-label={d.date}
                      aria-pressed={s.date.slice(0, 7) === d.date.slice(0, 7)}
                      title={d.date + ' · ' + clock(d.sunrise) + ' – ' + clock(d.sunset)}
                      onClick={() => patch({ date: d.date })}
                    >
                      <span>
                        <i
                          style={{
                            bottom: (100 * (d.sunrise ?? 0)) / 1440 + '%',
                            height:
                              (100 *
                                (d.sunrise !== null && d.sunset !== null
                                  ? Math.max(0, d.sunset - d.sunrise)
                                  : d.polarDay
                                    ? 1440
                                    : 0)) /
                                1440 +
                              '%',
                          }}
                        />
                      </span>
                      {Number(d.date.slice(5, 7))}
                    </button>
                  ),
              )}
            </div>
            <small>
              {t(
                'Daylight on the 21st · select a month. Approximate, flat horizon.',
                'Luz no dia 21 · selecione um mês. Estimativa com horizonte plano.',
              )}
            </small>
          </>
        ) : (
          <p role="alert">
            {t(
              'Check location, date and local time including DST.',
              'Verifique local, data e hora, incluindo a hora de verão.',
            )}
          </p>
        )}
      </section>
      <section>
        <label className="study-title">
          <strong>{t('Column compression', 'Compressão dos pilares')}</strong>
          <input type="checkbox" checked={pressure} onChange={(e) => paint(e.target.checked)} />
        </label>
        <small>
          {t(
            'Enter axial force in kN. Average stress = force / gross area. No load distribution, buckling or capacity checks.',
            'Introduza a força axial em kN. Tensão média = força / área bruta. Sem distribuição de cargas, encurvadura ou verificação de resistência.',
          )}
        </small>
        {!rows.length ? (
          <p>{t('No columns. Try Team.arq.', 'Sem pilares. Experimente Team.arq.')}</p>
        ) : (
          <>
            {pressure && (
              <div className="stress-key">
                0 <span /> {+peak.toFixed(3)} MPa
              </div>
            )}
            {rows.map((r) => (
              <div key={r.key} className="stress-line">
                <button onClick={() => viewer.current?.highlight(r.key, true)}>{r.key}</button>
                <input
                  aria-label={r.key + ' kN'}
                  type="number"
                  min="0"
                  step="any"
                  placeholder="kN"
                  value={r.loadKN ?? ''}
                  onChange={(e) => {
                    const loadsKN = { ...s.loadsKN },
                      value = e.target.valueAsNumber
                    if (!e.target.value) delete loadsKN[r.key]
                    else if (
                      value >= 0 &&
                      value <= Number.MAX_SAFE_INTEGER &&
                      Number.isFinite(value / r.areaM2)
                    )
                      loadsKN[r.key] = value
                    patch({ loadsKN })
                  }}
                />
                <span>{r.stressMPa === null ? '—' : r.stressMPa.toFixed(3)} MPa</span>
              </div>
            ))}
            <small>
              {t(
                'Grey = no load entered. Colours show relative values only. No safety assessment.',
                'Cinzento indica carga em falta. As cores são relativas e não avaliam a segurança.',
              )}
            </small>
          </>
        )}
      </section>
      <section>
        <strong>{t('Responsibilities', 'Responsabilidades')}</strong>
        {Object.entries(s.responsible).map(([k, v]) => (
          <div className="owner" key={k}>
            <button
              onClick={() => {
                select(k)
                name(v)
              }}
            >
              {k} · {v}
            </button>
            <button aria-label={t('Remove ', 'Remover ') + k} onClick={() => assign(k, '')}>
              ×
            </button>
          </div>
        ))}
        <div className="study-grid">
          <label>
            {t('Area', 'Área')}
            <input list="areas" value={area} onChange={(e) => select(e.target.value)} />
          </label>
          <datalist id="areas">
            {Array.from(
              new Set([
                'Architecture',
                'Structure',
                'Services',
                ...model.floors.map((f) => f.name),
                selected,
              ]),
            ).map((k) => (
              <option key={k} value={k} />
            ))}
          </datalist>
          <label>
            {t('Responsible', 'Responsável')}
            <input value={person} onChange={(e) => name(e.target.value)} />
          </label>
        </div>
        <button
          disabled={!area.trim() || !person.trim()}
          onClick={() => {
            assign(area.trim(), person)
            name('')
          }}
        >
          {t('Assign', 'Atribuir')}
        </button>
      </section>
      <button className="primary" disabled={disabled || !calc} onClick={apply}>
        {t('Apply settings to .arq', 'Aplicar configurações ao .arq')}
      </button>
      <small>
        {notice ||
          t(
            'Apply before editing or saving the source.',
            'Aplique antes de editar ou guardar a fonte.',
          )}
      </small>
    </div>
  )
}
