import { connections, footings } from '../sdk/supports.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { names, phases, physical, type Part } from '../sdk/physical.js'
import { choices, type System } from '../sdk/facade.js'
import { slabs } from '../sdk/details.js'
import type { Model } from '../sdk/model.js'

export function physicalView(
  host: HTMLElement,
  models: Partial<Record<System | 'original', Model>>,
  initial: System,
  pads = footings(''),
) {
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
  root.innerHTML = `<style>
 *{box-sizing:border-box}main{height:100%;display:flex;flex-direction:column;background:#eef0ec;color:#193e37;font:14px/1.45 system-ui;text-align:left}
 header,nav,footer{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 22px;background:#fff}header{justify-content:space-between;border-bottom:1px solid #dfe4df}b{font-size:18px}button,select{background:white;color:inherit;border:1px solid #ced6d2;font:inherit;border-radius:6px;padding:8px;cursor:pointer;max-width:100%}button[aria-pressed=true],#save{background:#116954;color:white;border-color:#116954}nav{gap:6px}label{display:flex;align-items:center;gap:6px}input{accent-color:#116954;max-width:120px}section{flex:1;position:relative;min-height:290px;overflow:hidden}canvas{display:block;width:100%;height:100%}aside,output{position:absolute;background:#fffef9eb;padding:10px 15px;pointer-events:none;border-radius:6px;max-width:95%}aside{top:14px;left:18px}output{bottom:14px;left:18px}footer{justify-content:space-between;font-size:12px}#legend{display:flex;gap:12px;flex-wrap:wrap}i{display:inline-block;width:10px;height:10px;border:1px solid #0002;margin-right:5px}small{color:#47615c} @media(max-width:720px){header,nav,footer{padding:8px;gap:4px}main{font-size:12px}button,select{padding:6px}main{height:auto;min-height:100%}section{min-height:50vh}}
 </style><main><header><b>Arqon · Sistemas construtivos</b><div><select aria-label="Sistema" id="system"></select> <select aria-label="Parede" id="wall"></select> <button id="fit">Enquadrar</button> <button id="save">Exportar JSON</button></div></header>
 <nav><span>Mostrar até</span><div id="steps"></div><label>Separar camadas<input type="range" min="0" max="100" value="0"></label><label><input id="plates" type="checkbox" checked>Lajes</label><select aria-label="Ligações" id="mode"><option value="off">Modelo físico</option><option value="base">Apoios na base</option><option value="top">Lajes e coberturas no topo</option><option value="joints">Encontros de paredes</option></select></nav>
 <section><aside></aside><output>Arraste para rodar · Roda para ampliar · Clique numa peça para a medir</output></section>
 <footer><div id="legend"></div><small>Geometria conceptual · Sem dimensionamento estrutural · Fragmentos gráficos, sem valor de medição comercial</small></footer></main>`
  const get = <E extends HTMLElement = HTMLElement>(s: string) => root.querySelector<E>(s)!
  const mode = get<HTMLSelectElement>('#mode')
  if (pads.length) mode.value = 'base'
  const ink = new T.MeshBasicMaterial()
  let highlights: T.InstancedMesh | undefined,
    descriptions: string[] = [],
    report: ReturnType<typeof connections>
  const system = get<HTMLSelectElement>('#system'),
    wall = get<HTMLSelectElement>('#wall'),
    explode = get<HTMLInputElement>('input'),
    plates = get<HTMLInputElement>('#plates'),
    area = get('section'),
    out = get('output')
  for (const k of choices) if (models[k]) system.add(new Option(names[k], k))
  if (models.original) system.add(new Option('Projeto original', 'original'))
  system.value = models.original ? 'original' : initial
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  })
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  area.append(renderer.domElement)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 0.01, 5000)
  camera.up.set(0, 0, 1)
  const controls = new OrbitControls(camera, renderer.domElement)
  const group = new T.Group()
  const sun = new T.DirectionalLight(0xfff3df, 2.1)
  sun.position.set(6, -6, 9)
  const ambient = new T.HemisphereLight(0xffffff, 0xadb9c6, 1.9)
  ambient.position.set(0, 0, 1)
  scene.add(group, sun, ambient)
  const draw = () => renderer.render(scene, camera)
  controls.addEventListener('change', draw)
  const resize = new ResizeObserver(() => {
    camera.aspect = area.clientWidth / Math.max(1, area.clientHeight)
    camera.updateProjectionMatrix()
    renderer.setSize(area.clientWidth, area.clientHeight, false)
    draw()
  })
  resize.observe(area)
  const cube = new T.BoxGeometry(),
    material = new T.MeshStandardMaterial({ roughness: 0.72 }),
    slabMat = new T.MeshStandardMaterial({ color: 0xbab9b1 })
  let phase = 0,
    model: Model,
    study: ReturnType<typeof physical>,
    visible: Part[] = [],
    mesh: T.InstancedMesh | undefined
  function clear() {
    for (const child of group.children) {
      if (child instanceof T.InstancedMesh) child.dispose()
      else if (child instanceof T.Mesh) child.geometry.dispose()
    }
    group.clear()
  }
  function fit() {
    const bounds = new T.Box3().setFromObject(group)
    if (bounds.isEmpty()) return
    const centre = bounds.getCenter(new T.Vector3())
    const width = bounds.getSize(new T.Vector3()).length()
    const direction = new T.Vector3(0.65, -1.55, 0.65)
    const selected = study.walls.find((w) => w.id === wall.value)
    if (selected) {
      const angle = Math.atan2(selected.to[1] - selected.from[1], selected.to[0] - selected.from[0])
      direction.set(0.22, -selected.flip, 0.18).applyAxisAngle(new T.Vector3(0, 0, 1), angle)
    }
    const distance = (width * (wall.value ? 1.55 : 1.32)) / Math.min(1, camera.aspect)
    camera.position.copy(centre).addScaledVector(direction.normalize(), distance)
    camera.far = Math.max(500, distance * 6)
    camera.updateProjectionMatrix()
    controls.target.copy(centre)
    controls.update()
    draw()
  }
  function rebuild(reset = false) {
    clear()
    explode.disabled = mode.value !== 'off'
    const selected = study.walls.filter((w) => !wall.value || w.id === wall.value)
    visible = selected.flatMap((w) => w.parts.filter((p) => p.phase <= phase))
    mesh = new T.InstancedMesh(cube, material, visible.length)
    const tmp = new T.Object3D(),
      color = new T.Color(),
      legend = new Map<string, string>()
    let i = 0
    for (const w of selected) {
      const angle = Math.atan2(w.to[1] - w.from[1], w.to[0] - w.from[0]),
        c = Math.cos(angle),
        s = Math.sin(angle)
      tmp.rotation.z = angle
      for (const p of w.parts) {
        if (p.phase > phase) continue
        const x = (p.x + p.width / 2) / 1000,
          y =
            ((p.y + p.depth / 2) / 1000 - w.thickness / 2) *
            w.flip *
            (1 + Number(explode.value) / 25)
        tmp.position.set(
          w.from[0] + c * x - s * y,
          w.from[1] + s * x + c * y,
          w.elevation + (p.z + p.height / 2) / 1000,
        )
        const gap = p.kind.startsWith('Bloco') || p.kind.startsWith('Cofragem') ? 5 : 0
        tmp.scale.set(
          Math.max(0.1, p.width - gap) / 1000,
          p.depth / 1000,
          Math.max(0.1, p.height - gap) / 1000,
        )
        tmp.updateMatrix()
        mesh.setMatrixAt(i, tmp.matrix)
        color.set(p.color)
        if (gap) color.multiplyScalar(0.84 + 0.04 * (i % 5))
        mesh.setColorAt(i++, color)
        legend.set(p.kind, p.color)
      }
    }
    group.add(mesh)
    plates.disabled = !!wall.value
    if (!wall.value && plates.checked)
      for (const f of model.floors) {
        const actual = slabs(f)
        const decks = actual.length
          ? actual.map((p) => ({
              ring: p.geometry.boundary,
              holes: p.geometry.voids,
              depth: p.thickness,
            }))
          : f.rooms
              .filter((r) => r.kind === 'room')
              .map((r) => ({ ring: r.boundary, holes: [] as [number, number][][], depth: f.slab }))
        for (const { ring, holes, depth } of decks) {
          if (depth <= 0 || ring.length < 3) continue
          const vec = ([x, y]: number[]) => new T.Vector2(x, y)
          const shape = new T.Shape(ring.map(vec))
          shape.holes = holes.map((h) => new T.Path(h.map(vec)))
          const plate = new T.Mesh(
            new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false }),
            slabMat,
          )
          plate.position.z = f.elevation - depth
          group.add(plate)
        }
      }
    const labels = {
      aligned: 'Contacto',
      gap: 'Sem contacto',
      transfer: 'Só laje',
      unknown: 'Fundação por confirmar',
    }
    const colors = { aligned: '#07876c', gap: '#db304f', transfer: '#ed8611', unknown: '#758898' }
    const active = mode.value !== 'off'
    const marks: {
      x: number
      y: number
      z: number
      w: number
      d: number
      h: number
      color: string
      text: string
    }[] = []
    function mark(
      x: number,
      y: number,
      z: number,
      w: number,
      d: number,
      h: number,
      color: string,
      text: string,
    ) {
      marks.push({ x, y, z, w, d, h, color, text })
    }
    const relevant = (id: string) => !wall.value || wall.value === id
    const face = mode.value === 'top' ? 'top' : 'base'
    let review = 0
    if (active) {
      legend.clear()
      if (mode.value === 'joints') {
        for (const j of report.joints) {
          if (!relevant(j.id) && !relevant(j.other)) continue
          const mixed = j.systems[0] !== j.systems[1]
          const color = j.height === 0 ? colors.gap : mixed ? '#8655bf' : '#097e83'
          legend.set(
            j.height === 0 ? 'Sem altura comum' : mixed ? 'Composições diferentes' : 'Encontro',
            color,
          )
          if (j.height === 0) review++
          mark(
            j.x,
            j.y,
            j.z + j.height / 2,
            0.22,
            0.22,
            Math.max(j.height, 0.16),
            color,
            j.id + ' × ' + j.other + ' · ' + j.height + ' m · ' + j.systems.join(' / '),
          )
        }
      } else {
        for (const s of report.spans) {
          if (!relevant(s.id) || s.face !== face) continue
          legend.set(labels[s.state], colors[s.state])
          if (s.state === 'gap' || s.state === 'transfer') review += s.dx + s.dy
          mark(
            s.x + s.dx / 2,
            s.y + s.dy / 2,
            s.z,
            s.dx || 0.16,
            s.dy || 0.16,
            0.13,
            colors[s.state],
            [
              s.id,
              labels[s.state],
              s.dx + s.dy + ' m',
              ...s.slabs,
              ...s.below,
              ...(s.above ?? []),
            ].join(' · '),
          )
        }
        if (!wall.value && face === 'base')
          for (const s of report.points) {
            legend.set(labels[s.state], colors[s.state])
            mark(
              s.x,
              s.y,
              s.z,
              0.32,
              0.32,
              0.18,
              colors[s.state],
              [s.id, labels[s.state], ...s.slabs, ...s.below].join(' · '),
            )
          }
      }
    }
    if (!wall.value)
      for (const b of report.members) {
        const label = { column: 'Pilar', beam: 'Viga', footing: 'Sapata', wall: 'Parede' }[b.kind]
        const tint = b.kind === 'footing' ? '#77777a' : '#41678b'
        legend.set(label, tint)
        mark(
          b.x + b.width / 2,
          b.y + b.depth / 2,
          b.z + b.height / 2,
          b.width,
          b.depth,
          b.height,
          tint,
          label + ' · ' + b.id + ' · ' + [b.width, b.depth, b.height].join(' × ') + ' m',
        )
      }
    highlights = new T.InstancedMesh(cube, ink, marks.length)
    descriptions = marks.map((b) => b.text)
    marks.forEach((b, index) => {
      tmp.rotation.set(0, 0, 0)
      tmp.position.set(b.x, b.y, b.z)
      tmp.scale.set(b.w, b.d, b.h)
      tmp.updateMatrix()
      highlights!.setMatrixAt(index, tmp.matrix)
      highlights!.setColorAt(index, color.set(b.color))
    })
    material.transparent = slabMat.transparent = active
    material.opacity = active ? 0.13 : 1
    slabMat.opacity = active ? 0.09 : 1
    material.depthWrite = slabMat.depthWrite = !active
    group.add(highlights)
    get('#legend').replaceChildren()
    for (const [label, paint] of legend) {
      const l = document.createElement('span'),
        chip = document.createElement('i')
      chip.style.background = paint
      l.append(chip, label)
      get('#legend').append(l)
    }
    get('aside').textContent =
      model.building +
      ' · ' +
      selected.length +
      ' parede(s) · ' +
      visible.length +
      ' fragmentos' +
      (study.skipped.length ? ' · omitidas ' + study.skipped.length : '')
    if (active) {
      const gaps = report.points.filter((p) => p.state === 'gap').length
      get('aside').textContent =
        model.building +
        ' · ' +
        (mode.value === 'joints'
          ? marks.length -
            report.members.length * Number(!wall.value) +
            ' encontros · ' +
            review +
            ' sem altura comum'
          : review.toFixed(2) +
            ' m a rever' +
            (!wall.value && face === 'base' ? ' · ' + gaps + ' pontos sem contacto' : '')) +
        (report.skipped.length ? ' · omitidos ' + report.skipped.length : '')
      out.textContent = 'Clique nas cores para identificar os contactos · Análise geométrica'
    } else out.textContent = 'Arraste para rodar · Clique numa peça para a medir'
    for (const [i, b] of Array.from(get('#steps').children).entries())
      b.setAttribute('aria-pressed', String(i === phase))
    if (reset) fit()
    draw()
  }
  function update(first = false) {
    const target = wall.value
    model = models[system.value as System]!
    study = physical(model)
    report = connections(model, pads)
    if (system.value === 'original' && mode.value === 'off') mode.value = 'joints'
    wall.replaceChildren(new Option('Edifício completo', ''))
    for (const w of study.walls) wall.add(new Option(w.id, w.id))
    if (study.walls.some((w) => w.id === target)) wall.value = target
    rebuild(first)
  }
  phases.forEach((v, i) => {
    const b = document.createElement('button')
    b.textContent = i + 1 + ' · ' + v
    b.onclick = () => {
      phase = i
      rebuild()
    }
    get('#steps').append(b)
  })
  system.onchange = () => update()
  wall.onchange = () => rebuild(true)
  mode.onchange = () => {
    explode.value = '0'
    rebuild(true)
  }
  plates.onchange = () => rebuild()
  explode.oninput = () => rebuild()
  get('#fit').onclick = fit
  get('#save').onclick = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify({ ...study, connections: report })], { type: 'application/json' }),
    )
    link.download = system.value + '-physical.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1500)
  }
  let start = [0, 0]
  renderer.domElement.onpointerdown = (e) => {
    start = [e.clientX, e.clientY]
  }
  renderer.domElement.onclick = (e) => {
    if (!mesh || Math.hypot(e.clientX - start[0]!, e.clientY - start[1]!) > 5) return
    const b = renderer.domElement.getBoundingClientRect(),
      ray = new T.Raycaster()
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - b.left) * 2) / b.width - 1,
        1 - ((e.clientY - b.top) * 2) / b.height,
      ),
      camera,
    )
    const hit = highlights && ray.intersectObject(highlights)[0]?.instanceId
    if (hit !== undefined) {
      out.textContent = descriptions[hit]!
      return
    }
    const index = ray.intersectObject(mesh)[0]?.instanceId
    const p = index === undefined ? undefined : visible[index]
    if (p) out.textContent = p.kind + ' · ' + [p.width, p.depth, p.height].join(' × ') + ' mm'
  }
  update(true)
  return () => {
    clear()
    resize.disconnect()
    controls.dispose()
    renderer.dispose()
    cube.dispose()
    ink.dispose()
    material.dispose()
    slabMat.dispose()
    root.replaceChildren()
  }
}
