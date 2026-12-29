// Build an offline comparison only from the verified Cycles frame and its own passes.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const [path, output] = process.argv.slice(2)
if (!path?.endsWith('.png') || !output?.endsWith('.html'))
  throw Error('Use node tools/visual-review.mjs salon.png review.html')
const stem = path.slice(0, -4),
  r = JSON.parse(readFileSync(stem + '.review.json', 'utf8'))
const e = r.enhancement
if (!e?.passes || e.referenceHash !== r.referenceHash) throw Error('Missing or inconsistent review')
const sources = ['', 'enhanced', 'depth', 'mask', 'editable'].map((name) => {
  const data = readFileSync(stem + (name ? '.' + name : '') + '.png')
  const hash = name ? e.passes.find((p) => p.name === name)?.sha256 : r.referenceHash
  if (
    createHash('sha256').update(data).digest('hex') !== hash ||
    data.readUInt32BE(16) !== r.width ||
    data.readUInt32BE(20) !== r.height
  )
    throw Error('Mismatched pass ' + name)
  return 'data:image/png;base64,' + data.toString('base64')
})
const safe = (x) =>
  String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const euro = (n) =>
  n === null
    ? '—'
    : new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(n / 100)
const q = r.proposal
writeFileSync(
  output,
  `<!doctype html><html lang="pt"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Arqon · Revisão visual</title>
<style>
*{box-sizing:border-box}body{margin:auto;padding:3vw;max-width:1360px;background:#f4f3ee;color:#192f30;font:16px/1.5 system-ui}header,section{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}strong{font-size:21px}b{color:#056555}h1{font:normal clamp(27px,4vw,48px) Georgia;margin:20px 0}main{position:relative;overflow:hidden;border-radius:12px}img{width:100%;display:block}#a,i{position:absolute;inset:0}i{width:2px;background:white;left:50%}select{font:inherit;color:inherit;padding:9px;background:white;border-radius:6px;border:1px solid #ccc}input{accent-color:#087364;width:100%;margin:16px 0}small{overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;text-align:left}td,th{padding:10px 0;border-bottom:1px solid #ccc}td:last-child,th:last-child{text-align:right}article{overflow:auto}h2{font-size:21px;margin-top:30px}
</style>
<header><strong>Arqon <b> / Revisão visual</b></strong><span>${safe(r.view)} · ${r.width} × ${r.height}</span></header>
<h1>Referência e variantes</h1>
<section><b>Esquerda · Cycles original</b><label>Direita <select><option>IA local · redução de ruído</option><option>Profundidade</option><option>Máscara geométrica</option><option>Zona editável</option></select></label></section>
<p id="info"></p><main><img id="b" alt="Variante"><img id="a" alt="Original Cycles"><i></i></main>
<input type="range" aria-label="Divisão entre imagens" value="50">
<small>Referência Cycles · SHA-256 ${safe(r.referenceHash)}</small>
${q ? `<h2>Estimativa de mobiliário ${q.demo ? '· Preços fictícios' : ''}</h2><article><table><thead><tr><th>Referência</th><th>Produto</th><th>Fornecedor</th><th>Qtd.</th><th>Subtotal</th></tr></thead><tbody>${q.lines.map((l) => '<tr>' + [l.sku, l.name, l.supplier, l.quantity, euro(l.lineCents)].map((x) => '<td>' + safe(x) + '</td>').join('') + '</tr>').join('')}</tbody></table></article><section><p>Sem referência · ${safe(q.unmatched)} &nbsp; Sem preço · ${q.missing.length}</p><strong>Subtotal conhecido · ${euro(q.subtotalCents)}</strong></section>` : ''}
<script>
const frames=${JSON.stringify(sources)},get=s=>document.querySelector(s),range=get('input'),choice=get('select')
get('#a').src=frames[0]
range.oninput=()=>{get('#a').style.clipPath='inset(0 '+(100-range.value)+'% 0 0)';get('i').style.left=range.value+'%'}
choice.onchange=()=>{get('#b').src=frames[choice.selectedIndex+1];get('#info').textContent=['Ajuste limitado a ${Number(e.maxChannelDelta)} níveis RGB por canal. A imagem original mantém-se como referência.','Mais claro significa mais próximo.','Vermelho · arquitetura. Verde · mobiliário. Preto · contexto.','Branco · zona autorizada para o filtro. Preto · píxeis preservados.'][choice.selectedIndex]}
range.oninput();choice.onchange()
</script></html>`,
  { flag: 'wx' },
)
