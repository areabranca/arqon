import { createCompiler } from '../sdk/runtime.js'
import {
  reconcileStorey,
  reconcileAdjacent,
  type AdjacentRequest,
  type StoreyRequest,
} from '../sdk/storey.js'
self.onmessage = async ({
  data,
}: {
  data: { wasm: string; source: string; request: StoreyRequest | AdjacentRequest }
}) => {
  try {
    const compile = await createCompiler(
      new Uint8Array(await (await fetch(data.wasm)).arrayBuffer()),
    )
    self.postMessage({
      result:
        'upper' in data.request
          ? reconcileAdjacent(data.source, data.request, compile)
          : reconcileStorey(data.source, data.request, compile),
    })
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
