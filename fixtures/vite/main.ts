import courtyard from './courtyard.arq'
import studios from './studios.arq'
import { mount, type ViewerHandle } from '../../web/view.ts'
import type { Result } from '../../sdk/model.ts'
import { localizePlayground, mountLocaleSwitch } from '../../web/locale.ts'

localizePlayground()
const header = document.querySelector('header')
if (header) mountLocaleSwitch(header)

type Sample = typeof courtyard | typeof studios
const picker = document.querySelector<HTMLSelectElement>('#fixture')!
const isStudios = new URLSearchParams(location.search).get('example') === 'studios'
picker.value = isStudios ? 'studios' : 'courtyard'
picker.onchange = () => {
  location.search = '?example=' + picker.value
}
function resultOf(module: Sample): Result {
  if (module.stale) return { success: false, diagnostics: [...module.diagnostics] }
  return { success: true, diagnostics: [], model: module.model }
}

let current: Sample = isStudios ? studios : courtyard
let view: ViewerHandle | undefined

function mark() {
  const banner = document.querySelector('#banner')
  if (banner instanceof HTMLElement) banner.hidden = !current.stale
  document.body.dataset.rooms = current.ids.rooms.join(',')
  document.body.dataset.stale = String(current.stale)
  document.body.dataset.viewers = String(document.querySelectorAll('canvas').length)
  if (!current.stale)
    document.body.dataset.area = String(current.project.measure('floorArea').value)
  const diagnostic = current.diagnostics[0]
  if (diagnostic)
    document.body.dataset.error =
      diagnostic.code + ' · Line ' + diagnostic.line + ' · ' + diagnostic.message
  else delete document.body.dataset.error
}

function start() {
  view?.dispose()
  view = mount(() => resultOf(current), current.source, { preserveView: true })
  view.show(resultOf(current), current.source)
  mark()
}

start()

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    view?.dispose()
    view = undefined
  })
  function refresh(next: Sample) {
    const camera = view?.camera()
    current = next
    view?.show(resultOf(current), current.source)
    mark()
    if (camera) document.body.dataset.camera = [camera.x, camera.y, camera.z].join(',')
  }
  import.meta.hot.accept('./courtyard.arq', (mod) => {
    if (!isStudios && mod) refresh(mod.default)
  })
  import.meta.hot.accept('./studios.arq', (mod) => {
    if (isStudios && mod) refresh(mod.default)
  })
}
