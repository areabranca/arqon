// Explicit CLI opt-in only. MCP options never resolve filesystem paths.
import { readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, extname, join, relative, isAbsolute, sep } from 'node:path'
import { createHash } from 'node:crypto'
import { assetIds } from '../dist/sdk/visual.js'

const record = (x) => x && typeof x === 'object' && !Array.isArray(x)
function embeddedGLB(bytes) {
  if (
    bytes.length < 20 ||
    bytes.toString('ascii', 0, 4) !== 'glTF' ||
    bytes.readUInt32LE(4) !== 2 ||
    bytes.readUInt32LE(8) !== bytes.length ||
    bytes.toString('ascii', 16, 20) !== 'JSON'
  )
    throw Error('Use GLB 2.0')
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
  if (
    !doc.meshes?.length ||
    doc.animations?.length ||
    doc.skins?.length ||
    doc.cameras?.length ||
    [...(doc.buffers ?? []), ...(doc.images ?? [])].some((item) => 'uri' in item) ||
    doc.extensionsUsed?.includes('KHR_lights_punctual')
  )
    throw Error('Use a static self-contained mesh GLB')
}

export function readLibrary(path, model) {
  const base = dirname(realpathSync(path))
  const data = JSON.parse(readFileSync(path, 'utf8'))
  if (
    !record(data) ||
    Object.keys(data).some((k) => !['models', 'maps', 'environment'].includes(k)) ||
    !record(data.models ?? {}) ||
    !record(data.maps ?? {})
  )
    throw Error('Invalid render library')
  const paths = Object.create(null),
    maps = Object.create(null),
    hash = createHash('sha256')
  hash.update(JSON.stringify(data))
  let bytes = 0
  function file(name, extensions) {
    if (
      typeof name !== 'string' ||
      isAbsolute(name) ||
      !extensions.includes(extname(name).toLowerCase())
    )
      throw Error('Invalid asset filename')
    const actual = realpathSync(join(base, name)),
      rel = relative(base, actual),
      stat = statSync(actual)
    if (
      isAbsolute(rel) ||
      rel.split(sep)[0] === '..' ||
      !stat.isFile() ||
      (bytes += stat.size) > 256 * 1024 * 1024
    )
      throw Error('Keep assets inside library and under 256 MiB')
    const contents = readFileSync(actual)
    if (extensions[0] === '.glb') embeddedGLB(contents)
    hash.update(contents)
    return actual
  }
  for (const [id, value] of Object.entries(data.models ?? {})) {
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(id) || assetIds.includes(id))
      throw Error('Use a unique model ID')
    paths[id] = file(value, ['.glb'])
  }
  for (const [id, channels] of Object.entries(data.maps ?? {})) {
    if (!model.materials.some((m) => m.id === id) || !record(channels))
      throw Error('Invalid material ID or channels')
    maps[id] = Object.create(null)
    for (const [key, value] of Object.entries(channels)) {
      if (!['color', 'roughness', 'normal', 'height'].includes(key))
        throw Error('Unknown PBR channel')
      maps[id][key] = file(value, ['.jpg', '.jpeg', '.png'])
    }
  }
  const environment =
    data.environment === undefined ? undefined : file(data.environment, ['.hdr', '.exr'])
  return { models: Object.keys(paths), paths, maps, environment, digest: hash.digest('hex') }
}
