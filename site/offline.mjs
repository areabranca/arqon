import { readFileSync as file, writeFileSync } from 'node:fs'
const root = 'dist/offline/'
const read = (p) => file(root + p, 'utf8')
const url = (path, type) => 'data:' + type + ';base64,' + file(root + path).toString('base64')
const html = read('index.html')
  .replaceAll('./mark.svg', url('mark.svg', 'image/svg+xml'))
  .replace(/<link rel="stylesheet"[^>]*href="([^"]+)">/, (_, p) => '<style>' + read(p) + '</style>')
  .replace(
    /<script type="module"[^>]*src="([^"]+)"><\/script>/,
    (_, p) => '<script type="module">' + read(p).replace(/<\/script/gi, '<\\/script') + '</script>',
  )
const files = JSON.stringify({
  './notices.txt': read('notices.txt'),
  './llms.txt': read('llms.txt'),
  './guide.md': read('guide.md'),
}).replaceAll('<', '\\u003c')
writeFileSync(
  'dist/Arqon-Playground.html',
  html.replace(
    '</body>',
    () => `<script>
document.addEventListener('click',event=>{
 const link=event.target.closest('a')
 if(!link)return
 const path=link.getAttribute('href')
 const files=${files}
 if(!Object.hasOwn(files,path))return
 event.preventDefault()
 const a=document.createElement('a')
 a.download=path.slice(2)
 a.href=URL.createObjectURL(new Blob([files[path]],{type:'text/plain'}))
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
})
</script></body>`,
  ),
)
