import Worker from './ifc-worker?worker&inline'
import wasm from 'web-ifc/web-ifc.wasm?url'
import type { Imported } from './ifc-reader'
import { t } from '../web/locale'

// Both local reference workflows use the same size, cancellation and timeout contract.
export function loadIFC(
  file: File,
  loadedFile: (value: Imported) => void,
  fail: (message: string) => void,
) {
  if (!file.size || file.size > 64 * 1024 * 1024) {
    fail(t('Choose an IFC file up to 64 MiB.', 'Escolha um IFC até 64 MiB.'))
    return undefined
  }
  const worker = new Worker()
  const timer = setTimeout(() => {
    worker.terminate()
    fail(
      t(
        'Import timed out. Try a smaller export.',
        'Tempo esgotado. Tente uma exportação mais pequena.',
      ),
    )
  }, 120000)
  function stop() {
    clearTimeout(timer)
    worker.terminate()
  }
  worker.onerror = () => {
    stop()
    fail(t('IFC reader failed. Check this file.', 'Falha de leitura. Verifique o ficheiro.'))
  }
  worker.onmessage = ({ data }: { data: { result?: Imported; error?: string } }) => {
    stop()
    const loaded = data.result
    if (!loaded) {
      fail(data.error ?? 'IFC error')
      return
    }
    loadedFile(loaded)
  }
  worker.postMessage({ file, wasm })
  return stop
}
