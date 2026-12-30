import { attachMembranes } from '../sdk/membranes.js'
import { sectionBuilder, assemblySheet, sectionDXF } from '../sdk/sections.js'
import { exchangeRows, detailSheet, detailDXF, returnRows } from '../sdk/exchange.js'
import { authored } from '../sdk/return-data.js'
import { resolveReturns, toggleReturn } from '../sdk/returns.js'
import { thermal } from '../sdk/thermal.js'
import { connections } from '../sdk/supports.js'
import type { Model } from '../sdk/model.js'
import { escapeText as esc, section } from './bearing-section.js'
type Report = ReturnType<typeof thermal>
type Item = Report['findings'][number]
type Level = Report['floors'][number]
const labels = {
  authored: 'Modelado',
  gap: 'Interrupção',
  review: 'A rever',
  contact: 'Contacto em planta',
  internal: 'Interior',
  unknown: 'Dados em falta',
}
const ink = {
  authored: '#1253a4',
  gap: '#bc412c',
  review: '#a26305',
  contact: '#08725a',
  internal: '#536980',
  unknown: '#715590',
}
const kinds = {
  L: 'Canto L',
  T: 'Encontro T',
  X: 'Cruz',
  slab: 'Laje',
  roof: 'Cobertura',
  threshold: 'Soleira',
  sill: 'Peitoril',
  'jamb-start': 'Ombreira inicial',
  'jamb-end': 'Ombreira final',
  head: 'Padieira',
}
const fmt = (n: number) => String(n).replace('.', ',')
function plan(f: Level, focus?: Item, preview = false) {
  const walls = f.walls
  if (!walls.length) return ''
  const x = Math.min(...walls.map((w) => w.rect.x)),
    y = Math.min(...walls.map((w) => w.rect.y))
  const w = Math.max(...walls.map((a) => a.rect.x + a.rect.width)) - x,
    h = Math.max(...walls.map((a) => a.rect.y + a.rect.depth)) - y
  const size = focus ? 1.05 : Math.max(w, h) * 1.12
  const cx = focus?.x ?? x + w / 2,
    cy = focus?.y ?? y + h / 2
  const px = (a: number) => 250 + ((a - cx) * 500) / size,
    py = (a: number) => 250 - ((a - cy) * 500) / size
  const rect = (r: Level['walls'][number]['rect'], c: string) =>
    `<rect x="${px(r.x)}" y="${py(r.y + r.depth)}" width="${(r.width * 500) / size}" height="${(r.depth * 500) / size}" fill="${c}" stroke="#435959" stroke-width=".55"/>`
  const marks =
    walls.map((a) => rect(a.rect, '#d7dedb')).join('') +
    walls.flatMap((a) => a.bands.map((b) => rect(b, b.insulated ? '#36ad92' : '#e9e5db'))).join('')
  const proposal =
    focus?.status === 'authored' && focus.candidate
      ? focus.candidate.map((r) => rect(r, ink.authored)).join('')
      : preview && focus?.candidate
        ? '<g stroke-dasharray="4 3">' +
          focus.candidate.map((r) => rect(r, '#ffb343')).join('') +
          '</g><text x="20" y="30" fill="#874200" font-size="15">Hipótese de retorno · aprovação pendente</text>'
        : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500"><rect width="500" height="500" fill="#fafbf8"/>${marks}${proposal}${focus ? '<path d="M225 250h50 M250 225v50" stroke="#be432d" stroke-dasharray="4 2"/><path d="M20 470h47.619" stroke="#143c36" stroke-width="4"/><text x="20" y="458" font-size="13">100 mm</text>' : ''}</svg>`
}
function opening(a: Item) {
  const scale = 340 / Math.max(a.widthMm!, a.heightMm!),
    w = a.widthMm! * scale,
    h = a.heightMm! * scale,
    x = 250 - w / 2,
    y = 250 - h / 2
  const edge = a.kind === 'head' ? 0 : a.kind === 'jamb-end' ? 1 : a.kind === 'jamb-start' ? 3 : 2
  const lines = [
    [x, y, x + w, y],
    [x + w, y, x + w, y + h],
    [x, y + h, x + w, y + h],
    [x, y, x, y + h],
  ]
  const e = lines[edge]!
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" font-family="sans-serif" fill="#183c37"><rect width="500" height="500" fill="#fafbf8"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#dbe9eb" stroke="#607679" stroke-width="2"/><path d="M${e[0]} ${e[1]} L${e[2]} ${e[3]}" stroke="${ink[a.status]}" stroke-width="9"/><g text-anchor="middle" font-size="17"><text x="250" y="48">${esc(a.opening!)} · ${kinds[a.kind]}</text><text x="250" y="255">${a.widthMm} × ${a.heightMm} mm</text><text x="250" y="466">Cota inferior ${a.sillMm} mm</text></g></svg>`
}
export function thermalView(
  host: HTMLElement,
  models: Record<string, Model>,
  initial: string,
  ids: string[],
  sourceRevision: () => Promise<string>,
  source?: string,
  apply?: (next: string) => void,
) {
  const m = models[initial]!
  if (source) attachMembranes(m, source)
  if (source && !authored.has(m)) authored.set(m, resolveReturns(m, source))
  const geometry = connections(m),
    report = thermal(m, ids, geometry)
  const cut = sectionBuilder(m, report)
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
  root.innerHTML = `<style>
 *{box-sizing:border-box}main{background:#f2f4f1;height:100%;overflow:auto;color:#173b35;font:14px/1.45 system-ui;text-align:left}
 header,nav,footer{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
 header{background:#fff;padding:18px 2.4%;border-bottom:1px solid #d5dfd9}
 strong{font-size:20px;letter-spacing:-.6px;margin-right:auto}
 select,button{font:inherit;color:inherit;padding:8px 11px;background:white;border-radius:7px;border:1px solid #cfdbd6;cursor:pointer;max-width:100%}
 button:disabled{opacity:.45;cursor:default}#mm{width:72px;padding:7px}#approve-return,#save{background:#086a5a;color:white}nav{margin:16px 2.4%}nav button[aria-pressed=true]{border:1px solid #176450;background:#e5f5ee}
 article{display:grid;grid-template-columns:26% 36% 1fr;gap:14px;padding:0 2.4%}
 section{background:white;border-radius:12px;padding:16px;min-width:0}
 h3{margin:0 0 10px;font-size:16px}small,footer{color:#516960;font-size:12px}
 #list{max-height:64vh;overflow:auto}#list button{display:block;width:100%;border:0;border-bottom:1px solid #eff2ee;text-align:left;border-radius:0;overflow-wrap:anywhere}
 #list button[aria-pressed=true]{background:#e2f1e9;border-left:3px solid #11775c}
 svg{width:100%;height:auto;display:block;max-height:42vh}
 #map svg{max-height:54vh}#map [data-i]{cursor:pointer}
 #info p{overflow-wrap:anywhere;margin:10px 0}
 #info div{background:#f4f7f4;padding:12px;border-radius:6px;margin:12px 0}
 footer{padding:16px 2.4%}i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:7px}
 @media(max-width:850px){article{display:block}section{margin-bottom:10px}#list{max-height:200px}#map svg{max-height:290px}}
 </style><main><header><strong>Arqon / Continuidade térmica</strong><select id="floor" aria-label="Piso"></select><select id="type" aria-label="Tipo"><option value="">Todos os tipos</option></select><button id="save">Exportar revisão</button></header><nav></nav><article><section id="list"></section><section><h3 id="title"></h3><div id="map"></div><small>Planta esquemática · Verde indica isolamento identificado. Os marcadores podem coincidir.</small></section><section id="info"></section></article><footer>Triagem geométrica · O contacto em planta não comprova continuidade térmica. Sem cálculo de fluxos ou validação regulamentar.</footer></main>`
  const el = <E extends HTMLElement = HTMLElement>(s: string) => root.querySelector<E>(s)!
  const floor = el<HTMLSelectElement>('#floor'),
    type = el<HTMLSelectElement>('#type'),
    list = el('#list'),
    info = el('#info')
  for (const f of report.floors) floor.add(new Option(f.name, f.name))
  for (const [k, v] of Object.entries(kinds)) type.add(new Option(v, k))
  let filter = '',
    active = 0,
    items: Item[] = [],
    svg = ''
  const selected = new Set<string>()
  function save(name: string, data: string, mime: string) {
    const url = URL.createObjectURL(new Blob([data], { type: mime })),
      a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1200)
  }
  function choose(i: number) {
    active = i
    const f = report.floors.find((v) => v.name === floor.value)!
    const a = items[i]
    const wall = f.walls
    const x = Math.min(...wall.map((w) => w.rect.x)),
      y = Math.min(...wall.map((w) => w.rect.y))
    const w = Math.max(...wall.map((q) => q.rect.x + q.rect.width)) - x,
      h = Math.max(...wall.map((q) => q.rect.y + q.rect.depth)) - y,
      size = Math.max(w, h) * 1.12
    const marks = items
      .map((q, j) => ({ q, j }))
      .sort((l, r) => Number(l.j === i) - Number(r.j === i))
      .map(
        ({ q, j }) =>
          `<circle data-i="${j}" cx="${250 + ((q.x - x - w / 2) * 500) / size}" cy="${250 - ((q.y - y - h / 2) * 500) / size}" r="${i === j ? 11 : 6}" stroke="${i === j ? '#142d27' : 'white'}" stroke-width="2" fill="${ink[q.status]}"><title>${esc(q.id)}</title></circle>`,
      )
      .join('')
    el('#map').innerHTML = plan(f).replace('</svg>', marks + '</svg>')
    el('#title').textContent = m.building + ' / ' + f.name + ' · ' + items.length + ' registos'
    list
      .querySelectorAll('button')
      .forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)))
    if (!a) {
      info.textContent =
        'Sem registos para este filtro. Elementos omitidos no modelo: ' + report.skipped.length
      return
    }
    const b = geometry.bearings.find(
      (v) => v.id === a.walls[0] && a.id === v.id + '/' + v.face + '/' + a.kind,
    )
    svg = a.opening ? opening(a) : b ? section(b, 0.5, 10) : plan(f, a)
    const facts = [
      a.gapMm === undefined ? '' : 'Separação inicial em planta ' + fmt(a.gapMm) + ' mm',
      a.edgeMm
        ? 'Extensão ' + a.edgeMm + ' mm · Aro ' + (a.frameMm ? a.frameMm + ' mm' : 'por definir')
        : '',
      a.trim
        ? a.trim + ' · espessura ' + a.trimMm + ' mm · profundidade ' + a.trimDepthMm + ' mm'
        : '',
      a.throughMm ? 'Espessura ' + a.throughMm + ' mm' : '',
      a.overlapM2 === undefined ? '' : 'Mesmo material em projeção ' + fmt(a.overlapM2) + ' m²',
    ].filter(Boolean)
    info.innerHTML = `<h3>${kinds[a.kind]} · <span style="color:${ink[a.status]}">${labels[a.status]}</span></h3>${svg}<p>${esc(a.walls.join(' · '))}</p><small>${esc(facts.join(' / '))}</small><div>${esc(a.proposal)}</div>${a.candidate && a.status !== 'authored' ? '<button id="preview" aria-pressed="false">Simular retorno</button> ' : ''}<button id="detail">SVG</button> <label><input id="include" type="checkbox"> Incluir proposta na revisão</label>`
    try {
      const drawing = cut(a)
      if (drawing?.profiles.length) {
        const name = a.id.replace(/[^\w-]/g, '-') + '-section'
        info.insertAdjacentHTML(
          'beforeend',
          '<div><b>Conjunto construtivo · A3</b><p><button id="show-section">Ver corte</button> <button id="sec5">1:5</button> <button id="sec10">1:10</button> <button id="sec-dxf">DXF</button></p><small>SVG cotado · DXF em mm</small></div>',
        )
        el('#show-section').onclick = () => {
          const panel = document.createElement('dialog')
          panel.style.cssText = 'width:94vw;border:0;padding:12px;border-radius:10px'
          panel.innerHTML = '<button>Fechar ×</button>' + assemblySheet(drawing, 5)
          panel.querySelector('svg')!.style.maxHeight = '80vh'
          panel.querySelector('button')!.onclick = () => panel.close()
          panel.onclose = () => panel.remove()
          root.append(panel)
          panel.showModal()
        }
        for (const scale of [5, 10] as const)
          el('#sec' + scale).onclick = () =>
            save(name + '-1-' + scale + '.svg', assemblySheet(drawing, scale), 'image/svg+xml')
        el('#sec-dxf').onclick = () => save(name + '.dxf', sectionDXF(drawing), 'application/dxf')
      }
    } catch (error) {
      const note = document.createElement('p')
      note.textContent = String(error)
      info.append(note)
    }
    const existing = a.status === 'authored'
    if (source && (existing || a.candidate || a.opening || a.id.endsWith('/base/slab'))) {
      const current = report.returns.pieces.filter((p) => p.target === a.id)
      const volume = (parts: typeof current) =>
        parts.reduce((s, p) => s + p.width * p.depth * p.height, 0)
      const describe = (parts: typeof current) =>
        parts
          .map(
            (p) =>
              esc(p.material) +
              ' · ' +
              [p.width, p.depth, p.height].map((n) => fmt(+(1000 * n).toFixed(2))).join(' × ') +
              ' mm',
          )
          .join('<br>')
      info.insertAdjacentHTML(
        'beforeend',
        `<div><b>Retorno de isolamento</b><p>${existing ? describe(current) : a.opening ? '<label>Espessura <input type="number" min="0.1" step="any" value="20" id="mm"> mm</label>' : 'Espessura da camada de isolamento'}</p><button id="check-return">${existing ? 'Simular remoção' : 'Validar retorno'}</button><p role="status" id="return-info"></p><button disabled id="approve-return">${apply ? 'Aprovar e aplicar' : 'Aprovar e descarregar .arq'}</button></div>`,
      )
      const action = el<HTMLButtonElement>('#approve-return'),
        msg = el('#return-info'),
        input = el<HTMLInputElement>('#mm')
      if (input)
        input.oninput = () => {
          action.disabled = true
          msg.textContent = ''
        }
      el('#check-return').onclick = () => {
        action.disabled = true
        try {
          const next = toggleReturn(source, { target: a.id, mm: input?.valueAsNumber })
          const pieces = resolveReturns(m, next)
          const delta = volume(pieces) - volume(report.returns.pieces)
          msg.innerHTML =
            describe(pieces.filter((p) => p.target === a.id)) +
            '<br>Variação total ' +
            fmt(+delta.toFixed(9)) +
            ' m³'
          action.disabled = false
          action.onclick = () => {
            try {
              if (apply) apply(next)
              else save('Returns.arq', next, 'text/plain')
            } catch (e) {
              msg.textContent = String(e)
            }
          }
        } catch (e) {
          msg.textContent = String(e)
        }
      }
    }
    if (a.candidate && !existing) {
      const button = el('#preview')
      button.onclick = () => {
        const enabled = button.getAttribute('aria-pressed') !== 'true'
        button.setAttribute('aria-pressed', String(enabled))
        button.textContent = enabled ? 'Ver original' : 'Simular retorno'
        svg = plan(f, a, enabled)
        info.querySelector('svg')!.outerHTML = svg
      }
    }
    if (existing) {
      const parts = returnRows(m).filter((p) => p.target === a.id)
      const name = a.id.replace(/[^\w-]/g, '-')
      info.insertAdjacentHTML(
        'beforeend',
        '<div><b>Pormenor cotado</b><p><button id="s5">SVG 1:5</button> <button id="s10">SVG 1:10</button> <button id="cad">DXF · mm</button></p></div>',
      )
      for (const scale of [5, 10] as const)
        el('#s' + scale).onclick = () =>
          save(name + '-1-' + scale + '.svg', detailSheet(parts, scale), 'image/svg+xml')
      el('#cad').onclick = async () => {
        try {
          save(
            name + '.dxf',
            detailDXF((await exchangeRows(m)).filter((p) => p.target === a.id)),
            'application/dxf',
          )
        } catch (e) {
          el('#return-info').textContent = String(e)
        }
      }
    }
    el('#detail').onclick = () => save(a.id.replace(/[^\w-]/g, '-') + '.svg', svg, 'image/svg+xml')
    const box = el<HTMLInputElement>('#include')
    box.checked = selected.has(a.id)
    box.onchange = () => {
      if (box.checked) selected.add(a.id)
      else selected.delete(a.id)
      count()
    }
  }
  function count() {
    el('#save').textContent = 'Exportar revisão (' + selected.size + ')'
  }
  function update() {
    const rows = report.findings.filter(
      (q) => q.floor === floor.value && (!type.value || q.kind === type.value),
    )
    const nav = el('nav')
    nav.replaceChildren()
    for (const key of ['', ...Object.keys(labels)]) {
      const b = document.createElement('button')
      const k = key as Item['status']
      b.textContent =
        (key ? labels[k] : 'Todos') + ' · ' + rows.filter((r) => !key || r.status === key).length
      if (key) b.style.color = ink[k]
      b.setAttribute('aria-pressed', String(filter === key))
      b.onclick = () => {
        filter = key
        update()
      }
      nav.append(b)
    }
    const quantities = report.returns.quantities.filter((q) => q.floor === floor.value)
    if (quantities.length) {
      const summary = document.createElement('small')
      summary.textContent = quantities
        .map(
          (q) =>
            'Retornos · ' + q.material + ' ' + fmt(q.areaM2) + ' m² / ' + fmt(q.volumeM3) + ' m³',
        )
        .join(' · ')
      nav.append(summary)
    }
    items = rows.filter((q) => !filter || q.status === filter)
    list.innerHTML = items
      .map(
        (q, j) =>
          `<button data-i="${j}"><i style="background:${ink[q.status]}"></i>${kinds[q.kind]}<br><small>${esc(q.id.slice(q.floor.length + 1))}</small></button>`,
      )
      .join('')
    list.scrollTop = 0
    choose(0)
  }
  root.addEventListener('click', click)
  function click(e: Event) {
    const hit = (e.target as Element).closest('[data-i]')
    if (!hit) return
    choose(Number(hit.getAttribute('data-i')))
    list.children[active]?.scrollIntoView({ block: 'nearest' })
  }
  floor.onchange = type.onchange = () => {
    filter = ''
    update()
  }
  el('#save').onclick = async () =>
    save(
      'thermal-review.json',
      JSON.stringify(
        {
          revision: await sourceRevision(),
          thermal: report,
          draft: report.findings.filter((a) => selected.has(a.id)),
          approval: 'pending',
        },
        null,
        2,
      ),
      'application/json',
    )
  update()
  return () => {
    root.removeEventListener('click', click)
    root.replaceChildren()
  }
}
