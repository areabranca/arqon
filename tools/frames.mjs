import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { PNG } from 'pngjs'

export const hash = (data) => createHash('sha256').update(data).digest('hex')
export const limit = 48 * 1024 * 1024
export function load(path) {
  if (statSync(path).size > limit) throw Error('Oversized image')
  return readFileSync(path)
}
export function decode(bytes) {
  if (
    bytes.length > limit ||
    bytes.length < 33 ||
    bytes.readUInt32BE(0) !== 0x89504e47 ||
    bytes[24] !== 8 ||
    bytes[28] !== 0 ||
    bytes.readUInt32BE(16) * bytes.readUInt32BE(20) > 8400000 ||
    Math.max(bytes.readUInt32BE(16), bytes.readUInt32BE(20)) > 8192
  )
    throw Error('Expected non-interlaced 8-bit PNG up to 8.4 MP')
  const img = PNG.sync.read(bytes)
  for (let i = 3; i < img.data.length; i += 4)
    if (img.data[i] !== 255) throw Error('Transparent image')
  return img
}
export function review(path) {
  if (!path.endsWith('.png')) throw Error('Expected Cycles PNG')
  const stem = path.slice(0, -4),
    report = readFileSync(stem + '.review.json'),
    r = JSON.parse(report)
  if (!r.enhancement?.passes || r.enhancement.referenceHash !== r.referenceHash)
    throw Error('Missing or inconsistent review')
  const frames = {}
  for (const key of ['original', 'enhanced', 'depth', 'mask', 'editable']) {
    const base = key === 'original',
      bytes = load(stem + (base ? '' : '.' + key) + '.png')
    if (
      hash(bytes) !==
      (base ? r.referenceHash : r.enhancement.passes.find((p) => p.name === key)?.sha256)
    )
      throw Error('Mismatched pass ' + key)
    const img = decode(bytes)
    if (img.width !== r.width || img.height !== r.height) throw Error('Wrong pass size')
    frames[key] = { bytes, ...img }
  }
  return { r, frames, reportHash: hash(report) }
}
