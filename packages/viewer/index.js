import { localizeViewer } from '../../web/locale.ts'
import shell from '../../web/index.html?raw'
import { mount } from '../../web/view.ts'

const css = shell.split('<style>')[1].split('</style>')[0]
const html = shell.slice(shell.indexOf('<header>'), shell.indexOf('<script'))
const result = (model) => ({ success: true, model, diagnostics: [] })

// Each instance owns a fresh shadow tree. Leave the host and its children intact.
export function createViewer(host, model, { mode = '3d', onPick } = {}) {
  const box = document.createElement('div')
  box.style.cssText = 'display:block;width:100%;height:100%;min-height:240px'
  const root = document.createElement('div')
  root.innerHTML =
    '<style>' +
    css +
    `
  :host{font:14px system-ui;color:#192f34;background:#eff1ee}
  .arqon,main,section{display:block;width:100%;height:100%;min-height:240px}
  header,aside{display:none}
  section nav{flex-wrap:wrap;gap:6px;padding:8px;pointer-events:none}
  section nav>*{pointer-events:auto}
  @media(max-width:720px){section{height:100%}}
  </style>` +
    html
  root.className = 'arqon'
  localizeViewer(root)
  box.attachShadow({ mode: 'open' }).append(root)
  host.append(box)
  let viewer
  let plan = false
  const toggle = root.querySelector('#plan')
  toggle.addEventListener('click', () => {
    plan = !plan
  })
  const active = () => {
    if (!viewer) throw Error('Viewer disposed')
    return viewer
  }
  function setMode(next) {
    active()
    if (next !== 'plan' && next !== '3d') throw Error('Expected plan or 3d')
    if (plan !== (next === 'plan')) toggle.click()
  }
  try {
    viewer = mount(() => result(model), '', { root, embedded: true, onPick, preserveView: true })
    setMode(mode)
  } catch (error) {
    viewer?.dispose()
    box.remove()
    throw error
  }
  return {
    show(next) {
      active().show(result(next))
      model = next
    },
    fit() {
      active()
      root.querySelector('#fit').click()
    },
    setMode,
    dispose() {
      viewer?.dispose()
      viewer = undefined
      box.remove()
    },
  }
}
