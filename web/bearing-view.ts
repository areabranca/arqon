import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import clip, { type MultiPolygon as Shape } from 'polygon-clipping'
import { connections, footings } from '../sdk/supports.js'
import { names } from '../sdk/physical.js'
import type { Model } from '../sdk/model.js'
import { title, section, station, escapeText, paint, type Bearing } from './bearing-section.js'
const tips: Record<string, string> = {
  masonry: 'Verificar o assentamento dos blocos e a posição das vergas.',
  lsf: 'Confirmar a guia, os montantes e as fixações. A faixa de perfis inclui espaços vazios.',
  timber: 'Conferir a soleira, o alinhamento dos montantes e a proteção da madeira.',
  concrete: 'Rever a junta de betonagem e a continuidade das armaduras.',
  icf: 'Verificar o alinhamento do núcleo de betão entre as faces de EPS.',
  clt: 'Rever o assento do painel, a orientação e os conectores.',
}
const fmt = (x: number, n = 3) => (Math.round(x * 10 ** n) / 10 ** n).toFixed(n).replace('.', ',')
const pct = (x: number) => fmt(100 * x, 1) + '%'
export function bearingView(
  host: HTMLElement,
  models: Record<string, Model>,
  initial: string,
  pads = footings(''),
) {
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
  root.innerHTML = `<style>
 *{box-sizing:border-box}main{height:100%;overflow:auto;background:#f2f4f0;color:#163f39;font:14px/1.45 system-ui;text-align:left}
 header,nav,footer{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
 header{background:white;padding:16px 3%;border-bottom:1px solid #d5dfd9}
 strong{font-size:20px;margin-right:auto;letter-spacing:-.6px}
 select,button{background:white;border:1px solid #cad7d2;border-radius:7px;padding:8px;font:inherit;color:inherit;cursor:pointer;max-width:100%}button{background:#086a5a;color:white}
 article{padding:18px 3%;display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:14px}
 div{border-radius:11px;background:white;padding:17px;grid-column:span 4;min-width:0}
 #stats{grid-column:span 12;display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
 b{display:block;font-size:clamp(17px,1.8vw,26px);font-weight:550;letter-spacing:-.6px}
 small{color:#55716a;font-size:12px}h3{margin:0 auto 0 0;font-size:15px}
 input{accent-color:#087664;max-width:130px}section{height:clamp(250px,32vh,480px);margin:10px 0}
 #drawing svg,canvas{display:block;width:100%;height:100%}
 #scene{background:#edf1ed;border-radius:6px;touch-action:none}#plan{grid-column:span 12}#plan svg{display:block;width:100%;height:76px;margin:6px 0}
 table{width:100%;border-collapse:collapse;font-size:12px;text-align:right}td,th{padding:7px 3px;border-bottom:1px solid #e4e9e6;overflow-wrap:anywhere}td:first-child,th:first-child{text-align:left}i{display:inline-block;width:10px;height:10px;margin-right:5px;border:1px solid #0002}
 footer{padding:0 3% 18px;font-size:12px}p{overflow-wrap:anywhere} @media(max-width:1050px){div{grid-column:span 6}#layers{grid-column:span 12}}@media(max-width:690px){div{grid-column:span 12}#stats{grid-template-columns:1fr 1fr}}
 </style><main><header><strong>Arqon / Áreas de apoio</strong><select aria-label="Sistema" id="system"></select><select id="face" aria-label="Interface"></select><button id="data">JSON</button></header>
 <article><div id="stats"></div><div id="plan"><nav><h3>Planta da interface</h3><span><i style="background:#e2c39f"></i>Sem contacto</span><span><i style="background:#81c7b9"></i>Contacto</span><span><i style="background:#107369"></i>Alinhamento</span><label>Corte A–A <input id="pos" type="range" min="1" max="999" value="500"></label></nav><figure style="margin:0"></figure></div>
 <div><nav><h3>Ligação 3D</h3><label>Separar <input type="range" min="0" max="100" value="40" id="gap"></label></nav><section id="scene"></section><small>Arraste para rodar · Roda para ampliar · Volume local recortado</small></div>
 <div><nav><h3>Corte A–A</h3><select id="scale" aria-label="Escala"><option value="5">1:5</option><option value="10">1:10</option></select><button id="svg">SVG</button></nav><section id="drawing"></section><small>Exporte o SVG e imprima a 100% para manter a escala.</small></div>
 <div id="layers"></div></article><footer>Estudo geométrico · As áreas representam a envolvente dos elementos. Não verificam a resistência ou a transmissão de cargas.</footer></main>`
  const get = <E extends HTMLElement = HTMLElement>(s: string) => root.querySelector<E>(s)!
  const system = get<HTMLSelectElement>('#system'),
    face = get<HTMLSelectElement>('#face'),
    gap = get<HTMLInputElement>('#gap'),
    pos = get<HTMLInputElement>('#pos'),
    scale = get<HTMLSelectElement>('#scale'),
    area = get('#scene')
  for (const k of Object.keys(models))
    system.add(
      new Option(k === 'original' ? 'Projeto original' : names[k as keyof typeof names], k),
    )
  system.value = initial
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  area.append(renderer.domElement)
  const scene = new T.Scene(),
    group = new T.Group(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100)
  cam.up.set(0, 0, 1)
  cam.position.set(3, -4, 2.4)
  const controls = new OrbitControls(cam, renderer.domElement)
  const light = new T.DirectionalLight(0xfff6e5, 2.3)
  light.position.set(2, -3, 6)
  scene.add(group, light, new T.HemisphereLight(0xffffff, 0xb7c9c4, 1.8))
  const draw = () => renderer.render(scene, cam)
  controls.addEventListener('change', draw)
  function clear() {
    group.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.LineSegments) {
        o.geometry.dispose()
        o.material.dispose()
      }
    })
    group.clear()
  }
  function fit() {
    const aspect = area.clientWidth / Math.max(1, area.clientHeight)
    if (!aspect) return
    const size = new T.Box3().setFromObject(group).getSize(new T.Vector3())
    const h = Math.max(0.6, size.length() * 0.58) / Math.min(aspect, 1)
    cam.top = h
    cam.bottom = -h
    cam.left = -h * aspect
    cam.right = h * aspect
    cam.updateProjectionMatrix()
    renderer.setSize(area.clientWidth, area.clientHeight, false)
    draw()
  }
  const observer = new ResizeObserver(fit)
  observer.observe(area)
  let report: ReturnType<typeof connections>, b: Bearing
  function detail() {
    clear()
    const t = +pos.value / 1000,
      at = station(b, t),
      e = b.extent,
      x = b.alongX ? at : e.x + e.width / 2,
      y = b.alongX ? e.y + e.depth / 2 : at
    const g = +gap.value / 100,
      up = b.face === 'top' ? 1 : -1
    const crop: Shape = [
      [
        [
          [x - 0.56, y - 0.56],
          [x + 0.56, y - 0.56],
          [x + 0.56, y + 0.56],
          [x - 0.56, y + 0.56],
          [x - 0.56, y - 0.56],
        ],
      ],
    ]
    function solid(shape: Shape, z: number, height: number, color: string, shift = 0) {
      if (height <= 0) return
      for (const poly of clip.intersection(shape, crop)) {
        const paths = poly.map((r) => r.map(([a, c]) => new T.Vector2(a - x, c - y)))
        const form = new T.Shape(paths[0])
        form.holes = paths.slice(1).map((r) => new T.Path(r))
        const geom = new T.ExtrudeGeometry(form, { depth: height, bevelEnabled: false })
        const mesh = new T.Mesh(geom, new T.MeshStandardMaterial({ color }))
        mesh.position.set(b.alongX ? 0 : shift, b.alongX ? shift : 0, z)
        mesh.add(
          new T.LineSegments(
            new T.EdgesGeometry(geom),
            new T.LineBasicMaterial({ color: 0x183f38, transparent: true, opacity: 0.42 }),
          ),
        )
        group.add(mesh)
      }
    }
    for (const s of b.supports) {
      const d = Math.min(0.35, s.height),
        delta = s.offset + g * (s.via ? 0.56 : 0.24)
      solid(
        s.outline,
        up === 1 ? delta : -delta - d,
        d,
        s.kind === 'slab' || s.kind === 'roof' ? '#d1d6d2' : '#82a4bc',
      )
    }
    for (const slice of b.slices) {
      if (!clip.intersection(slice.shape, crop).length) continue
      const h = Math.min(0.38, slice.height),
        z = up === 1 ? -h - g * 0.24 : g * 0.24
      if (b.layers.length)
        b.layers.forEach((l, i) => {
          const sign = b.layers[0]!.shape[0]?.[0]?.[0]?.[b.alongX ? 1 : 0] ?? 0
          const reversed = sign > (b.alongX ? y : x)
          solid(
            clip.intersection(l.shape, slice.shape),
            z,
            h,
            paint(l.material),
            (reversed ? -1 : 1) * g * 0.14 * (i - (b.layers.length - 1) / 2),
          )
        })
      else solid(slice.shape, z, h, '#c7ae8f')
    }
    if (g) solid(b.direct.shape, -0.004, 0.008, '#07826d')
    fit()
    get('#drawing').innerHTML = section(b, t, +scale.value)
    const factor = Math.min(980 / e.width, 65 / e.depth),
      sx = (v: number) => 500 + (v - e.x - e.width / 2) * factor,
      sy = (v: number) => 40 - (v - e.y - e.depth / 2) * factor
    const path = (p: Shape, c: string) =>
      '<path fill-rule="evenodd" fill="' +
      c +
      '" d="' +
      p
        .flatMap((poly) =>
          poly.map((r) => 'M' + r.map(([u, v]) => sx(u) + ' ' + sy(v)).join('L') + 'Z'),
        )
        .join('') +
      '"/>'
    get('figure').innerHTML =
      `<svg viewBox="0 0 1000 80">${path(b.shape, '#e2c39f')}${path(b.direct.shape, '#81c7b9')}${path(b.projected.shape, '#107369')}<path stroke="#b04622" stroke-width="2" d="${b.alongX ? 'M' + sx(at) + ' 1v78' : 'M' + (sx(e.x) - 5) + ' ' + sy(at) + 'h' + (e.width * factor + 10)}"/></svg>`
  }
  function select() {
    b = report.bearings[face.selectedIndex]!
    const d = b.direct
    get('#stats').innerHTML = [
      ['Área nominal', fmt(b.nominal.area, 4) + ' m²'],
      ['Contacto direto · ' + pct(d.coverage), fmt(d.area, 4) + ' m²'],
      [
        'Alinhamento com elementos · ' + pct(b.projected.coverage),
        fmt(b.projected.area, 4) + ' m²',
      ],
      [
        'Desvio do centroide · X / Y',
        d.offsetMm ? d.offsetMm.map((v) => fmt(v, 2)).join(' / ') + ' mm' : '—',
      ],
    ]
      .map(([key, v]) => '<span><small>' + key + '</small><b>' + v + '</b></span>')
      .join('')
    const ids = [...new Set(b.supports.map((s) => s.id))]
    get('#layers').innerHTML =
      '<h3>' +
      escapeText(title(b)) +
      '</h3><p>' +
      escapeText(ids.join(' · ') || 'Sem contacto identificado') +
      '</p>' +
      (b.layers.length
        ? '<table><tr><th>Camada</th><th>mm</th><th>Contacto</th><th>Igual¹</th></tr>' +
          b.layers
            .map(
              (l) =>
                '<tr><td><i style="background:' +
                paint(l.material) +
                '"></i>' +
                escapeText(l.material.replace(/^ArqX*/, '')) +
                '</td><td>' +
                l.mm +
                '</td><td>' +
                pct(l.contactArea / l.area) +
                '</td><td>' +
                pct(l.sameMaterialArea / l.area) +
                '</td></tr>',
            )
            .join('') +
          '</table><small>¹ Material com o mesmo ID em projeção. A laje pode interromper a camada.</small>'
        : '') +
      '<p>' +
      (tips[b.system ?? ''] ?? 'Confirmar o contacto no projeto de estruturas.') +
      '</p><small>O desvio mede a distância entre centroides em planta. A área alinhada exclui lajes e coberturas.</small>'
    controls.reset()
    detail()
  }
  function update() {
    const keep = face.value
    report = connections(models[system.value]!, pads)
    face.replaceChildren(...report.bearings.map((v) => new Option(title(v), title(v))))
    if (!face.length) throw Error('Sem interfaces compatíveis')
    const chosen =
      report.bearings.find((v) => title(v) === keep) ??
      report.bearings.find((v) => v.id === 'Upper/Front' && v.face === 'base') ??
      report.bearings[0]!
    face.value = title(chosen)
    select()
  }
  function save(name: string, content: string, type: string) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([content], { type }))
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  get('#svg').onclick = () =>
    save(
      'Arqon-' + b.id.replaceAll('/', '-') + '-' + b.face + '-1-' + scale.value + '.svg',
      section(b, +pos.value / 1000, +scale.value),
      'image/svg+xml',
    )
  get('#data').onclick = () =>
    save('Arqon-' + system.value + '.json', JSON.stringify(report), 'application/json')
  system.onchange = update
  face.onchange = select
  pos.oninput = gap.oninput = scale.onchange = detail
  update()
  return () => {
    observer.disconnect()
    controls.dispose()
    clear()
    renderer.dispose()
    root.replaceChildren()
  }
}
