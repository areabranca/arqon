#!/usr/bin/env node
import { copyFileSync, mkdirSync, writeFileSync, constants } from 'node:fs'
import { join } from 'node:path'
const usage = 'Usage: npm create @areabranca/arqon@rc my-house -- --template react|vite|node'
function create(args) {
  if (args.includes('--help') || args.includes('-h')) return console.log(usage)
  const [dir, option, template = 'vite'] = args
  if (
    !dir ||
    !/^[a-z0-9][a-z0-9_-]{0,99}$/.test(dir) ||
    ![1, 3].includes(args.length) ||
    (option && option !== '--template') ||
    !['node', 'react', 'vite'].includes(template)
  )
    throw Error(usage)
  const browser = template !== 'node'
  const version = '1.0.0-rc.18.4'
  const audit = 'npm audit --include=dev --audit-level=high'
  const scripts = {
    setup:
      'npm install --package-lock-only --ignore-scripts && ' +
      audit +
      ' && npm ci --ignore-scripts',
    check: 'arqon-check house.arq',
    dev: browser ? 'vite' : 'node check.mjs',
    build: audit + ' && ' + (browser ? 'vite build' : 'node check.mjs'),
  }
  const dependencies = { '@areabranca/arqon': version }
  if (browser) Object.assign(dependencies, { '@areabranca/arqon-viewer': version, vite: '8.4.5' })
  if (template === 'react') Object.assign(dependencies, { react: '19.2.x', 'react-dom': '19.2.x' })
  mkdirSync(dir)
  const file = (name, text) => writeFileSync(join(dir, name), text, { flag: 'wx' })
  const copy = (name) =>
    copyFileSync(
      new URL('./templates/' + name, import.meta.url),
      join(dir, name),
      constants.COPYFILE_EXCL,
    )
  file(
    'package.json',
    JSON.stringify({ name: dir, private: true, type: 'module', scripts, dependencies }, null, 2) +
      '\n',
  )
  file('.gitignore', 'node_modules/\ndist/\n')
  file(
    'README.md',
    '# ' +
      dir +
      '\n\nRun `npm run setup`, then `npm run dev`. Edit house.arq and run `npm run check` to validate it.\n\n[Arqon guide](https://arqon.areabranca.pt/#docs)\n',
  )
  copy('house.arq')
  const entry = template === 'react' ? 'main.jsx' : browser ? 'main.js' : 'check.mjs'
  copy(entry)
  if (browser) {
    file(
      'index.html',
      '<!doctype html>\n<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Arqon · ' +
        dir +
        '</title><body style="margin:0"><main style="height:100dvh"></main><script type="module" src="./' +
        entry +
        '"></script></body></html>\n',
    )
    file(
      'vite.config.js',
      "import { arqon } from '@areabranca/arqon/vite'\nexport default {base:'./',plugins:[arqon()]}\n",
    )
  }
  console.log('cd ' + dir + '\nnpm run setup\nnpm run dev')
}
try {
  create(process.argv.slice(2))
} catch (e) {
  console.error(e.code === 'EEXIST' ? 'Destination exists. Choose a new directory.' : e.message)
  process.exitCode = 1
}
