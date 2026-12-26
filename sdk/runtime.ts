import type { Result } from './model.js'

interface ArqonExports extends WebAssembly.Exports {
  memory: WebAssembly.Memory
  reserve(length: number): number
  run(): number
  length(): number
}

function assertABI(exports: WebAssembly.Exports): asserts exports is ArqonExports {
  if (
    !(exports.memory instanceof WebAssembly.Memory) ||
    !['reserve', 'run', 'length'].every((name) => typeof exports[name] === 'function')
  ) {
    throw new Error('Invalid Arqon WASM exports')
  }
}

export async function createCompiler(bytes: Uint8Array<ArrayBuffer>) {
  const { instance } = await WebAssembly.instantiate(bytes)
  const wasm = instance.exports
  assertABI(wasm)
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()
  return function compile(source: string): Result {
    if (typeof source !== 'string') throw new TypeError('Expected source text')
    const input = encoder.encode(source)
    if (input.length > 262144) throw new RangeError('Maximum source size is 256 KiB')
    const offset = wasm.reserve(input.length)
    new Uint8Array(wasm.memory.buffer, offset, input.length).set(input)
    const start = wasm.run()
    // Trusted IR from the bundled Rust compiler. External JSON needs separate validation.
    return JSON.parse(
      decoder.decode(new Uint8Array(wasm.memory.buffer, start, wasm.length())),
    ) as Result
  }
}
