import { Controls, LayerPicker, TinMap, type Layers } from './SurveyDxf'
import { surveyDxfLayers, type SurveyLayer } from '../sdk/survey-dxf'
import dxfDemo from '../examples/topography.dxf?raw'
import controlDemo from '../examples/topography-controls.csv?raw'
import { useEffect, useRef, useState } from 'react'
import { inspectSurvey } from '../sdk/survey-import'
import type { SurveyUnit } from '../sdk/survey-points'
import type { Model, Result } from '../sdk/model'
import { t } from '../web/locale'
import demo from '../examples/topography-2026-12-10.csv?raw'
import previousDemo from '../examples/topography-2026-09-10.xyz?raw'

function message(e: unknown) {
  const raw = e instanceof Error ? e.message : String(e)
  const labels: Record<string, string> = {
    'TIN topology changed. Review the proposed surface before replacing it.':
      'A topologia da TIN mudou. Reveja a proposta antes de substituir a superfície.',
    'Terrain exceeds 256 KiB. Reduce the survey extent.':
      'O modelo excede 256 KiB. Reduza a área exportada do levantamento.',
    'Select DXF survey layers': 'Selecione as layers do levantamento DXF.',
    'Missing DXF coordinate or elevation': 'Falta uma coordenada ou cota DXF no grupo',
    'Variable elevation on contour': 'Curva de nível com cotas diferentes',
    'Use straight DXF geometry in world XY': 'Use segmentos retos no plano XY mundial',
    'Crossing DXF lines need a shared vertex': 'As linhas DXF cruzam-se sem vértice comum',
    'Elevation conflict on segment': 'Cota incompatível com o segmento',
    'Conflicting XY (mm)': 'Cotas diferentes na posição XY (mm)',
    'Invalid control date': 'Indique a data dos pontos de controlo.',
    'Control overlaps a survey vertex':
      'Um controlo coincide com um vértice do levantamento. Use pontos independentes.',
    'Unsupported DXF units': 'Exporte o DXF em m, cm ou mm.',
    'Specify consistent m, cm or mm units':
      'Confirme a unidade de cada ficheiro (m, cm ou mm). Sem cabeçalho, selecione a unidade manualmente.',
    'Use ISO dates in chronological order':
      'Defina datas válidas. A data anterior deve preceder o levantamento atual.',
    'Use a positive search radius in metres': 'Indique um raio positivo em metros.',
    'Need three non-collinear points':
      'Indique pelo menos três pontos que não estejam todos alinhados.',
    'Grid is too narrow for this inset': 'Reduza o recuo ou o número de linhas e colunas.',
    'Expected X Y Z or named coordinates':
      'Use três colunas X Y Z ou identifique as coordenadas no cabeçalho.',
    'Reduce grid or survey density': 'Reduza a densidade da grelha ou do levantamento.',
    'Conflicting XY at line': 'Cotas diferentes para a mesma posição XY na linha',
    'Check origin and units at line': 'Verifique a origem e a unidade na linha',
    'Invalid coordinate at line': 'Coordenada inválida na linha',
    'Unexpected columns at line': 'Número de colunas inesperado na linha',
  }
  for (const [key, label] of Object.entries(labels))
    if (raw.startsWith(key)) return t(raw, label + raw.slice(key.length))
  return raw
}
type Preview = Awaited<ReturnType<typeof inspectSurvey>>
const round = (v: number) => Number(v.toFixed(2))
function MapPreview({ preview }: { preview: Preview }) {
  const { report: r, points } = preview
  const x0 = r.xs[0]!,
    y0 = r.ys[0]!
  const w = r.xs.at(-1)! - x0,
    h = r.ys.at(-1)! - y0
  const scale = Math.min(272 / w, 145 / h)
  const X = (x: number) => 150 + (x - x0 - w / 2) * scale,
    Y = (y: number) => 86 - (y - y0 - h / 2) * scale
  const radius = Math.min(5, 45 / Math.max(r.xs.length, r.ys.length))
  return (
    <svg
      viewBox="0 0 300 175"
      style={{ width: '100%', background: '#f1f7f6', borderRadius: 8 }}
      aria-label={t('Survey coverage', 'Cobertura do levantamento')}
    >
      {r.ys.map((y) => (
        <path key={y} d={'M' + X(x0) + ' ' + Y(y) + 'h' + w * scale} stroke="#acbfbb" />
      ))}
      {r.xs.map((x) => (
        <path key={x} d={'M' + X(x) + ' ' + Y(y0) + 'v-' + h * scale} stroke="#acbfbb" />
      ))}
      {points.map(([x, y, z], i) => (
        <circle key={i} cx={X(x)} cy={Y(y)} r="2" fill="#466576">
          <title>{[x, y, z].join(', ')}</title>
        </circle>
      ))}
      {r.cells.map(({ x, y, observation: o, deltaMm }, i) => (
        <g key={i} transform={'translate(' + X(x) + ' ' + Y(y) + ')'}>
          <title>
            {[x, y, o?.z ?? '—'].join(', ')} mm · Δ {deltaMm ?? '—'} mm
          </title>
          {o ? (
            <circle
              r={radius}
              fill={o.method === 'measured' ? '#087964' : '#c47a15'}
              stroke="#fff"
            />
          ) : (
            <path stroke="#b53a19" strokeWidth="2" d="M-4 -4L4 4M4 -4L-4 4" />
          )}
          {r.cells.length <= 25 && w * scale > 75 && h * scale > 70 && (
            <text
              x="8"
              y={y === y0 ? -6 : 13}
              fill="#28444a"
              fontSize="10"
              textAnchor={x === r.xs.at(-1) ? 'end' : 'start'}
            >
              {o?.z ?? '?'}
            </text>
          )}
        </g>
      ))}
    </svg>
  )
}
function Unit({ name }: { name: string }) {
  return (
    <select name={name} aria-label={t('Units', 'Unidades')}>
      <option value="">{t('Header', 'Cabeçalho')}</option>
      {['m', 'cm', 'mm'].map((u) => (
        <option key={u}>{u}</option>
      ))}
    </select>
  )
}
export function SurveyImport({
  model,
  source,
  save,
  compile,
  disabled,
}: {
  model: Model
  source: string
  save: (s: string) => void
  compile: (s: string) => Result
  disabled: boolean
}) {
  const grid = model.routingMm?.terrain
  const [preview, setPreview] = useState<Preview | null>(null),
    [error, warn] = useState(''),
    [busy, wait] = useState(false)
  const version = useRef(0),
    form = useRef<HTMLFormElement>(null)
  const invalidate = () => {
    version.current++
    setPreview(null)
    warn('')
    wait(false)
  }
  useEffect(invalidate, [source])
  const r = preview?.report
  const [inventory, setInventory] = useState<Layers | null>(null)
  const [selection, choose] = useState<SurveyLayer[]>([])
  const [storeTin, setTin] = useState(!!grid?.tin)
  const native = !!grid?.tin || storeTin
  const upload = useRef(0)
  // Never reuse hidden synthetic controls or a demo alignment for a field file.
  const demoFields = useRef(new Set<string>())
  const input = (key: string) => form.current!.elements.namedItem(key) as HTMLInputElement
  async function scan(file?: File) {
    for (const name of demoFields.current) {
      const el = input(name)
      el.value = el instanceof HTMLSelectElement ? el.options[0]!.value : el.defaultValue
    }
    demoFields.current.clear()
    const id = ++upload.current
    setTin(!!grid?.tin || !!file?.name.toLowerCase().endsWith('.dxf'))
    setInventory(null)
    choose([])
    if (!file?.name.toLowerCase().endsWith('.dxf')) return
    try {
      if (file.size > 8388608) throw Error(t('DXF limit is 8 MiB', 'O limite do DXF é 8 MiB'))
      const info = surveyDxfLayers(await file.text())
      if (id === upload.current) setInventory(info)
    } catch (e) {
      if (id === upload.current) warn(message(e))
    }
  }
  async function run(layers = selection, useTin = native) {
    const current = ++version.current
    const data = new FormData(form.current!)
    const number = (id: string) => {
      const a = data.get(id)
      if (typeof a !== 'string' || !a.trim())
        throw Error(t('Required field', 'Campo obrigatório') + ' · ' + id)
      return Number(a)
    }
    const units = (id: string) => (data.get(id) ? { unit: data.get(id) as SurveyUnit } : {})
    const file = data.get('file') as File,
      old = data.get('previous') as File,
      controls = data.get('controls') as File,
      dxf = file.name.toLowerCase().endsWith('.dxf')
    wait(true)
    warn('')
    setPreview(null)
    try {
      if (dxf && file.size > 8388608)
        throw Error(t('DXF limit is 8 MiB', 'O limite do DXF é 8 MiB'))
      if (
        !file?.size ||
        (!dxf && file.size > 1048576) ||
        old.size > 1048576 ||
        controls.size > 1048576
      )
        throw Error(t('Select a point file up to 1 MiB', 'Escolha um ficheiro de pontos até 1 MiB'))
      const proposal = await inspectSurvey(
        source,
        {
          text: await file.text(),
          storage: useTin ? 'tin' : 'grid',
          ...(dxf ? { dxfLayers: layers } : {}),
          ...(controls.size
            ? {
                controls: {
                  text: await controls.text(),
                  date: String(data.get('controlDate')),
                  ...units('controlUnit'),
                },
              }
            : {}),
          date: String(data.get('date')),
          ...units('unit'),
          vertical: data.get('vertical') === 'absolute' ? 'absolute' : 'relative',
          origin: [number('x'), number('y')],
          rotationDeg: number('angle'),
          offsetM: number('offset'),
          radiusM: number('radius'),
          ...(old.size
            ? {
                previous: {
                  text: await old.text(),
                  date: String(data.get('earlier')),
                  ...units('oldUnit'),
                },
              }
            : {}),
          ...(!grid
            ? {
                create: {
                  floor: String(data.get('floor')),
                  datumM: number('datum'),
                  ...(useTin
                    ? {}
                    : { columns: number('cols'), rows: number('rows'), insetM: number('inset') }),
                  coverMm: number('cover'),
                  separationMm: number('spacing'),
                },
              }
            : {}),
        },
        compile,
      )
      if (current === version.current) setPreview(proposal)
    } catch (e) {
      if (current === version.current) warn(message(e))
    } finally {
      if (current === version.current) wait(false)
    }
  }
  function example(dxf = false) {
    ++upload.current
    const layers: SurveyLayer[] = dxf
      ? [
          { layer: 'COTAS', role: 'points' },
          { layer: 'CURVAS', role: 'contour' },
          { layer: 'TALUDE', role: 'breakline' },
        ]
      : []
    setInventory(dxf ? surveyDxfLayers(dxfDemo) : null)
    choose(layers)
    demoFields.current = new Set(['previous', 'controls'])
    for (const [id, file, text] of [
      ['file', dxf ? 'topography.dxf' : '2026-12-10.csv', dxf ? dxfDemo : demo],
      ['previous', '2026-09-10.xyz', dxf ? '' : previousDemo],
      ['controls', 'controls.csv', dxf ? controlDemo : ''],
    ] as const) {
      const dt = new DataTransfer()
      if (text) dt.items.add(new File([text], file))
      input(id).files = dt.files
    }
    for (const [k, v] of Object.entries({
      date: '2026-12-10',
      earlier: dxf ? '' : '2026-09-10',
      controlDate: dxf ? '2026-12-11' : '',
      controlUnit: '',
      unit: '',
      oldUnit: 'm',
      x: '50000',
      y: '150000',
      angle: '0',
      offset: '0',
      vertical: 'absolute',
      radius: '8',
      ...(!grid ? { datum: '125', cols: '3', rows: '3', inset: '0' } : {}),
    })) {
      input(k).value = v
      demoFields.current.add(k)
    }
    setTin(dxf || !!grid?.tin)
    void run(layers, dxf || !!grid?.tin)
  }
  const field = (id: string, label: string, value: number) => (
    <label>
      {label}
      <input type="number" step="any" name={id} required defaultValue={value} />
    </label>
  )
  return (
    <details className="topo" data-survey open={!grid ? true : undefined}>
      <summary>
        {t('Import survey · DXF / XYZ / CSV', 'Importar levantamento · DXF / XYZ / CSV')}
      </summary>
      <form
        ref={form}
        onChangeCapture={(e) => {
          demoFields.current.delete(e.target.name)
          invalidate()
        }}
        onSubmit={(e) => {
          e.preventDefault()
          void run()
        }}
      >
        <label className="wide">
          {t('Current survey', 'Levantamento atual')}
          <input
            type="file"
            name="file"
            required
            accept=".dxf,.xyz,.csv,.txt"
            onChange={(e) => void scan(e.target.files?.[0])}
          />
        </label>
        <input
          aria-label={t('Survey date', 'Data do levantamento')}
          name="date"
          type="date"
          required
        />
        <Unit name="unit" />
        <label className="wide">
          {t('Storage in .arq', 'Geometria no .arq')}
          <select
            name="storage"
            disabled={!!grid?.tin}
            value={native ? 'tin' : 'grid'}
            onChange={(e) => setTin(e.target.value === 'tin')}
          >
            <option value="tin">{t('Native TIN', 'TIN nativa')}</option>
            <option value="grid">{t('Sampled grid', 'Grelha amostrada')}</option>
          </select>
        </label>
        {inventory && <LayerPicker info={inventory} selection={selection} change={choose} />}
        <details className="wide">
          <summary>{t('Independent controls', 'Controlos independentes')} · XYZ / CSV</summary>
          <div className="settings">
            <label className="wide">
              {t('Control file', 'Ficheiro de controlo')}
              <input type="file" name="controls" accept=".xyz,.csv,.txt" />
            </label>
            <input
              aria-label={t('Control date', 'Data de controlo')}
              name="controlDate"
              type="date"
            />
            <Unit name="controlUnit" />
          </div>
        </details>
        <details className="wide">
          <summary>
            {t('Earlier survey and alignment', 'Levantamento anterior e alinhamento')}
          </summary>
          <div className="settings">
            <label className="wide">
              {t('Optional baseline', 'Referência opcional')}
              <input type="file" name="previous" accept=".xyz,.csv,.txt" />
            </label>
            <input aria-label={t('Earlier date', 'Data anterior')} name="earlier" type="date" />
            <Unit name="oldUnit" />
            {field('x', t('Origin X (m)', 'Origem X (m)'), 0)}
            {field('y', t('Origin Y (m)', 'Origem Y (m)'), 0)}
            {field('angle', t('Rotation (°)', 'Rotação (°)'), 0)}
            {field('offset', t('Z shift (m)', 'Ajuste Z (m)'), 0)}
          </div>
        </details>
        <label>
          {t('Levels', 'Cotas')}
          <select name="vertical">
            <option value="absolute">{t('Absolute', 'Absolutas')}</option>
            <option value="relative">{t('Floor relative', 'Relativas ao piso')}</option>
          </select>
        </label>
        {field('radius', t('Radius (m)', 'Raio (m)'), 8)}
        {!grid && (
          <>
            <label>
              {t('Floor', 'Piso')}
              <select name="floor">
                {model.floors.map((f) => (
                  <option key={f.name}>{f.name}</option>
                ))}
              </select>
            </label>
            {field('datum', t('Datum (m)', 'Cota zero (m)'), 0)}
            <div className="wide" hidden={native}>
              <div className="settings">
                {field('cols', t('Columns', 'Colunas'), 3)}
                {field('rows', t('Rows', 'Linhas'), 3)}
                {field('inset', t('Inset (m)', 'Recuo (m)'), 0)}
              </div>
            </div>
            {field('cover', t('Cover (mm)', 'Recobrimento (mm)'), 200)}
            {field('spacing', t('Spacing (mm)', 'Afastamento (mm)'), 100)}
          </>
        )}
        <button
          type="button"
          data-demo-survey
          disabled={disabled || busy}
          onClick={() => example()}
        >
          {t('Load demo', 'Usar exemplo')} CSV
        </button>
        <button
          type="button"
          data-demo-dxf
          disabled={disabled || busy}
          onClick={() => example(true)}
        >
          {t('Load demo', 'Usar exemplo')} DXF
        </button>
        <button className="primary wide" data-preview-survey disabled={disabled || busy}>
          {t('Preview', 'Pré-visualizar')}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {r && preview && (
        <div className="report" data-survey-result>
          <strong>
            {r.previousDate ??
              (r.created
                ? r.storage === 'tin'
                  ? t('New TIN', 'Nova TIN')
                  : t('New grid', 'Nova grelha')
                : t('Model', 'Modelo'))}{' '}
            → {r.date}
          </strong>
          <small>
            {r.count} {t('points', 'pontos')} · {r.unit} · {r.columns.join(' / ')} · {r.duplicates}{' '}
            {t('duplicates', 'duplicados')}
          </small>
          <small>
            {r.floor} · {t('Datum', 'Cota zero')} {r.datumMm / 1000} m · XY ({r.origin.join(', ')})
            m · {r.rotationDeg}° · ΔZ {r.offsetM} m
          </small>
          {r.tin && <TinMap report={r} />}
          {grid?.tin && r.tin && (
            <small>
              {t('Contours', 'Curvas')} {grid.tin.contours.length} →{' '}
              {r.tin.paths.filter((p) => p.role === 'contour').length} ·{' '}
              {t('Breaklines', 'Linhas de quebra')} {grid.tin.breaklines.length} →{' '}
              {r.tin.paths.filter((p) => p.role === 'breakline').length}
            </small>
          )}
          {r.controls && <Controls controls={r.controls} />}
          {!!r.xs.length && (
            <>
              <strong>
                {r.storage === 'tin'
                  ? t('Coverage of the proposed grid', 'Cobertura da grelha proposta')
                  : t('Grid coverage', 'Cobertura da grelha')}
              </strong>
              <MapPreview preview={preview} />
            </>
          )}
          <span>
            <b style={{ color: '#087964' }}>
              ● {r.measured} {r.tin ? t('matches', 'coincidentes') : t('measured', 'medidos')}
            </b>{' '}
            ·{' '}
            <b style={{ color: '#a9650a' }}>
              ● {r.interpolated} {t('interpolated', 'interpolados')}
            </b>{' '}
            · {r.missing} {t('missing', 'em falta')}
          </span>
          {r.compared > 0 && (
            <span>
              Δ {r.deltaMinMm} … {r.deltaMaxMm} mm · {r.compared}/{r.cells.length}
            </span>
          )}
          {r.fit && (
            <span>
              {t('Grid fit', 'Ajuste da grelha')} · RMS{' '}
              {r.fit.rmsMm === null ? '—' : round(r.fit.rmsMm)} mm · {r.fit.outside}{' '}
              {t('outside grid', 'fora da grelha')}
            </span>
          )}
          {r.after && r.storage === 'tin' && (
            <small>
              {t('Area compared', 'Área comparada')} {round(r.after.areaM2)} m² · TIN{' '}
              {round(r.after.existingAreaM2)} m²
            </small>
          )}
          {r.after && (
            <div className="volumes">
              {t('Cut', 'Escavação')} {r.before ? round(r.before.cutM3) + ' → ' : ''}
              {round(r.after.cutM3)} m³
              <br />
              {t('Fill', 'Aterro')} {r.before ? round(r.before.fillM3) + ' → ' : ''}
              {round(r.after.fillM3)} m³
            </div>
          )}
          {r.missing > 0 ? (
            <p role="alert">
              {t(
                'Incomplete coverage. Check alignment and survey extent.',
                'Cobertura incompleta. Reveja o alinhamento e os pontos disponíveis.',
              )}
            </p>
          ) : (
            <small>
              {r.created
                ? t(
                    'Creates both surfaces at the measured levels.',
                    'Cria ambas as superfícies às cotas do levantamento.',
                  )
                : r.storage === 'tin'
                  ? t(
                      'Replaces the surveyed surface and keeps the proposal and services.',
                      'Substitui a superfície existente e mantém a proposta e as redes.',
                    )
                  : t(
                      'Only existing levels will change.',
                      'Apenas as cotas existentes serão alteradas.',
                    )}
            </small>
          )}
          <div className="settings">
            <button
              onClick={() => {
                const a = document.createElement('a')
                a.href = URL.createObjectURL(
                  new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' }),
                )
                a.download = 'terrain-' + r.date + '.json'
                a.click()
                setTimeout(() => URL.revokeObjectURL(a.href), 2000)
              }}
            >
              {t('Report', 'Relatório')} JSON
            </button>
            <button
              className="primary"
              data-apply-survey
              disabled={disabled || !!r.missing || r.sourceRevision === r.candidateRevision}
              onClick={() => {
                try {
                  save(preview.apply(source))
                  invalidate()
                } catch (e) {
                  warn(message(e))
                }
              }}
            >
              {t('Apply survey', 'Aplicar levantamento')}
            </button>
          </div>
        </div>
      )}
    </details>
  )
}
