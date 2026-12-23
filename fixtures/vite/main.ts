import courtyard from './courtyard.arq'
import { mount, type ViewerHandle } from '../../web/view.ts'
import type { Result } from '../../sdk/model.ts'

function resultOf(module: typeof courtyard): Result {
  if (module.stale) return { success: false, diagnostics: [...module.diagnostics] }
  return { success: true, diagnostics: [], model: module.model }
}

let current = courtyard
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
  import.meta.hot.accept('./courtyard.arq', (mod) => {
    if (!mod) return
    const camera = view?.camera()
    current = mod.default
    view?.show(resultOf(current), current.source)
    mark()
    if (camera) document.body.dataset.camera = [camera.x, camera.y, camera.z].join(',')
  })
}
