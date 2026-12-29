import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { preview, sceneGeometry } from './preview.js'
import { hostedParts } from './forms.js'
import { readStudy, solarStudy } from './studies.js'
import type { Model } from './model.js'

type Point = [number, number, number]
type Camera = { eye: Point; target: Point; lens: number; ortho?: number }
const directions = {
  exterior: [0.5, -1, 0.12],
  south: [0, -1, 0.03],
  north: [0, 1, 0.03],
  east: [1, 0, 0.03],
  west: [-1, 0, 0.03],
  axon: [0.6, -0.8, 0.85],
  top: [0, 0, 1],
} as const
const point = (p: unknown): p is Point =>
  Array.isArray(p) && p.length === 3 && p.every((x) => Number.isFinite(x) && Math.abs(x) <= 1000000)
function validateCamera(value: unknown): Camera {
  const c = value as Camera
  if (
    !c ||
    Object.keys(c).some((k) => !['eye', 'target', 'lens', 'ortho'].includes(k)) ||
    !point(c.eye) ||
    !point(c.target) ||
    !Number.isFinite(c.lens) ||
    c.lens < 12 ||
    c.lens > 150 ||
    (c.ortho !== undefined && (!Number.isFinite(c.ortho) || c.ortho <= 0 || c.ortho > 1000000)) ||
    Math.hypot(...c.eye.map((x, i) => x - c.target[i]!)) < 0.1
  )
    throw Error('Use different eye and target XYZ triples in metres and a 12–150 mm lens.')
  return c
}
function selectCamera(source: string, view: string, custom: unknown, bounds: number[]): Camera {
  if (custom !== undefined) return validateCamera(custom)
  const names = new Map<string, Camera>()
  for (const match of source.matchAll(
    /^[ \t]*\/\/[ \t]*@camera[ \t]+([A-Za-z][\w-]{0,47})[ \t]+(.+)$/gm,
  )) {
    const name = match[1]!
    if (names.has(name) || Object.hasOwn(directions, name))
      throw Error('Duplicate or reserved camera name')
    names.set(name, validateCamera(JSON.parse(match[2]!)))
  }
  if (names.has(view)) return names.get(view)!
  if (!Object.hasOwn(directions, view)) throw Error('Unknown view or named camera.')
  const [x, y, z, X, Y, Z] = bounds as [...Point, ...Point]
  const d = directions[view as keyof typeof directions],
    span = Math.hypot(X - x, Y - y, Z - z)
  const target: Point = [(x + X) / 2, (y + Y) / 2, (z + Z) / 2]
  const ortho = view === 'top' || view === 'axon'
  const distance = span * (ortho ? 2 : 1.55)
  const eye: Point = [
    target[0] + d[0] * distance,
    target[1] + d[1] * distance,
    target[2] + d[2] * distance,
  ]
  return { eye, target, lens: 44, ...(ortho ? { ortho: span * 1.52 } : {}) }
}
export function sceneJob(model: Model, source: string, args: Record<string, unknown>) {
  const {
    style = 'realistic',
    floor,
    view = 'exterior',
    camera,
    roof = true,
    trees = style === 'realistic',
    ground = style !== 'depth',
    sky = style === 'realistic',
    sunlight = style !== 'depth',
    lighting = 'afternoon',
    quality = 'draft',
  } = args
  if (
    Object.keys(args).some(
      (k) =>
        ![
          'style',
          'floor',
          'view',
          'camera',
          'roof',
          'trees',
          'ground',
          'sky',
          'sunlight',
          'lighting',
          'quality',
        ].includes(k),
    ) ||
    typeof style !== 'string' ||
    !['realistic', 'clay', 'depth'].includes(style) ||
    (style === 'depth' && (trees || ground || sky || sunlight)) ||
    typeof view !== 'string' ||
    (camera !== undefined && args.view !== undefined) ||
    typeof roof !== 'boolean' ||
    [trees, ground, sky, sunlight].some((x) => typeof x !== 'boolean') ||
    (floor !== undefined && typeof floor !== 'string') ||
    typeof lighting !== 'string' ||
    !['morning', 'afternoon', 'study'].includes(lighting) ||
    (quality !== 'draft' && quality !== 'final')
  )
    throw Error('Invalid visual options. Choose one view or camera.')
  const { triangles, f, ids } = sceneGeometry(model, floor, roof)
  const groups = new Map<
    string,
    {
      color: number
      rough: number
      metal: number
      texture: string
      vertices: Point[]
      faces: Point[]
    }
  >()
  const materials = new Map(model.materials.map((m) => [m.id, m]))
  const bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
  const hash = createHash('sha256')
  let count = 0
  function face(a: Point, b: Point, c: Point, color: number, finish?: string, id?: string) {
    if (++count > 40000) throw Error('Visual exceeds 40000 triangles')
    hash.update(JSON.stringify([a, b, c]))
    const key = JSON.stringify([color, finish, id])
    let g = groups.get(key)
    if (!g) {
      const m = materials.get(id ?? '')
      g = {
        color,
        rough: finish === 'glass' ? 0.035 : (m?.roughness ?? 0.7),
        metal: m?.metalness ?? 0,
        texture: finish ?? m?.texture ?? 'stone',
        vertices: [],
        faces: [],
      }
      groups.set(key, g)
    }
    const n = g.vertices.length
    g.vertices.push(a, b, c)
    g.faces.push([n, n + 1, n + 2])
    for (const v of [a, b, c])
      for (let i = 0; i < 3; i++) {
        bounds[i] = Math.min(bounds[i]!, v[i]!)
        bounds[i + 3] = Math.max(bounds[i + 3]!, v[i]!)
      }
  }
  triangles.forEach((t, i) => face(...t, undefined, ids[i]))
  for (const form of f.forms ?? [])
    for (const { frame, panel, fill, lintel } of hostedParts(form)) {
      if (form.role === 'roof' && !roof) continue
      for (const mesh of [...frame, panel, ...(lintel ? [lintel] : [])]) {
        const glass = mesh === panel && fill.kind === 'window'
        for (const [a, b, c] of mesh.faces)
          face(
            mesh.vertices[a]!,
            mesh.vertices[b]!,
            mesh.vertices[c]!,
            glass ? 0xe2f3ef : mesh === panel ? 0xa47648 : mesh === lintel ? 0xe1d7c4 : 0x303936,
            glass ? 'glass' : mesh === panel ? 'wood' : 'plain',
          )
      }
    }
  let sun = lighting === 'morning' ? [0.86, -0.42, 0.51] : [-0.78, -0.65, 0.67]
  if (lighting === 'study') {
    if (!/^\s*\/\/\s*@study\b/m.test(source)) throw Error('Study lighting requires @study')
    const {
      direction: [x, y, z],
    } = solarStudy(readStudy(source))
    if (y <= 0) throw Error('Choose a daylight study time')
    sun = [x, -z, y]
  }
  const pose = selectCamera(source, view, camera, bounds)
  const far =
    1 +
    Math.hypot(
      ...pose.eye.map((x, i) => Math.max(Math.abs(x - bounds[i]!), Math.abs(x - bounds[i + 3]!))),
    )
  return {
    style,
    view: camera ? 'custom' : view,
    roof,
    floor: f.name,
    trees,
    sky,
    ground,
    sunlight,
    sun,
    lighting,
    camera: pose,
    far,
    bounds,
    triangles: count,
    samples: style === 'depth' ? 2 : quality === 'final' ? 64 : 8,
    geometryHash: hash.digest('hex'),
    groups: [...groups.values()],
  }
}
export async function render(model: Model, source: string, args: Record<string, unknown>) {
  const { style = 'technical', ...legacy } = args
  if (style === 'technical') return { ...preview(model, legacy), style }
  const job = sceneJob(model, source, args)
  const dir = await mkdtemp(join(tmpdir(), 'arqon-render-'))
  try {
    const input = join(dir, 'scene.json'),
      out = join(dir, 'frame.png')
    await writeFile(input, JSON.stringify(job))
    await promisify(execFile)(
      process.env.ARQON_BLENDER || 'blender',
      [
        '--background',
        '--factory-startup',
        '--disable-autoexec',
        '--threads',
        '6',
        '--python-exit-code',
        '1',
        '--python',
        fileURLToPath(new URL('./cycles.py', import.meta.url)),
        '--',
        input,
        out,
      ],
      { cwd: dir, timeout: 240000, maxBuffer: 8388608 },
    )
    const image = await readFile(out)
    const { groups, ...metadata } = job
    return { image, ...metadata }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT')
      throw Error(
        'Install Blender 4.3 or set ARQON_BLENDER to its executable. Technical mode works without Blender.',
      )
    throw Error(
      'Blender Cycles render failed. Check Blender 4.3, memory and timeout. ' +
        String((e as { stderr?: string }).stderr ?? '').slice(-400),
    )
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
