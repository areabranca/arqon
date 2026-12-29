import { PNG } from 'pngjs'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { decode, review, load, hash, limit } from './frames.mjs'

const [mode, path, out, input, s = '0.5', promptFile, ...extra] = process.argv.slice(2)
const strength = Number(s)
if (
  !['prepare', 'apply', 'run'].includes(mode) ||
  !out ||
  extra.length ||
  !s.trim() ||
  !(strength >= 0 && strength <= 1) ||
  (mode === 'prepare' ? process.argv.length > 7 : !input) ||
  (mode === 'apply' && promptFile)
)
  throw Error(
    'prepare frame.png folder [prompt.txt] | apply frame.png folder candidate.png [strength] | run frame.png folder adapter.mjs [strength] [prompt.txt]',
  )
if (existsSync(out)) throw Error('Choose a new output directory')
const { r, frames: f, reportHash } = review(path)
const promptPath = mode === 'prepare' ? input : promptFile
const prompt = promptPath
  ? readFileSync(promptPath, 'utf8')
  : r.profile === 'exterior'
    ? 'Produce one photorealistic architectural photograph. Register to the original camera and crop. Keep roof, slab edges, exact opening count, frame divisions, timber battens and doors fixed. Treat depth and segmentation as alignment guides. Use the editable mask for facade materials. Refine stucco grain, reflections and natural shadows. Replace synthetic surroundings with realistic vegetation, grass and atmospheric sky. Preserve paths. No new structures, people, vehicles or graphics. Return a matching opaque RGB PNG.'
    : 'Enhance architectural material texture only. Keep the camera, silhouettes, colours and every object fixed. White editable pixels only. Use depth and segmentation for guidance. Return one matching opaque RGB PNG.'
if (!prompt.trim() || prompt.length > 8000) throw Error('Invalid prompt')
const { width: w, height: h } = r,
  n = w * h
const guides = Object.fromEntries(
  ['original', 'depth', 'mask', 'editable'].map((k) => [k + '.png', f[k].bytes]),
)
const request = {
  format: 'arqon.guides/1',
  width: w,
  height: h,
  prompt,
  images: Object.fromEntries(Object.entries(guides).map(([k, b]) => [k, hash(b)])),
}
function save(files) {
  mkdirSync(out)
  for (const [name, data] of Object.entries(files))
    writeFileSync(join(out, name), data, { flag: 'wx' })
}
const json = (x) => JSON.stringify(x, null, 2) + '\n'
if (mode === 'prepare') {
  save({ ...guides, 'request.json': json(request) })
  process.exit(0)
}
const bytes =
  mode === 'run'
    ? execFileSync(process.execPath, [resolve(input)], {
        input: JSON.stringify({
          ...request,
          png: Object.fromEntries(
            Object.entries(guides).map(([k, b]) => [k, b.toString('base64')]),
          ),
        }),
        timeout: 180000,
        maxBuffer: limit,
      })
    : load(input)
const raw = decode(bytes)
if (Math.abs((raw.width * h) / (raw.height * w) - 1) > 0.005) throw Error('Aspect ratio mismatch')
const a = f.original.data,
  b = Buffer.alloc(4 * n),
  result = Buffer.from(a),
  heat = Buffer.alloc(4 * n, 255)
const depth = f.depth.data,
  mask = f.mask.data,
  edit = f.editable.data
const distance = new Uint8Array(n)
const clamp = (x, max) => Math.max(0, Math.min(x, max - 1))
// Align pixel centres. This corrects resolution only, never camera movement.
for (let i = 0; i < n; i++) {
  const x = (((i % w) + 0.5) * raw.width) / w - 0.5,
    y = ((Math.floor(i / w) + 0.5) * raw.height) / h - 0.5
  const X = Math.floor(x),
    Y = Math.floor(y),
    u = x - X,
    v = y - Y
  const sample = (dx, dy, c) =>
    raw.data[4 * (clamp(Y + dy, raw.height) * raw.width + clamp(X + dx, raw.width)) + c]
  const p = 4 * i
  for (let c = 0; c < 3; c++)
    b[p + c] = Math.round(
      (1 - v) * ((1 - u) * sample(0, 0, c) + u * sample(1, 0, c)) +
        v * ((1 - u) * sample(0, 1, c) + u * sample(1, 1, c)),
    )
  b[p + 3] = 255
  if (
    i % w === 0 ||
    i % w === w - 1 ||
    i < w ||
    i >= n - w ||
    edit[p] !== 255 ||
    !(mask[p] || mask[p + 1])
  )
    continue
  if (
    [p - 4, p + 4, p - 4 * w, p + 4 * w].every(
      (j) =>
        mask[j] === mask[p] && mask[j + 1] === mask[p + 1] && Math.abs(depth[j] - depth[p]) <= 6,
    )
  )
    distance[i] = Math.min(5, distance[i - 1] + 1, distance[i - w] + 1)
}
let locked = 0,
  deviations = 0,
  changed = 0,
  edges = 0,
  missing = 0
const lum = (data, p) => (data[p] * 3 + data[p + 1] * 6 + data[p + 2]) / 10
function edge(data, p) {
  return Math.max(
    Math.abs(lum(data, p - 4) - lum(data, p + 4)),
    Math.abs(lum(data, p - 4 * w) - lum(data, p + 4 * w)),
  )
}
function nearby(p) {
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) if (edge(b, p + 4 * (dy * w + dx)) >= 24) return true
  return false
}
for (let i = n - 1; i >= 0; i--) {
  const p = i * 4
  if (distance[i]) distance[i] = Math.min(distance[i], distance[i + 1] + 1, distance[i + w] + 1)
  const delta = Math.max(...[0, 1, 2].map((c) => Math.abs(a[p + c] - b[p + c])))
  const warn = !distance[i] && delta > 32
  if (!distance[i]) locked++
  if (warn) deviations++
  let lost = false
  if (i % w >= 3 && i % w < w - 3 && i >= 3 * w && i < n - 3 * w && edge(a, p) >= 40) {
    edges++
    if (!nearby(p)) {
      lost = true
      missing++
    }
  }
  const grey = Math.round(lum(a, p) * 0.55)
  heat[p] = warn || lost ? 255 : grey
  heat[p + 1] = lost ? 30 : warn ? 160 : grey
  heat[p + 2] = warn || lost ? 32 : grey
  const alpha = ((strength * distance[i]) / 5) * Math.min(1, 32 / Math.max(1, delta))
  for (let c = 0; c < 3; c++) result[p + c] = Math.round(a[p + c] + alpha * (b[p + c] - a[p + c]))
  const different = result[p] !== a[p] || result[p + 1] !== a[p + 1] || result[p + 2] !== a[p + 2]
  if (!distance[i] && different) throw Error('Protected pixel changed')
  if (different) changed++
}
const png = (data) => PNG.sync.write({ width: w, height: h, data })
const files = { 'candidate.png': bytes, 'guided.png': png(result), 'drift.png': png(heat) }
const audit = {
  format: 'arqon.variant/1',
  status: 'pending',
  mode,
  referenceHash: r.referenceHash,
  reportHash,
  revision: r.revision,
  geometryHash: r.geometryHash,
  camera: r.camera,
  guides: request.images,
  ...(mode === 'run' ? { prompt } : {}),
  strength,
  sourceSize: [raw.width, raw.height],
  size: [w, h],
  locked,
  changed,
  protectedChanged: 0,
  deviations,
  edges,
  missing,
  flagged: !edges || missing > edges * 0.1 || deviations > locked * 0.15,
  files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, hash(v)])),
}
save({ ...files, 'generative.json': json(audit) })
console.log(json(audit))
