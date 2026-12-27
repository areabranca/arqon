const maxBytes = 12288
export function snapshot(source: string) {
  const bytes = new TextEncoder().encode(source)
  if (!bytes.length || bytes.length > maxBytes)
    throw Error('Share 1 byte to 12 KiB of source. Use Download for larger drafts.')
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}
export function unpack(value: string) {
  if (value.length > 16384 || !/^[A-Za-z0-9_-]+$/.test(value)) throw Error('Invalid snapshot')
  const bytes = Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
    c.charCodeAt(0),
  )
  const src = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  if (snapshot(src) !== value) throw Error('Invalid snapshot')
  return src
}
