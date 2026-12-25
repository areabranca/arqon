import encoded from './schependomlaan.b64?raw'
import type { ReferenceGroup } from '../web/view.js'
let pending: Promise<ReferenceGroup[]> | undefined
async function decode() {
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  const { groups } = (await new Response(stream).json()) as { groups: ReferenceGroup[] }
  return groups
}
export function loadReference() {
  return (pending ??= decode())
}
