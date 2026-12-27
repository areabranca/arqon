import { readFileSync, readdirSync, existsSync } from 'node:fs'
const read = (path) => readFileSync(path, 'utf8')
export function notices() {
  const texts = ['Arqon', read('../LICENSE'), read('../THIRD-PARTY-NOTICES.txt')]
  const lock = JSON.parse(read('package-lock.json'))
  for (const [path, pkg] of Object.entries(lock.packages)) {
    if (
      !path ||
      !existsSync(path) ||
      !/^node_modules\/(?:@areabranca|@codemirror|@fontsource|@lezer|@marijn|codemirror|crelt|earcut|lucide|marked|style-mod|three|w3c-keyname)/.test(
        path,
      )
    )
      continue
    const licenses = readdirSync(path).filter((f) =>
      /^(licen[cs]e|third-party-notices)(\..*)?$/i.test(f),
    )
    if (!licenses.length) throw Error('Missing license for ' + path)
    texts.push(path.slice(13) + ' ' + pkg.version, ...licenses.map((f) => read(path + '/' + f)))
  }
  return texts.join('\n\n')
}
