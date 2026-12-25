import { mount } from '#viewer'
import { createCompiler } from '#runtime'
import { localizePlayground, mountLocaleSwitch } from './locale.js'

function embed(id: string): string {
  const value = document.getElementById(id)?.textContent
  if (!value) throw new Error('Missing embedded ' + id)
  return value
}

localizePlayground()
const header = document.querySelector('header')
if (header) mountLocaleSwitch(header)

const bytes = Uint8Array.from(atob(embed('wasm')), (c) => c.charCodeAt(0))
const [studios, quinta] = JSON.parse(embed('sample')) as [string, string]
mount(await createCompiler(bytes), studios, { quinta })
