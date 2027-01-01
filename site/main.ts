import { portal } from './portal'
import { formatArq } from '../sdk/format'
import { snapshot, unpack } from './share'
import '@fontsource/jetbrains-mono/latin-400.css'
import './style.css'
import { EditorView, basicSetup } from 'codemirror'
import { EditorState } from '@codemirror/state'
import { StreamLanguage, syntaxHighlighting, HighlightStyle } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import {
  createIcons,
  Github,
  Share2,
  AlignLeft,
  ArrowUpRight,
  Blocks,
  ChevronDown,
  Download,
  FileCode2,
  RotateCcw,
  Copy,
  Box,
  Scan,
  ScanLine,
  Maximize2,
  Layers,
  Lightbulb,
  ArrowRight,
} from 'lucide'
import type { Viewer } from '@areabranca/arqon-viewer'
import { createCompiler } from '../sdk/runtime'
import wasm from '../arqon.wasm?url'
import samples from './examples.json'
import { marked } from 'marked'
import guide from './guide.md?raw'

const $ = (id: string) => document.getElementById(id)!
const select = $('samples') as HTMLSelectElement
const files = import.meta.glob(
  '../examples/{courtyard,house,coordination,interiors,networks,points,connections,materials,components}.arq',
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>
const originals = new Map(samples.map(([id]) => [id, files['../examples/' + id + '.arq']]))
const drafts = new Map<string, EditorState>()
const chapters = guide
  .trim()
  .split(/\n---\n/)
  .map((s) => s.trim())
const sections = ['docs', 'language', 'api', 'integrations', 'agents', 'exchange', 'systems']
sections.forEach((slug, i) => {
  const link = document.createElement('a')
  link.href = '#' + slug
  link.textContent = chapters[i].split('\n')[0].slice(2)
  $('toc').append(link)
})
const search = $('find-doc') as HTMLInputElement
const topics = chapters.flatMap((chapter, i) =>
  chapter.split(/^## /m).map((part, k) => ({
    title: part.split('\n')[0].replace(/^# /, ''),
    slug: sections[i],
    k,
    text: part.toLowerCase(),
  })),
)
search.oninput = () => {
  const q = search.value.trim().toLowerCase()
  $('matches').hidden = !q
  $('toc').hidden = !!q
  const links = topics
    .filter((row) => row.text.includes(q))
    .map((row) => {
      const a = document.createElement('a')
      a.textContent = row.title
      a.href = '#' + row.slug + '/' + row.k
      return a
    })
  $('matches').replaceChildren(...links)
  if (!links.length) $('matches').textContent = 'No matching topics'
}
for (const [id, title, category, tip] of samples) {
  select.add(new Option(title, id))
  const a = document.createElement('a')
  a.href = '#play/' + id
  a.innerHTML = '<small>' + category + '</small><h2>' + title + ' ↗</h2><p>' + tip + '</p>'
  $('cards').append(a)
}
createIcons({
  icons: {
    Github,
    Share2,
    AlignLeft,
    ArrowUpRight,
    Blocks,
    ChevronDown,
    Download,
    FileCode2,
    RotateCcw,
    Copy,
    Box,
    Scan,
    ScanLine,
    Maximize2,
    Layers,
    Lightbulb,
    ArrowRight,
  },
})
const lang = StreamLanguage.define({
  token(s) {
    if (s.eatSpace()) return null
    if (s.match('//')) {
      s.skipToEnd()
      return 'comment'
    }
    if (s.match(/"[^"]*"?/)) return 'string'
    if (s.match(/^-?\d+(?:\.\d+)?/)) return 'number'
    if (s.match(/^(mm|cm|m2|m3|m|EUR|kg)\b/)) return 'unit'
    if (s.match(/^[a-z_][a-z_0-9]*/)) return 'keyword'
    if (s.match(/^[A-Z]\w*/)) return 'typeName'
    s.next()
    return null
  },
})
const highlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#76debc' },
  { tag: tags.number, color: '#f9a88a' },
  { tag: tags.typeName, color: '#ffdb95' },
  { tag: tags.unit, color: '#91bbff' },
  { tag: tags.comment, color: '#95a9b5' },
  { tag: tags.string, color: '#b7cdff' },
])
let current = '',
  timer = 0,
  issue = 0,
  toast = 0
let compiler: Awaited<ReturnType<typeof createCompiler>> | undefined
let mount: typeof import('@areabranca/arqon-viewer').createViewer | undefined
let viewer: Viewer | undefined,
  mode: '3d' | 'plan' = '3d',
  reframe = true
const state = (doc: string) =>
  EditorState.create({
    doc,
    extensions: [
      basicSetup,
      lang,
      syntaxHighlighting(highlight),
      EditorView.contentAttributes.of({ 'aria-label': 'Arqon source', spellcheck: 'false' }),
      EditorView.theme({ '&': { height: '100%' } }, { dark: true }),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) {
          clearTimeout(timer)
          timer = window.setTimeout(render, 200)
        }
        if (u.docChanged || u.selectionSet) cursor()
      }),
    ],
  })
const editor = new EditorView({ parent: $('editor'), state: state('') })
function cursor() {
  const pos = editor.state.selection.main.head,
    line = editor.state.doc.lineAt(pos)
  $('cursor').textContent = 'Ln ' + line.number + ', Col ' + (pos - line.from + 1)
}
function render() {
  if (!compiler || !current || $('play').hidden) return
  const status = $('status')
  issue = 0
  try {
    const result = compiler(editor.state.doc.toString())
    if (!result.success) {
      const d = result.diagnostics[0]
      issue = d?.line || 1
      throw Error('Line ' + issue + ' · ' + (d?.message ?? 'Invalid source'))
    }
    const model = result.model
    const rooms = model.floors.flatMap((f) => f.rooms)
    const area = rooms.reduce((a, r) => a + r.area, 0)
    $('stats').textContent =
      model.floors.length +
      ' floor' +
      (model.floors.length === 1 ? '' : 's') +
      '   ·   ' +
      rooms.length +
      ' room' +
      (rooms.length === 1 ? '' : 's') +
      '   ·   ' +
      Number(area.toFixed(2)) +
      ' m²'
    $('picked').textContent = ''
    status.textContent = 'Compiled successfully'
    status.classList.remove('invalid')
    $('stale').hidden = true
    if (!mount) return
    try {
      if (!viewer) {
        viewer = mount($('host'), model, {
          mode,
          onPick: (key) => {
            $('picked').textContent = key ?? ''
          },
        })
        // Keep the published viewer's floor and layer controls. The outer toolbar owns mode and fit.
        const shadow = $('host').firstElementChild?.shadowRoot
        if (shadow) {
          const style = document.createElement('style')
          style.textContent =
            ' :host,section{background:transparent}section nav label:has(input:disabled),.levels:has(#explode:disabled){display:none}section nav{height:auto;justify-content:center;gap:12px;padding:10px;font-size:12px;color:#526664}section nav b,#plan,#fit,footer{display:none}label{display:flex;align-items:center;gap:3px}input{accent-color:#087965}canvas{filter:drop-shadow(0 12px 9px #253c3925)}.levels{top:40px}#info{top:auto;bottom:15px}'
          shadow.append(style)
        }
      } else viewer.show(model)
      if (reframe) viewer.fit()
      reframe = false
      $('loading').hidden = true
    } catch (e) {
      $('loading').hidden = false
      $('loading').textContent = 'Preview unavailable. Check WebGL 2 support. ' + String(e)
    }
  } catch (e) {
    status.classList.add('invalid')
    status.textContent = e instanceof Error ? e.message : String(e)
    $('stale').hidden = !viewer
    if (!viewer) {
      $('loading').hidden = false
      $('loading').textContent = 'Fix the source to see a preview.'
    }
  }
}
function load(id: string) {
  if (current) drafts.set(current, editor.state)
  current = id
  editor.setState(drafts.get(id) ?? state(originals.get(id)!))
  select.value = id
  $('filename').textContent = id + '.arq'
  $('tip').textContent =
    samples.find((x) => x[0] === id)?.[3] ??
    'Shared snapshot · Review the source before using this model.'
  cursor()
  reframe = true
  render()
}
function route(): void {
  const [page, id] = location.hash.slice(1).split('/')
  if (page === 'share') {
    try {
      const payload = location.hash.match(/^#share\/v1\/([^/]+)$/)?.[1] ?? ''
      const text = unpack(payload)
      if (originals.get('shared') !== text) {
        if (current === 'shared') current = ''
        drafts.delete('shared')
        if (!originals.has('shared')) select.add(new Option('Shared draft', 'shared'))
        originals.set('shared', text)
      }
    } catch {
      notice('Invalid shared link. Check that the entire link was copied.')
      history.replaceState(null, '', '#play')
      return route()
    }
  }
  const i = sections.indexOf(page)
  $('docs').hidden = i < 0
  $('gallery').hidden = page !== 'examples'
  $('portal').hidden = page !== 'extensions'
  $('play').hidden = i >= 0 || page === 'examples' || page === 'extensions'
  if (page === 'extensions') portal(id)
  if (i >= 0)
    document.querySelector('article')!.innerHTML = marked.parse(chapters[i], { async: false })
  else if (!$('play').hidden)
    load(page === 'share' ? 'shared' : originals.has(id) ? id : current || 'courtyard')
  document.title =
    'Arqon by Areabranca · ' +
    (i >= 0
      ? chapters[i].split('\n')[0].slice(2)
      : page === 'examples'
        ? 'Examples'
        : page === 'extensions'
          ? 'Extensions'
          : 'Playground')
  document
    .querySelectorAll<HTMLAnchorElement>('nav a,#toc a')
    .forEach((a) =>
      a.classList.toggle(
        'active',
        a.hash ===
          '#' +
            (a.closest('#toc')
              ? page
              : i >= 0 && page !== 'api'
                ? 'docs'
                : page === 'share'
                  ? 'play'
                  : page || 'play'),
      ),
    )
  if ($('play').hidden && viewer) {
    viewer.dispose()
    viewer = undefined
  }
  expand(false)
  scrollTo(0, 0)
  if (i >= 0 && id && /^\d+$/.test(id)) {
    search.value = ''
    $('matches').hidden = true
    $('toc').hidden = false
    document.querySelectorAll('article h1,article h2')[Number(id)]?.scrollIntoView()
  }
}
select.onchange = () => {
  location.hash = 'play/' + select.value
}
$('status').onclick = () => {
  if (!issue) return
  const line = editor.state.doc.line(Math.min(issue, editor.state.doc.lines))
  editor.dispatch({ selection: { anchor: line.from, head: line.to }, scrollIntoView: true })
  editor.focus()
}
$('reset').onclick = () => {
  const doc = originals.get(current)!
  if (doc === editor.state.doc.toString() || !confirm('Reset this example to its original source?'))
    return
  editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: doc } })
  reframe = true
}
function notice(msg: string) {
  $('notice').textContent = msg
  $('notice').hidden = false
  clearTimeout(toast)
  toast = window.setTimeout(() => {
    $('notice').hidden = true
  }, 2200)
}
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(editor.state.doc.toString())
    notice('Source copied')
  } catch {
    notice('Select the source and copy it manually.')
  }
}
$('format').onclick = () => {
  const src = editor.state.doc.toString()
  const formatted = formatArq(src)
  if (src !== formatted)
    editor.dispatch({ changes: { from: 0, to: src.length, insert: formatted } })
  notice(src === formatted ? 'Already formatted' : 'Source formatted')
}
const modal = $('sharing') as HTMLDialogElement
const url = $('url') as HTMLInputElement
$('share').onclick = () => {
  try {
    const base =
      location.protocol === 'file:'
        ? 'https://arqon.areabranca.pt/'
        : location.origin + location.pathname
    $('copyLink').textContent = 'Copy link'
    url.value = base + '#share/v1/' + snapshot(editor.state.doc.toString())
    modal.showModal()
    url.select()
  } catch (e) {
    notice((e as Error).message)
  }
}
$('copyLink').onclick = async () => {
  try {
    await navigator.clipboard.writeText(url.value)
    modal.close()
    notice('Snapshot link copied')
  } catch {
    url.select()
    $('copyLink').textContent = 'Copy manually'
  }
}
$('download').onclick = () => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([editor.state.doc.toString()], { type: 'text/plain' }))
  a.download = current + '.arq'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
for (const id of ['model', 'plan'])
  $(id).onclick = () => {
    mode = id === 'plan' ? 'plan' : '3d'
    viewer?.setMode(mode)
    for (const key of ['model', 'plan']) $(key).setAttribute('aria-pressed', String(key === id))
  }
$('fit').onclick = () => viewer?.fit()
function expand(on: boolean) {
  document.body.classList.toggle('expanded', on)
  $('expand').setAttribute('aria-pressed', String(on))
  $('expand').title = on ? 'Restore preview' : 'Expand preview'
  $('expand').setAttribute('aria-label', $('expand').title)
}
$('expand').onclick = () => expand(!document.body.classList.contains('expanded'))
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') expand(false)
})
window.onhashchange = route
route()
fetch(wasm)
  .then((r) => r.arrayBuffer())
  .then((b) => createCompiler(new Uint8Array(b)))
  .then((c) => {
    compiler = c
    render()
  })
  .catch(() => {
    $('status').textContent = 'Compiler unavailable. Reload to retry.'
  })
import('@areabranca/arqon-viewer')
  .then((m) => {
    mount = m.createViewer
    render()
  })
  .catch(() => {
    $('loading').textContent = 'Viewer unavailable. Reload to retry.'
  })
