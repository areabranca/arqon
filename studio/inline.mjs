import { readFileSync, writeFileSync } from 'node:fs'
const read = (path) => readFileSync(new URL('./dist/' + path, import.meta.url), 'utf8')
const page = read('index.html')
  .replace(
    /<script type="module" crossorigin src="([^"]+)"><\/script>/,
    (_, path) =>
      '<script type="module">' + read(path).replace(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replace(
    /<link rel="stylesheet" crossorigin href="([^"]+)">/,
    (_, path) => '<style>' + read(path) + '</style>',
  )
if (!page.includes('<style>') || !page.includes('<script type="module">'))
  throw Error('Missing Studio assets')
const notices = [
  '../node_modules/web-ifc/LICENSE.md',
  '../LICENSE',
  '../THIRD-PARTY-NOTICES.txt',
  ...['three', 'react', 'react-dom', 'scheduler', 'monaco-editor', 'lucide-react', 'dompurify'].map(
    (name) => '../node_modules/' + name + '/LICENSE',
  ),
  ...['proj4', 'mgrs', 'wkt-parser', 'polygon-clipping', 'robust-predicates', 'splaytree'].map(
    (name) =>
      '../node_modules/' +
      name +
      '/' +
      (name === 'mgrs'
        ? 'license.md'
        : name === 'splaytree'
          ? 'Readme.md'
          : name === 'robust-predicates'
            ? 'LICENSE'
            : 'LICENSE.md'),
  ),
  '../node_modules/marked/LICENSE.md',
  '../node_modules/monaco-editor/ThirdPartyNotices.txt',
]
  .map((path) => path + '\n' + readFileSync(new URL(path, import.meta.url), 'utf8'))
  .join('\n')
writeFileSync(new URL('./dist/NOTICES.txt', import.meta.url), notices)
writeFileSync(
  new URL('./dist/Arqon-Studio.html', import.meta.url),
  page + '\n<!--' + notices.replaceAll('--', '- -') + '-->',
)
