import { createCompiler } from '../sdk/runtime.js'
import { reconcileStorey, type StoreyRequest } from '../sdk/storey.js'
self.onmessage = async ({
  data,
}: {
  data: { wasm: string; source: string; request: StoreyRequest }
}) => {
  try {
    const compile = await createCompiler(
      new Uint8Array(await (await fetch(data.wasm)).arrayBuffer()),
    )
    self.postMessage({ result: reconcileStorey(data.source, data.request, compile) })
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
