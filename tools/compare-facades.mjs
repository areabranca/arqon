import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { deepStrictEqual } from 'node:assert'
import { compile, revision } from '../dist/sdk/index.js'
import { choices, facade, systems, swatches } from '../dist/sdk/facade.js'
import { sceneJob } from '../dist/sdk/visual.js'
import { hash, load, decode } from './frames.mjs'

const [input, settings, dir, out] = process.argv.slice(2)
if (!out?.endsWith('.html'))
  throw Error('Use original.arq options.json render-folder comparison.html')
const source = readFileSync(input, 'utf8'),
  options = JSON.parse(readFileSync(settings))
if (options.profile !== 'exterior' || options.scope !== 'building')
  throw Error('Use the whole building and exterior profile')
const names = {
  masonry: 'Alvenaria',
  lsf: 'LSF',
  icf: 'ICF',
  concrete: 'Betão armado',
  timber: 'Madeira',
  clt: 'CLT',
}
const labels = {
  ReinforcedCore: 'Betão armado',
  TimberStudZone: 'Estrutura de madeira',
  Sheathing: 'Revestimento',
  CrossLaminated: 'CLT',
  RenderCoat: 'Reboco',
  FacadeEPS: 'EPS',
  ClayBlock: 'Bloco cerâmico',
  InteriorPlaster: 'Estuque',
  CementBoard: 'Placa cimentícia',
  SteelStudZone: 'Zona de perfis de aço',
  ServiceZone: 'Caixa técnica',
  GypsumBoard: 'Gesso cartonado',
  CastCore: 'Betão',
}
let baseline
const panels = []
const selected = choices.filter((key, i) => i < 3 || existsSync(join(dir, key + '.png')))
for (const key of selected) {
  const next = facade(source, key)
  const r = compile(next)
  if (!r.success) throw Error('Cannot compile ' + key)
  const { groups, ...job } = sceneJob(r.model, next, options)
  const report = JSON.parse(readFileSync(join(dir, key + '.review.json')))
  const bytes = load(join(dir, key + '.png')),
    image = decode(bytes)
  if (
    report.revision !== (await revision(next)) ||
    report.referenceHash !== hash(bytes) ||
    image.width !== job.width ||
    image.height !== job.height
  )
    throw Error('Mismatched render ' + key)
  for (const [name, value] of Object.entries(JSON.parse(JSON.stringify(job))))
    deepStrictEqual(report[name], value, 'Stale ' + key + ' ' + name)
  const openingPlan = r.model.floors.map((f) => [
    f.name,
    f.elevation,
    f.walls.map((w) => [w.from, w.to, w.openings]),
  ])
  const view = { camera: job.camera, openingPlan }
  baseline ??= view
  deepStrictEqual(view, baseline, 'Use a fixed camera and consistent wall axes and openings')
  const layers = systems[key],
    total = layers.reduce((v, [, mm]) => v + mm, 0)
  const sections = layers
    .map(
      ([id, mm], i) =>
        `<span style="background:${swatches[id]};width:${mm / 3.2}%"><em>${i + 1}</em></span>`,
    )
    .join('')
  const list = layers
    .map(
      ([id, mm], i) =>
        `<li><i style="background:${swatches[id]}"></i>${i + 1} · ${labels[id]}<b>${mm} mm</b></li>`,
    )
    .join('')
  panels.push(
    `<article ${panels.length ? 'hidden' : ''}><img alt="${names[key]}" src="data:image/png;base64,${bytes.toString('base64')}"><aside><small>SECÇÃO DE PAREDE</small><h2>${names[key]} · ${total} mm</h2>Exterior → interior<div class="section">${sections}</div><ul>${list}</ul><p>${job.storeys.length} pisos · ${job.samples} amostras · ${job.camera.lens} mm</p><small>Revisão ${report.revision.slice(0, 12)}</small></aside></article>`,
  )
}
writeFileSync(
  out,
  `<!doctype html><html lang="pt-PT"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Arqon · Fachadas</title>
<style>*{box-sizing:border-box}body{max-width:1640px;margin:auto;padding:4vw;color:#193e37;background:#f6f5f0;font:15px/1.5 system-ui}header{font-weight:bold;letter-spacing:2px}h1,h2{font:normal clamp(30px,4vw,60px) Georgia;margin:22px 0}h2{font-size:28px;margin:12px 0}nav{display:flex;flex-wrap:wrap;gap:6px;margin:18px 0}button{border:1px solid #becac3;border-radius:20px;padding:8px 16px;font:inherit;color:inherit;background:white;cursor:pointer}button[aria-pressed=true]{background:#16574b;color:white}article:not([hidden]){display:grid;grid-template-columns:minmax(0,1fr) 325px;background:white;align-items:center}img{width:100%;display:block}aside{padding:22px}small{font-size:11px;letter-spacing:1.3px}.section{display:flex;height:52px;margin:10px 0}.section span{border:1px solid #193e3733;display:grid;place-items:center}em{font:11px system-ui}ul{padding:0}li{display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid #ddd;font-size:13px}i{height:12px;width:12px;border:1px solid #0002}b{margin-left:auto}footer{margin-top:16px;max-width:850px;color:#49635b}@media(max-width:980px){article:not([hidden]){display:block}button{padding:7px 12px}}</style>
<header>ARQON / AREABRANCA</header><h1>Estudo de fachada</h1>
<nav>${selected.map((key, i) => `<button aria-pressed="${!i}">${names[key]}</button>`).join('')}</nav>
${panels.join('')}
<footer>O reboco, a câmara e os eixos mantêm-se. Compare a profundidade dos vãos e a espessura das paredes. As camadas são ilustrativas. A zona LSF representa a espessura ocupada pelos perfis, sem modelação individual. A secção descreve a composição proposta para paredes exteriores por defeito.</footer>
<script>const buttons=document.querySelectorAll('button'),panels=document.querySelectorAll('article');buttons.forEach((b,i)=>b.onclick=()=>buttons.forEach((button,j)=>{button.setAttribute('aria-pressed',String(i===j));panels[j].hidden=i!==j}))</script></html>`,
  { flag: 'wx' },
)
