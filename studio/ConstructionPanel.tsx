import {Terrain} from './Terrain'
import {Perimeter} from './Perimeter'
import {Foundations} from './Foundations'
import {Crawlspace} from './Crawlspace'
import {Ventilation} from './Ventilation'
import {SiteWalls} from './SiteWalls'
import { FrameJunctions } from './FrameJunctions'
import { Masonry } from './Masonry'
import { Rainfall } from './Rainfall'
import { Stormwater } from './Stormwater'
import { Catchments } from './Catchments'
import { Drainage } from './Drainage'
import { Membranes } from './Membranes'
import { useEffect, useState, type RefObject } from 'react'
import { choices, type System } from '../sdk/facade'
import type { Model, Result } from '../sdk/model'
import { names, phases, assemblySystem } from '../sdk/physical'
import { t } from '../web/locale'
import { standardView, type BuildView, type BuildMode } from '../web/construction-view'
import { configuration, palette, recipe, type Layer } from './construction'

export const modes: Record<BuildMode, string> = {
  architecture: t('Architecture', 'Arquitetura'),
  structure: t('Structure', 'Estrutura'),
  physical: t('Physical construction', 'Construção física'),
  insulation: t('Insulation', 'Isolamento'),
  junctions: t('Frame junctions and openings','Encontros e vãos'),
  masonry: t('Frame and masonry','Pórtico e alvenaria'),
  rainfall: t('Rainfall and capacity', 'Precipitação e capacidade'),
  siteWalls:t('Site walls and fences','Muros e vedações'),
  terrain:t('Terrain and buried services','Terreno e redes enterradas'),
  perimeter:t('Foundation waterproofing and drainage','Impermeabilização e drenagem periférica'),
  foundation:t('Foundations and service openings','Fundações e atravessamentos'),
  crawlspace:t('Ventilated crawl spaces','Desvãos sanitários'),
  ventilation:t('WC extraction and ventilation','Extração de WC e VMC'),
  stormwater: t('Stormwater network', 'Rede de águas pluviais'),
  catchments: t('Catchments & skylights', 'Bacias pluviais e claraboias'),
  drainage: t('Roof drainage', 'Drenagem pluvial'),
  waterproofing: t('Waterproofing', 'Impermeabilização'),
  services: t('Services', 'Instalações'),
  exploded: t('Exploded layers', 'Camadas separadas'),
  sequence: t('Construction sequence', 'Sequência construtiva'),
}
const storage = 'arqon.studio.wall-recipes.1'
type Preset = { name: string; layers: Layer[] }
function presets(): Preset[] {
  try {
    const rows = JSON.parse(localStorage.getItem(storage) ?? '[]')
    return Array.isArray(rows)
      ? rows.filter(
          (p) =>
            typeof p?.name === 'string' &&
            Array.isArray(p.layers) &&
            p.layers.every((v: Layer) => typeof v?.material === 'string' && Number.isInteger(v.mm)),
        )
      : []
  } catch {
    return []
  }
}
export function ConstructionPanel({
  model,
  selected,
  source,
  compile,
  save,
  view,
  change,
  host,
  disabled,
}: {
  model: Model
  selected: string
  source: string
  compile: (s: string) => Result
  save: (s: string) => void
  view: BuildView
  change: (v: BuildView) => void
  host: RefObject<HTMLDivElement | null>
  disabled: boolean
}) {
  const [scope, setScope] = useState('building'),
    [level, setLevel] = useState(''),
    [wall, setWall] = useState(''),
    [catalog, setCatalog] = useState('masonry'),
    [layers, setLayers] = useState(() => recipe('masonry')),
    [notice, tell] = useState(''),
    [saved, store] = useState(presets),
    [name, rename] = useState(''),
    [stats, statsTo] = useState('')
  const floor = model.floors.find((f) => f.name === level) ?? model.floors[0]!
  const target = floor.walls.find((w) => w.id === wall) ?? floor.walls[0]
  const assigned = new Map<string, number>()
  for (const f of model.floors) {
    if (scope !== 'building' && f !== floor) continue
    for (const w of f.walls) {
      if (scope === 'wall' ? w !== target : w.sides.length !== 1) continue
      const k = assemblySystem(model, w)
      const title = k ? names[k] : (w.assembly ?? t('No assembly', 'Sem composição'))
      assigned.set(title, (assigned.get(title) ?? 0) + 1)
    }
  }
  const thickness = layers.reduce((v, l) => v + l.mm, 0)
  const valid =
    layers.length > 0 && layers.every((l) => Number.isInteger(l.mm) && l.mm > 0 && l.mm <= 5000)
  useEffect(() => {
    const canvas = host.current?.querySelector<HTMLCanvasElement>('canvas[data-construction]')
    if (!canvas) return
    const update = () =>
      statsTo(
        canvas.dataset.buildVisible === '0'
          ? t(
              'No matching elements on visible floors.',
              'Sem elementos compatíveis nos pisos visíveis.',
            )
          : Number(canvas.dataset.buildFallback) > 0
            ? t(
                'Detail limit reached. Remaining walls use layers.',
                'Limite de peças atingido. Restantes paredes por camadas.',
              )
            : Number(canvas.dataset.buildPieces) > 0
              ? canvas.dataset.buildPieces + t(' physical pieces', ' peças físicas')
              : '',
      )
    const observer = new MutationObserver(update)
    observer.observe(canvas, {
      attributes: true,
      attributeFilter: ['data-build-visible', 'data-build-pieces', 'data-build-fallback'],
    })
    update()
    return () => observer.disconnect()
  }, [host])
  useEffect(() => {
    if (scope !== 'wall') return
    for (const f of model.floors)
      for (const w of f.walls)
        if (f.name + '.' + w.id === selected) {
          setLevel(f.name)
          setWall(w.id)
        }
  }, [selected, scope])
  function edit(next: Layer[]) {
    setLayers(next)
    setCatalog('')
    tell('')
  }
  function choose(k: string) {
    if (!k) return
    if (k.startsWith('project:'))
      setLayers(
        model.assemblies
          .find((a) => a.id === k.slice(8))!
          .layers.map((l) => ({
            material: l.material,
            project: true,
            mm: +(l.thickness * 1000).toFixed(4),
          })),
      )
    else if (k.startsWith('saved:')) setLayers(saved[Number(k.slice(6))]!.layers)
    else setLayers(recipe(k as System))
    setCatalog(k)
    tell('')
  }
  const [lastSource, setLastSource] = useState(source)
  useEffect(() => {
    if (source !== lastSource) {
      tell('')
      setLastSource(source)
    }
  }, [source, lastSource])
  function apply() {
    try {
      const proposed = configuration(
        source,
        model,
        scope === 'building'
          ? {}
          : scope === 'floor'
            ? { floor: floor.name }
            : { floor: floor.name, wall: target!.id },
        layers,
        compile,
      )
      if (proposed.next !== source) save(proposed.next)
      setLastSource(proposed.next)
      if (proposed.wallName) setWall(proposed.wallName)
      tell(
        proposed.id +
          ' · ' +
          (proposed.wallName ?? proposed.targets.join(', ')) +
          ' · ' +
          (proposed.next === source
            ? t('Already applied', 'Já aplicada')
            : t('Applied · Undo available', 'Aplicada · Pode anular')),
      )
    } catch (e) {
      tell(String(e))
    }
  }
  return (
    <div className="build-panel studies">
      <section>
        <strong>{t('Construction', 'Construção')}</strong>
        <label>
          {t('Viewport mode', 'Modo de visualização')}
          <select
            id="build-mode"
            value={view.mode}
            onChange={(e) => change({ ...view, mode: e.target.value as BuildMode })}
          >
            {Object.entries(modes).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {view.mode === 'exploded' && (
          <label>
            {t('Layer spacing', 'Separação')} · {view.gap} mm
            <input
              type="range"
              min="0"
              max="350"
              step="10"
              value={view.gap}
              onChange={(e) => change({ ...view, gap: +e.target.value })}
            />
          </label>
        )}
        {view.mode === 'sequence' && (
          <label>
            {t('Show through', 'Mostrar até')}
            <select
              id="build-phase"
              value={view.phase}
              onChange={(e) => change({ ...view, phase: +e.target.value })}
            >
              {phases.map((p, i) => (
                <option value={i} key={p}>
                  {i + 1} · {t(['Structure', 'Enclosure', 'Insulation', 'Finishes'][i]!, p)}
                </option>
              ))}
            </select>
          </label>
        )}
        {view.mode !== 'architecture' && (
          <>
            <small>
              {stats ||
                t(
                  'Study view · assemblies and identified layers',
                  'Vista de estudo · composições e camadas identificadas',
                )}
            </small>
            <button onClick={() => change(standardView)}>
              {t('Restore architecture', 'Repor arquitetura')}
            </button>
          </>
        )}
      </section>
      {view.mode === 'junctions' && (
        <FrameJunctions model={model} source={source} view={view} change={change} compile={compile} save={save} disabled={disabled}/>
      )}
      {view.mode === 'masonry' && (
        <Masonry model={model} source={source} compile={compile} save={save} disabled={disabled} />
      )}
      {view.mode === 'rainfall' && (
        <Rainfall model={model} source={source} compile={compile} save={save} disabled={disabled} />
      )}
      {view.mode==='siteWalls'&&<SiteWalls model={model} view={view} change={change} source={source} save={save} compile={compile} disabled={disabled}/>}
      {view.mode==='terrain'&&<Terrain model={model} selected={selected} view={view} change={change} source={source} save={save} compile={compile} disabled={disabled}/>}
      {view.mode==='perimeter'&&<Perimeter model={model} selected={selected} source={source} save={save} compile={compile} disabled={disabled}/>}
      {view.mode==='foundation'&&<Foundations model={model} selected={selected} source={source} save={save} compile={compile} disabled={disabled}/>}
      {view.mode==='crawlspace'&&<Crawlspace model={model} source={source} save={save} compile={compile} disabled={disabled}/>}
      {view.mode==='ventilation'&&<Ventilation model={model} source={source} save={save} compile={compile} disabled={disabled}/>}
      {view.mode === 'stormwater' && (
        <Stormwater
          model={model}
          source={source}
          compile={compile}
          save={save}
          disabled={disabled}
        />
      )}
      {view.mode === 'catchments' && (
        <Catchments
          model={model}
          source={source}
          compile={compile}
          save={save}
          disabled={disabled}
        />
      )}
      {view.mode === 'drainage' && (
        <Drainage model={model} source={source} compile={compile} save={save} disabled={disabled} />
      )}
      {view.mode === 'waterproofing' && (
        <Membranes
          model={model}
          source={source}
          compile={compile}
          save={save}
          disabled={disabled}
        />
      )}
      <section>
        <strong>{t('Wall configuration', 'Configuração de paredes')}</strong>
        <label>
          {t('Apply to', 'Aplicar a')}
          <select
            id="build-scope"
            value={scope}
            onChange={(e) => {
              setScope(e.target.value)
              tell('')
            }}
          >
            <option value="building">
              {t('Building · exterior defaults', 'Edifício · exteriores')}
            </option>
            <option value="floor">{t('Floor · exterior default', 'Piso · exteriores')}</option>
            <option value="wall">{t('Individual wall', 'Parede individual')}</option>
          </select>
        </label>
        {scope !== 'building' && (
          <select
            id="build-floor"
            aria-label={t('Target floor', 'Piso de destino')}
            value={floor.name}
            onChange={(e) => {
              setLevel(e.target.value)
              setWall('')
              tell('')
            }}
          >
            {model.floors.map((f) => (
              <option key={f.name}>{f.name}</option>
            ))}
          </select>
        )}
        {scope === 'wall' ? (
          <>
            <select
              id="build-wall"
              aria-label={t('Target wall', 'Parede de destino')}
              value={target?.id ?? ''}
              onChange={(e) => {
                setWall(e.target.value)
                tell('')
              }}
            >
              {floor.walls.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.id} · {Math.round(w.thickness * 1000)} mm
                </option>
              ))}
            </select>
            <small>
              {target?.assembly ?? t('No assembly', 'Sem composição')} ·{' '}
              {t(
                'Click a wall in 3D. Unnamed sides receive an ID.',
                'Selecione uma parede em 3D. Os lados sem nome recebem um ID.',
              )}
            </small>
          </>
        ) : (
          <small>
            {t(
              'Room-based floors only. Keeps individual wall overrides.',
              'Pisos por compartimentos. Preserva as definições individuais das paredes.',
            )}
          </small>
        )}
        <small id="build-current">
          {t('In model', 'No modelo')} ·{' '}
          {[...assigned].map(([label, count]) => label + ' × ' + count).join(' · ') || '—'}
        </small>
        <label>
          {t('Proposed assembly', 'Composição a aplicar')}
          <select id="build-system" value={catalog} onChange={(e) => choose(e.target.value)}>
            <option value="" disabled>
              {t('Custom', 'Personalizada')}
            </option>
            <optgroup label="Areabranca">
              {choices.map((k) => (
                <option value={k} key={k}>
                  {t(
                    {
                      masonry: 'Masonry',
                      lsf: 'LSF',
                      icf: 'ICF',
                      concrete: 'Reinforced concrete',
                      timber: 'Timber',
                      clt: 'CLT',
                    }[k],
                    names[k],
                  )}
                </option>
              ))}
            </optgroup>
            <optgroup label={t('Project', 'Projeto')}>
              {model.assemblies.map((a) => (
                <option value={'project:' + a.id} key={a.id}>
                  {a.id}
                </option>
              ))}
            </optgroup>
            <optgroup label={t('Local library', 'Biblioteca local')}>
              {saved.map((p, i) => (
                <option value={'saved:' + i} key={i}>
                  {p.name}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <div className="study-title">
          <small>{t('Outside → inside', 'Exterior → interior')}</small>
          <strong>{thickness} mm</strong>
        </div>
        <div className="build-strip">
          {layers.map((l, i) => (
            <span
              key={i}
              title={l.material + ' · ' + l.mm + ' mm'}
              style={{
                flex: Math.max(l.mm, 1),
                background: l.project
                  ? model.materials.find((m) => m.id === l.material)?.color
                  : palette[l.material as keyof typeof palette],
              }}
            />
          ))}
        </div>
        {layers.map((l, i) => (
          <div className="build-layer" key={i}>
            <select
              aria-label={t('Material ', 'Material ') + (i + 1)}
              value={(l.project ? 'project:' : '') + l.material}
              onChange={(e) => {
                const v = e.target.value
                edit(
                  layers.map((q, j) =>
                    i === j
                      ? {
                          ...q,
                          project: v.startsWith('project:'),
                          material: v.replace(/^project:/, ''),
                        }
                      : q,
                  ),
                )
              }}
            >
              {Object.keys(palette).map((k) => (
                <option key={k}>{k}</option>
              ))}
              <optgroup label={t('Project', 'Projeto')}>
                {model.materials.map((m) => (
                  <option value={'project:' + m.id} key={m.id}>
                    {m.id}
                  </option>
                ))}
              </optgroup>
            </select>
            <input
              aria-label={t('Thickness ', 'Espessura ') + (i + 1)}
              type="number"
              min="1"
              max="5000"
              value={l.mm || ''}
              onChange={(e) =>
                edit(layers.map((q, j) => (j === i ? { ...q, mm: +e.target.value } : q)))
              }
            />
            <button
              disabled={!i}
              aria-label={t('Move up ', 'Subir ') + (i + 1)}
              onClick={() => {
                const a = layers.slice()
                a.splice(i - 1, 0, ...a.splice(i, 1))
                edit(a)
              }}
            >
              ↑
            </button>
            <button
              disabled={layers.length === 1}
              aria-label={t('Remove ', 'Remover ') + (i + 1)}
              onClick={() => edit(layers.filter((_, j) => i !== j))}
            >
              ×
            </button>
          </div>
        ))}
        <button
          disabled={layers.length >= 32}
          onClick={() => edit([...layers, { material: 'EPDM', mm: 2 }])}
        >
          + {t('Add layer', 'Adicionar camada')}
        </button>
        <button
          id="build-apply"
          disabled={disabled || !valid || (scope === 'wall' && !target)}
          onClick={apply}
        >
          {t('Apply to project', 'Aplicar ao projeto')}
        </button>
        <small>
          {t(
            'Views use the applied model. Whole millimetres only.',
            'As vistas usam o modelo aplicado. Espessuras em milímetros inteiros.',
          )}
        </small>
        {notice && <p role="status">{notice}</p>}
      </section>
      <section>
        <strong>{t('Local library', 'Biblioteca local')}</strong>
        <input
          placeholder={t('Assembly name', 'Nome da composição')}
          maxLength={60}
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
        <button
          disabled={!valid || !name.trim() || saved.some((p) => p.name === name.trim())}
          onClick={() => {
            try {
              const next = [...saved, { name: name.trim(), layers }]
              localStorage.setItem(storage, JSON.stringify(next))
              store(next)
              rename('')
              tell(t('Saved locally', 'Guardada localmente'))
            } catch (e) {
              tell(String(e))
            }
          }}
        >
          {t('Save a copy', 'Guardar cópia')}
        </button>
        {catalog.startsWith('saved:') && (
          <button
            onClick={() => {
              try {
                const next = saved.filter((_, i) => catalog !== 'saved:' + i)
                localStorage.setItem(storage, JSON.stringify(next))
                store(next)
                setCatalog('')
                tell('')
              } catch (e) {
                tell(String(e))
              }
            }}
          >
            {t('Remove local copy', 'Eliminar cópia local')}
          </button>
        )}
        <small>
          {t(
            'Project materials must exist by ID in the destination.',
            'Os materiais do projeto têm de existir pelo mesmo ID no destino.',
          )}
        </small>
      </section>
    </div>
  )
}
