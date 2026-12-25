import { readIFC } from './ifc-reader'
self.onmessage = async ({ data }: MessageEvent<{ file: File; wasm: string }>) => {
  try {
    const result = await readIFC(new Uint8Array(await data.file.arrayBuffer()), data.wasm)
    self.postMessage({ result })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'IFC import failed' })
  }
}
