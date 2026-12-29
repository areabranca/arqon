import { readFileSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { review, hash } from './frames.mjs'
import { readCatalogue, schedule } from '../dist/sdk/catalogue.js'

const [frame, source, path, out] = process.argv.slice(2)
if (!out?.endsWith('.html'))
  throw Error('Expected frame.png source.arq catalogue.json proposal.html')
const { r, frames } = review(frame)
if (hash(readFileSync(source)) !== r.revision) throw Error('Source revision changed')
const bytes = readFileSync(path)
const q = schedule(readCatalogue(JSON.parse(bytes)), r.assets)
if (!isDeepStrictEqual(q, r.proposal))
  throw Error('Estimate changed. Render again with current catalogue.')
if (!q.complete) throw Error('Resolve missing prices and asset references before printing')
const esc = (x) =>
  String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const money = (c) =>
  new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(c / 100)
writeFileSync(
  out,
  `<!doctype html><html lang="pt-PT"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Areabranca · Estimativa de mobiliário</title>
<style>@page{size:A4;margin:13mm}*{box-sizing:border-box}body{max-width:840px;margin:auto;padding:3%;font:14px/1.35 Arial,sans-serif;color:#203a35}header,footer{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}strong{letter-spacing:2px;text-transform:uppercase}b{color:#924329}h1{font:normal 34px Georgia;margin:18px 0 10px}img{display:block;width:100%}aside{font-size:12px;color:#51655f;margin:6px 0 16px}article{overflow:auto}table{border-collapse:collapse;width:100%;text-align:left}th,td{padding:7px 5px;border-bottom:1px solid #d5dad6;overflow-wrap:anywhere}tr,footer{break-inside:avoid}td:nth-child(n+3),th:nth-child(n+3){text-align:right;white-space:nowrap}i{display:inline-block;width:11px;height:11px;border:1px solid #0002;margin-right:6px}footer{font:bold 18px Arial;background:#e8f0ed;padding:12px}small{display:block;color:#546563} @media print{body{padding:0;font-size:11px}article{overflow:visible}td,th{padding:6px 4px}h1{font-size:26px}aside{font-size:10px}footer{font-size:15px}}</style>
<header><strong>Areabranca</strong><b>${q.demo ? 'DEMONSTRAÇÃO · preços e fornecedores fictícios' : 'RASCUNHO · sujeito a confirmação'}</b></header>
<h1>Seleção de mobiliário</h1>
<img alt="Vista Cycles" src="data:image/png;base64,${frames.original.bytes.toString('base64')}">
<aside>${esc(r.view)} · Cycles original · Peças ilustrativas. Confirmar dimensões e acabamentos com amostras físicas.</aside>
<article><table><thead><tr><th>Referência</th><th>Artigo / fornecedor</th><th>Qtd.</th><th>Unitário</th><th>Subtotal</th></tr></thead><tbody>
${q.lines.map((l) => `<tr><td>${esc(l.sku)}</td><td><i style="background:${l.color}"></i>${esc(l.name)}<small>${esc(l.supplier)}</small></td><td>${l.quantity}</td><td>${money(l.unitCents)}</td><td>${money(l.lineCents)}</td></tr>`).join('')}
</tbody></table></article>
<footer>Subtotal de mobiliário<span>${money(q.subtotalCents)}</span></footer>
<p>Estimativa para discussão. Confirmar disponibilidade, IVA, transporte e montagem antes da adjudicação.</p>
<small>Arqon · Projeto ${esc(r.revision.slice(0, 12))} · Catálogo ${hash(bytes).slice(0, 12)} · Imagem ${r.referenceHash.slice(0, 12)}</small></html>`,
  { flag: 'wx' },
)
