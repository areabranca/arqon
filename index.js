const url = new URL('./arqon.wasm', import.meta.url)
const bytes = url.protocol === 'file:' && typeof window === 'undefined'
  ? await (await import('node:fs/promises')).readFile(url)
  : await (await fetch(url)).arrayBuffer()
const { instance } = await WebAssembly.instantiate(bytes)
const wasm = instance.exports
export function compile(source) {
  if (typeof source !== 'string') throw new TypeError('Expected source text')
  const input = new TextEncoder().encode(source)
  if (input.length > 65536) throw new RangeError('Maximum source size is 64 KiB')
  const offset = wasm.reserve(input.length)
  new Uint8Array(wasm.memory.buffer, offset, input.length).set(input)
  const start = wasm.run()
  return JSON.parse(new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, start, wasm.length())))
}
