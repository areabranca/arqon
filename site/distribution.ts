export const repo = 'https://github.com/areabranca/arqon'
export const kinds = { sketchup: 'rbz', vscode: 'vsix', studio: 'html' }
export type Product = keyof typeof kinds
export const products = Object.keys(kinds) as Product[]
// A desktop release needs explicit approval here after manual acceptance.
const stable: Product[] = []
export const versionPattern = /^\d+\.\d+\.\d+(?:-rc\.\d+(?:\.\d+){0,2})?$/
export function channel(id: Product, release: string) {
  return !release.includes('-') && stable.includes(id) ? 'stable' : 'experimental'
}
export function filename(id: Product, version: string) {
  if (!versionPattern.test(version)) throw Error('Invalid version')
  return 'arqon-' + id + '-' + version + '.' + kinds[id]
}
export interface Entry {
  id: Product
  version: string
  file: string
  bytes: number
  sha256: string
  channel: string
}
export interface Manifest {
  schema: 1
  release: string
  entries: Entry[]
}
export function checked(m: Manifest): Manifest {
  if (
    m?.schema !== 1 ||
    typeof m.release !== 'string' ||
    !versionPattern.test(m.release) ||
    !Array.isArray(m.entries) ||
    m.entries.length !== products.length
  )
    throw Error('Invalid manifest')
  for (const id of products) {
    const a = m.entries.find((x) => x.id === id)
    if (
      !a ||
      typeof a.version !== 'string' ||
      a.file !== filename(id, a.version) ||
      a.channel !== channel(id, m.release) ||
      !Number.isSafeInteger(a.bytes) ||
      a.bytes <= 0 ||
      a.bytes > 100000000 ||
      typeof a.sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(a.sha256)
    )
      throw Error('Invalid asset: ' + id)
  }
  return m
}
interface Asset {
  name: string
  size: number
  digest: string
  state: string
}
interface Release {
  tag_name: string
  assets: Asset[]
  draft: boolean
  prerelease: boolean
}
export function published(r: Release): Manifest | null {
  try {
    const release = r.tag_name.slice(1)
    if (
      r.draft ||
      r.tag_name[0] !== 'v' ||
      !versionPattern.test(release) ||
      r.prerelease !== release.includes('-')
    )
      return null
    const ready = r.assets.filter(
      (a) => a.state === 'uploaded' && a.size > 0 && /^sha256:[a-f0-9]{64}$/.test(a.digest),
    )
    if (!ready.some((a) => a.name === 'arqon-manifest-' + release + '.json')) return null
    return checked({
      schema: 1,
      release,
      entries: products.map((id) => {
        const prefix = 'arqon-' + id + '-',
          ext = '.' + kinds[id]
        const files = ready.filter((a) => a.name.startsWith(prefix) && a.name.endsWith(ext))
        if (files.length !== 1) throw Error('Incomplete release')
        const a = files[0]!
        return {
          id,
          file: a.name,
          channel: channel(id, release),
          version: a.name.slice(prefix.length, -ext.length),
          bytes: a.size,
          sha256: a.digest.slice(7),
        }
      }),
    })
  } catch {
    return null
  }
}
export function newest(a: string, b: string) {
  const key = (v: string) => {
    const [base, rc] = v.split('-rc.')
    return [...base!.split('.').map(Number), ...(rc ? rc.split('.').map(Number) : [Infinity])]
  }
  const x = key(a),
    y = key(b)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const diff = (y[i] ?? -1) - (x[i] ?? -1)
    if (diff) return diff
  }
  return 0
}
export async function verify(entry: Pick<Entry, 'bytes' | 'sha256'>, bytes: ArrayBuffer) {
  if (bytes.byteLength !== entry.bytes) throw Error('Unexpected size')
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  if (Array.from(hash, (n) => n.toString(16).padStart(2, '0')).join('') !== entry.sha256)
    throw Error('Checksum mismatch')
}
