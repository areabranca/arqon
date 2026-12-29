// Build an offline comparison only from the verified Cycles frame and its own passes.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { review, load, hash, decode } from './frames.mjs'
const [path, output, dir] = process.argv.slice(2)
if (!output?.endsWith('.html')) throw Error('Expected frame.png review.html [variant-folder]')
const { r, frames, reportHash } = review(path),
  e = r.enhancement
const uri = (b) => 'data:image/png;base64,' + b.toString('base64')
const sources = Object.values(frames).map((f) => uri(f.bytes))
let v
if (dir) {
  v = JSON.parse(readFileSync(join(dir, 'generative.json')))
  if (
    v.format !== 'arqon.variant/1' ||
    v.reportHash !== reportHash ||
    v.referenceHash !== r.referenceHash ||
    v.status !== 'pending'
  )
    throw Error('Wrong variant')
  for (const key of ['guided.png', 'candidate.png', 'drift.png']) {
    const b = load(join(dir, key))
    if (hash(b) !== v.files[key]) throw Error('Invalid variant hash')
    const img = decode(b)
    if (key !== 'candidate.png' && (img.width !== r.width || img.height !== r.height))
      throw Error('Invalid variant size')
    sources.push(uri(b))
  }
}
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
*{box-sizing:border-box}body{margin:auto;padding:3vw;max-width:1360px;background:#f4f3ee;color:#192f30;font:16px/1.5 system-ui}header,section{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}strong{font-size:21px}b{color:#056555}h1{font:normal clamp(27px,4vw,48px) Georgia;margin:20px 0}main{aspect-ratio:${r.width}/${r.height};position:relative;overflow:hidden;border-radius:12px}img{height:100%;width:100%;display:block}#a,i{position:absolute;inset:0}i{width:2px;background:white;left:50%}label,select{max-width:100%}select{font:inherit;color:inherit;padding:9px;background:white;border-radius:6px;border:1px solid #ccc}input{accent-color:#087364;width:100%;margin:16px 0}small{overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;text-align:left}td,th{padding:10px 0;border-bottom:1px solid #ccc}td:last-child,th:last-child{text-align:right}article{overflow:auto}h2{font-size:21px;margin-top:30px}
</style>
<header><strong>Arqon <b> / Revisão visual</b></strong><span>${safe(r.view)} · ${r.width} × ${r.height}</span></header>
<h1>Referência e variantes</h1>
<section><b>Esquerda · Cycles original</b><label>Direita <select><option>IA local · redução de ruído</option><option>Profundidade</option><option>Máscara geométrica</option><option>Zona editável</option>${v ? '<option selected>IA · composição guiada</option><option>IA · apresentação integral</option><option>Desvios do resultado bruto</option>' : ''}</select></label></section>
${v ? `<p><b>${v.flagged ? 'Desvios assinalados' : 'Revisão pendente'} · validar antes de utilizar</b><br>Contornos sem correspondência próxima no resultado bruto · ${v.edges ? ((100 * v.missing) / v.edges).toFixed(1) + '%' : 'sem dados'}. Composição guiada · intensidade ${Math.round(v.strength * 100)}% · ${Number(v.locked)} píxeis protegidos.</p>` : ''}
<p id="info"></p><main><img id="b" alt="Variante"><img id="a" alt="Original Cycles"><i></i></main>
<input type="range" aria-label="Divisão entre imagens" value="50">
<small>Referência Cycles · SHA-256 ${safe(r.referenceHash)}</small>
${q ? `<h2>Estimativa de mobiliário ${q.demo ? '· Preços fictícios' : ''}</h2><article><table><thead><tr><th>Referência</th><th>Produto</th><th>Fornecedor</th><th>Qtd.</th><th>Subtotal</th></tr></thead><tbody>${q.lines.map((l) => '<tr>' + [l.sku, l.name, l.supplier, l.quantity, euro(l.lineCents)].map((x) => '<td>' + safe(x) + '</td>').join('') + '</tr>').join('')}</tbody></table></article><section><p>Sem referência · ${safe(q.unmatched)} &nbsp; Sem preço · ${q.missing.length}</p><strong>Subtotal conhecido · ${euro(q.subtotalCents)}</strong></section>` : ''}
<script>
const frames=${JSON.stringify(sources)},get=s=>document.querySelector(s),range=get('input'),choice=get('select')
get('#a').src=frames[0]
range.oninput=()=>{get('#a').style.clipPath='inset(0 '+(100-range.value)+'% 0 0)';get('i').style.left=range.value+'%'}
choice.onchange=()=>{get('#b').src=frames[choice.selectedIndex+1];get('#info').textContent=['Ajuste limitado a ${Number(e.maxChannelDelta)} níveis RGB por canal. A imagem original mantém-se como referência.','Mais claro significa mais próximo.','Vermelho · arquitetura. Verde · mobiliário. Preto · contexto.','Branco · zona autorizada para o filtro. Preto · píxeis preservados.','A mistura conserva as zonas protegidas. Verifique a textura e as formas interiores.','Imagem gerada por IA. Arraste para comparar com o Cycles. Confirme vãos, contornos e materiais antes de apresentar.','Vermelho · contorno sem correspondência. Laranja · variação de cor em zona protegida.'][choice.selectedIndex]}
if(${Boolean(v && r.profile === 'exterior')}){choice.selectedIndex=5;range.value='0'}
range.oninput();choice.onchange()
</script></html>`,
  { flag: 'wx' },
)
