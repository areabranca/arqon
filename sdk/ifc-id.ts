// Encode the first 128 digest bits using IFC's 22-character alphabet.
export async function globalId(key: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  const bytes = new Uint8Array(hash, 0, 16)
  bytes[6] = (bytes[6]! & 15) | 128
  bytes[8] = (bytes[8]! & 63) | 128
  let n = bytes.reduce((a, b) => a * 256n + BigInt(b), 0n),
    out = ''
  const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$'
  for (let i = 0; i < 22; i++) {
    out = alphabet[Number(n % 64n)]! + out
    n >>= 6n
  }
  return out
}
