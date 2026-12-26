import { createCompiler } from '../sdk/runtime.js'
import {
  reconcileStorey,
  reconcileBuilding,
  type BuildingRequest,
  reconcileAdjacent,
  type AdjacentRequest,
  type StoreyRequest,
} from '../sdk/storey.js'
self.onmessage = async ({
  data,
}: {
  data: { wasm: string; source: string; request: StoreyRequest | AdjacentRequest | BuildingRequest }
}) => {
  try {
    const compile = await createCompiler(
      new Uint8Array(await (await fetch(data.wasm)).arrayBuffer()),
    )
    self.postMessage({
      result:
        'floors' in data.request
          ? reconcileBuilding(data.source, data.request, compile)
          : 'upper' in data.request
            ? reconcileAdjacent(data.source, data.request, compile)
            : reconcileStorey(data.source, data.request, compile),
    })
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
