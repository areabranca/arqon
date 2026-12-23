import { mount } from '#viewer'
import { createCompiler } from '#runtime'

function embed(id: string): string {
  const value = document.getElementById(id)?.textContent
  if (!value) throw new Error('Missing embedded ' + id)
  return value
}
const bytes = Uint8Array.from(atob(embed('wasm')), (c) => c.charCodeAt(0))
mount(await createCompiler(bytes), JSON.parse(embed('sample')) as string)
