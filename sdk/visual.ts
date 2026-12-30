import { footings } from './supports.js'
import { physical } from './physical.js'
import { renderFrame } from './junctions.js'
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
function selectCamera(
  source: string,
  view: string,
  custom: unknown,
  bounds: number[],
  wide: boolean,
): Camera {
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
  const distance = span * (ortho ? 2 : wide ? 2.2 : 1.55)
  const eye: Point = [
    target[0] + d[0] * distance,
    target[1] + d[1] * distance,
    target[2] + d[2] * distance,
  ]
  return { eye, target, lens: 44, ...(ortho ? { ortho: span * (wide ? 1.95 : 1.52) } : {}) }
}
const textures = ['plain', 'plaster', 'concrete', 'metal', 'wood', 'stone', 'tile']
type Finish = {
  texture?: string
  color?: string
  roughness?: number
  metalness?: number
  scale?: number
}
const range = (n: unknown, max: number, min = 0) => typeof n === 'number' && n >= min && n <= max
const hex = (s: unknown) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s)
function finishes(input: unknown, model: Model) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Use material IDs')
  const result = new Map<string, Finish>()
  for (const [id, m] of Object.entries(input)) {
    if (
      !model.materials.some((v) => v.id === id) ||
      !m ||
      typeof m !== 'object' ||
      Array.isArray(m) ||
      Object.entries(m).some(([k, v]) =>
        k === 'texture'
          ? !textures.includes(v as string)
          : k === 'color'
            ? !hex(v)
            : k === 'scale'
              ? !range(v, 20, 0.05)
              : !['roughness', 'metalness'].includes(k) || !range(v, 1),
      )
    )
      throw Error('Invalid visual material ' + id)
    result.set(id, m)
  }
  return result
}
function infer(id: string) {
  return /oak|wood|timber|madeira|carvalho|walnut/i.test(id)
    ? 'wood'
    : /concrete|betao|betão/i.test(id)
      ? 'concrete'
      : /steel|metal|alumin/i.test(id)
        ? 'metal'
        : /tile|azulejo/i.test(id)
          ? 'tile'
          : /lime|plaster|rendercoat|reboco/i.test(id)
            ? 'plaster'
            : 'plain'
}
import { ids as assetIds, calibrate, readCatalogue, schedule } from './catalogue.js'
export { assetIds }
export type Library = {
  models: string[]
  maps: Record<string, Record<string, string>>
  environment?: string
}
function placements(input: unknown, library?: Library) {
  if (!Array.isArray(input) || input.length > 48) throw Error('Use up to 48 asset placements')
  return input.map((a) => {
    const custom = library?.models.includes(a?.id)
    if (
      !a ||
      !point(a.at) ||
      (!custom && !assetIds.includes(a.id)) ||
      (a.rotation !== undefined && !range(a.rotation, 360, -360)) ||
      (a.size !== undefined &&
        (!point(a.size) || !a.size.every((x: number) => range(x, 30, 0.005)))) ||
      (a.color !== undefined && (custom || !hex(a.color))) ||
      Object.keys(a).some((k) => !['id', 'at', 'rotation', 'size', 'color', 'sku'].includes(k))
    )
      throw Error('Invalid asset placement')
    return {
      id: a.id,
      sku: a.sku,
      at: a.at,
      rotation: a.rotation ?? 0,
      size: a.size,
      color: a.color,
    }
  })
}
export function sceneJob(
  model: Model,
  source: string,
  args: Record<string, unknown>,
  library?: Library,
) {
  const {
    style = 'realistic',
    floor,
    view = 'exterior',
    camera,
    roof = true,
    profile = 'standard',
    constructionPhase,
    assets: input = [],
    temperature = 6500,
    trees = style === 'realistic' && profile !== 'interior',
    ground = style !== 'depth' && profile !== 'interior',
    sky = style === 'realistic',
    sunlight = style !== 'depth',
    lighting = 'afternoon',
    quality = 'draft',
    scope = 'floor',
    resolution = 'preview',
    enhance = false,
    calibration = {},
    catalogue,
    materials: overrides = {},
    lights = [],
    treePositions,
    groundLevel,
    exposure,
  } = args
  if (
    Object.keys(args).some(
      (k) =>
        ![
          'enhance',
          'calibration',
          'catalogue',
          'style',
          'assets',
          'temperature',
          'profile',
          'constructionPhase',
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
          'scope',
          'resolution',
          'materials',
          'lights',
          'treePositions',
          'groundLevel',
          'exposure',
        ].includes(k),
    ) ||
    (profile !== 'exterior' &&
      profile !== 'standard' &&
      profile !== 'interior' &&
      profile !== 'presentation') ||
    !range(temperature, 10000, 2000) ||
    typeof enhance !== 'boolean' ||
    (enhance && style !== 'realistic') ||
    (scope !== 'building' && scope !== 'floor') ||
    (scope === 'building' && floor !== undefined) ||
    (resolution !== 'preview' && resolution !== '1080p' && resolution !== '4k') ||
    (groundLevel !== undefined && (!ground || !range(groundLevel, 1000000, -1000000))) ||
    (exposure !== undefined && !range(exposure, 6, -6)) ||
    (treePositions !== undefined &&
      (!trees ||
        !Array.isArray(treePositions) ||
        treePositions.length > 12 ||
        !treePositions.every((p) => point(p) && range(p[2], 20, 1)))) ||
    !Array.isArray(lights) ||
    lights.length > 32 ||
    (lights.length && style !== 'realistic') ||
    lights.some(
      (l) =>
        !l ||
        !point(l.at) ||
        !range(l.watts, 5000, 1) ||
        !hex(l.color) ||
        (l.size !== undefined && !range(l.size, 10, 0.05)) ||
        (l.target !== undefined &&
          (!point(l.target) || JSON.stringify(l.target) === JSON.stringify(l.at))) ||
        Object.keys(l).some((k) => !['at', 'watts', 'color', 'target', 'size'].includes(k)),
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
  const assets = placements(input, library)
  const snapshot = catalogue === undefined ? undefined : readCatalogue(catalogue)
  if (!snapshot && assets.some((a) => a.sku !== undefined))
    throw Error('Product requires catalogue')
  const proposal = snapshot ? schedule(snapshot, assets) : undefined
  for (const a of assets)
    if (a.sku !== undefined) a.color = snapshot!.products.find((p) => p.sku === a.sku)!.color
  const levels =
    scope === 'building'
      ? model.floors
      : model.floors.filter((f, i) => (floor === undefined ? i === 0 : f.name === floor))
  if (!levels.length) throw Error('Unknown floor')
  const custom = finishes(overrides, model)
  if (!calibration || typeof calibration !== 'object' || Array.isArray(calibration))
    throw Error('Use material calibration by ID')
  const calibrated = Object.entries(calibration).map(([id, pair]) => {
    const m = model.materials.find((m) => m.id === id)
    if (
      !m ||
      !pair ||
      Object.keys(pair).some((k) => !['observed', 'target'].includes(k)) ||
      library?.maps[id]?.color
    )
      throw Error('Unknown material or conflicting colour map')
    const finish = custom.get(id)
    const result = calibrate(finish?.color ?? m.color, pair.observed, pair.target)
    custom.set(id, { ...finish, color: result.color })
    return { id, ...result }
  })
  const [width, height] =
    resolution === 'preview' ? [1024, 768] : resolution === '1080p' ? [1920, 1080] : [3840, 2160]
  let dz = 0
  const storeys = []
  const groups = new Map<
    string,
    {
      id: string | undefined
      scale: number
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
    if (dz) {
      const move = ([x, y, z]: Point): Point => [x, y, z + dz]
      a = move(a)
      b = move(b)
      c = move(c)
    }
    hash.update(JSON.stringify([a, b, c]))
    const key = JSON.stringify([color, finish, id])
    let g = groups.get(key)
    if (!g) {
      const m = materials.get(id ?? '')
      const o = custom.get(id ?? '')
      const texture =
        o?.texture ??
        finish ??
        (m?.texture === 'plain' ? infer(id ?? '') : (m?.texture ?? 'concrete'))
      g = {
        id,
        scale: o?.scale ?? 1,
        color: o?.color ? parseInt(o.color.slice(1), 16) : color,
        rough:
          o?.roughness ??
          (finish === 'glass' ? 0.025 : finish === 'metal' ? 0.32 : (m?.roughness ?? 0.65)),
        metal: o?.metalness ?? (texture === 'metal' ? 0.85 : (m?.metalness ?? 0)),
        texture,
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
  const stage = ['structure', 'closure', 'insulation', 'finish'].indexOf(String(constructionPhase))
  if (constructionPhase !== undefined && (typeof constructionPhase !== 'string' || stage < 0))
    throw Error('Unknown construction phase')
  const assembly =
    stage >= 0 && stage < 3
      ? { ...physical(model), pads: footings(source), phase: stage }
      : undefined
  if (assembly && !assembly.walls.some((w) => levels.some((f) => f.name === w.floor)))
    throw Error('Generate a facade variant before requesting structure')
  for (const level of levels) {
    const { triangles, f, ids } = sceneGeometry(model, level.name, roof, true, assembly)
    dz = scope === 'building' ? f.elevation : 0
    const before = count
    for (const w of f.walls) {
      if (assembly?.walls.some((item) => item.floor === f.name && item.wall === w.id)) continue
      const angle = Math.atan2(w.to[1] - w.from[1], w.to[0] - w.from[0]),
        cos = Math.cos(angle),
        sin = Math.sin(angle)
      for (const o of w.openings) {
        const glass = o.kind === 'window',
          W = o.width,
          H = o.height,
          { depth: D, width: r } = renderFrame(w, o),
          b = glass ? r : 0
        function block(x: number, y: number, u: number, v: number, depth: number, panel = false) {
          if (u <= x || v <= y) return
          const a: Point[] = []
          for (const h of [y, v])
            for (const [t, d] of [
              [x, -1],
              [u, -1],
              [u, 1],
              [x, 1],
            ] as const) {
              const along = t + o.offset,
                side = (d * depth) / 2
              a.push([
                w.from[0] + cos * along - sin * side,
                w.from[1] + sin * along + cos * side,
                (w.baseOffset ?? 0) + o.sill + h,
              ])
            }
          function quad(i: number, j: number, k: number, l: number) {
            for (const z of [
              [i, j, k],
              [i, k, l],
            ] as const)
              face(
                a[z[0]]!,
                a[z[1]]!,
                a[z[2]]!,
                panel ? (glass ? 0xe2f3ef : 0xa47648) : 0x303936,
                panel ? (glass ? 'glass' : 'wood') : 'metal',
              )
          }
          quad(3, 2, 1, 0)
          quad(4, 5, 6, 7)
          for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4
            quad(i, j, j + 4, i + 4)
          }
        }
        block(0, 0, r, H, D)
        block(W - r, 0, W, H, D)
        block(r, H - r, W - r, H, D)
        block(r, 0, W - r, b, D)
        const panel = (a: number, c: number) =>
          block(a, b, c, H - r, Math.min(D, glass ? 0.016 : 0.04), true)
        if (o.family === 'double') {
          block(W / 2 - r / 2, b, W / 2 + r / 2, H - r, D)
          panel(r, W / 2 - r / 2)
          panel(W / 2 + r / 2, W - r)
        } else panel(r, W - r)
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
              glass ? 'glass' : mesh === panel ? 'wood' : mesh === lintel ? 'concrete' : 'metal',
            )
        }
      }
    storeys.push({ name: f.name, elevation: f.elevation, offset: dz, triangles: count - before })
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
  const pose = selectCamera(source, view, camera, bounds, resolution !== 'preview')
  const far =
    1 +
    Math.hypot(
      ...pose.eye.map((x, i) => Math.max(Math.abs(x - bounds[i]!), Math.abs(x - bounds[i + 3]!))),
    )
  return {
    style,
    ...(stage >= 0
      ? {
          constructionPhase,
          footingCount: assembly?.pads.length ?? 0,
          unmodelledWalls: assembly?.skipped ?? [],
        }
      : {}),
    view: camera ? 'custom' : view,
    roof,
    scope,
    enhance,
    proposal,
    calibrated,
    storeys,
    profile,
    temperature,
    assets,
    assetHash: createHash('sha256').update(JSON.stringify(assets)).digest('hex'),
    width,
    height,
    resolution,
    lights,
    treePositions,
    groundLevel,
    exposure,
    finishes: [...groups.values()].map(({ vertices, faces, ...m }) => m),
    ...(scope === 'floor' ? { floor: levels[0]!.name } : {}),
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
    samples:
      style === 'depth' ? 2 : quality === 'final' ? (profile === 'presentation' ? 128 : 64) : 8,
    geometryHash: hash.digest('hex'),
    groups: [...groups.values()],
  }
}
export async function render(
  model: Model,
  source: string,
  args: Record<string, unknown>,
  library?: Library,
) {
  const { style = 'technical', ...legacy } = args
  if (style === 'technical') return { ...preview(model, legacy), style, passes: [] as Buffer[] }
  const job = sceneJob(model, source, args, library)
  const dir = await mkdtemp(join(tmpdir(), 'arqon-render-'))
  try {
    const input = join(dir, 'scene.json'),
      out = join(dir, 'frame.png')
    await writeFile(input, JSON.stringify({ ...job, library }))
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
      { cwd: dir, timeout: job.resolution === 'preview' ? 240000 : 1200000, maxBuffer: 8388608 },
    )
    const image = await readFile(out)
    const { groups, ...metadata } = job
    const passes: Buffer[] = []
    const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
    const referenceHash = sha(image)
    let enhancement
    if (job.enhance) {
      try {
        const names = ['depth', 'mask', 'editable', 'enhanced']
        const stats = JSON.parse(await readFile(join(dir, 'enhancement.json'), 'utf8'))
        const files = await Promise.all(names.map((n) => readFile(join(dir, n + '.png'))))
        passes.push(...files)
        enhancement = {
          ...stats,
          referenceHash,
          passes: names.map((name, i) => ({ name, sha256: sha(files[i]!) })),
        }
      } catch {
        enhancement = { error: 'Enhancement failed. Original Cycles frame retained.' }
      }
    }
    return { image, passes, referenceHash, enhancement, ...metadata }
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
