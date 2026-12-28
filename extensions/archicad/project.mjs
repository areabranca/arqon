import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, mkdir, readFile, realpath, writeFile, copyFile, constants } from 'node:fs/promises'
import { join, resolve, extname, isAbsolute } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { createCompiler } from './runtime.js'
import { plan, check } from './wall-plan.mjs'
import { requestData } from './transport.mjs'
import { ReviewError } from './live.mjs'

const asset = (name) => new URL(name, import.meta.url)
const release = JSON.parse(await readFile(asset('config.json'))).arqonVersion
const digest = (data) => createHash('sha256').update(data).digest('hex')
const id = (x) => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/.test(x)
const label = (x) =>
  typeof x === 'string' &&
  x.length > 0 &&
  x.length <= 120 &&
  x.trim() === x &&
  !/[\x00-\x1f]/.test(x)
async function regular(file, max = 4194304) {
  const s = await lstat(file)
  check(s.isFile() && s.size > 0 && s.size <= max, 'Invalid file size or type')
}
async function json(file) {
  await regular(file)
  return JSON.parse(await readFile(file, 'utf8'))
}
async function fingerprint(file) {
  await regular(file, 1024 ** 3)
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}
async function prepare([input, project, revision, profile, seed]) {
  const data = await json(input),
    p = await json(profile)
  check(
    data.format === 'arqon.legup.v1' &&
      id(project) &&
      project === data.project &&
      id(revision) &&
      Array.isArray(data.revisions),
    'Unexpected Leg-Up project or revision',
  )
  const ids = new Set()
  for (const entry of data.revisions) {
    check(id(entry.id) && !ids.has(entry.id), 'Invalid or duplicate revision')
    ids.add(entry.id)
  }
  check(ids.has(data.latest), 'Invalid latest revision')
  const entry = data.revisions.find((x) => x.id === revision)
  check(
    typeof entry?.source === 'string' && digest(entry.source) === entry.sha256,
    'Missing revision or source digest mismatch',
  )
  check(
    p.format === 'arqon.template.v1' &&
      id(p.template) &&
      id(p.version) &&
      p.archicad === 30 &&
      label(p.floor) &&
      Number.isSafeInteger(p.floorIndex) &&
      extname(seed).toLowerCase() === '.pln',
    'Expected an Archicad 30 seed and template profile',
  )
  check((await fingerprint(seed)) === p.seedSha256, 'Unapproved template seed')
  const compile = await createCompiler(await readFile(asset('arqon.wasm')))
  const result = compile(entry.source)
  check(result.success, 'Selected source failed compilation')
  const walls = plan(result.model, entry.source, p.floor, p.mapping, true)
  const surfaces = walls.materials.map(({ id }) => p.surfaces?.[id])
  check(
    surfaces.length > 0 && surfaces.length <= 64 && surfaces.every(label),
    'Missing or invalid surface mapping',
  )
  const kinds = [...new Set(walls.deferredOpenings.map((x) => x.kind))]
  check(
    kinds.every((k) => ['door', 'window'].includes(k) && label(p.library?.[k])),
    'Missing required library UID',
  )
  const binding = {
    format: 'arqon.workspace.v1',
    release,
    project,
    revision,
    sourceSha256: entry.sha256,
    template: p.template,
    version: p.version,
    profileSha256: digest(JSON.stringify(p)),
    seedSha256: p.seedSha256,
    floor: p.floor,
    floorIndex: p.floorIndex,
  }
  const token = digest(JSON.stringify(binding))
  const file = 'Arqon-' + project + '-' + token.slice(0, 16) + '.pln'
  return {
    binding,
    token,
    file,
    source: entry.source,
    walls,
    surfaces,
    kinds,
    p,
    summary: {
      ...binding,
      latest: data.latest,
      file,
      token,
      building: walls.building,
      wallCount: walls.walls.length,
      deferred: walls.deferredOpenings.length,
      surfaces,
      kinds,
    },
  }
}
async function create(args, out, token) {
  const job = await prepare(args)
  check(job.token === token, 'Stale preview')
  await mkdir(out, { mode: 0o700 })
  const target = join(out, job.file)
  await copyFile(args[4], target, constants.COPYFILE_EXCL)
  check((await fingerprint(target)) === job.binding.seedSha256, 'Seed changed while copying')
  await writeFile(join(out, 'source.arq'), job.source, { flag: 'wx' })
  await writeFile(join(out, 'binding.json'), JSON.stringify(job.binding, null, 2), { flag: 'wx' })
  return job.summary
}
export async function inspectProject(args, query, phase) {
  const job = await prepare(args)
  const out = args[5]
  if (!query) return job.summary
  const target = join(out, job.file),
    source = join(out, 'source.arq')
  await regular(source)
  check(
    isDeepStrictEqual(await json(join(out, 'binding.json')), job.binding) &&
      digest(await readFile(source)) === job.binding.sourceSha256 &&
      (await fingerprint(target)) === job.binding.seedSha256,
    'Workspace changed. Start again with a fresh copy.',
  )
  const attributes = phase
    ? [
        ...job.walls.materials.map((x) => ({ kind: 'material', name: x.name })),
        ...job.walls.assemblies.map((x) => ({ kind: 'composite', name: x.name })),
      ]
    : undefined
  const { addOnCommandResponse: r } = await query('API.ExecuteAddOnCommand', {
    addOnCommandId: { commandNamespace: 'Arqon', commandName: 'ProjectCheck' },
    addOnCommandParameters: {
      requirements: JSON.stringify({
        surfaces: job.surfaces,
        kinds: job.kinds,
        attributes,
        reconcile: phase === 'imported',
      }),
    },
  })
  check(r?.snapshot, 'Check the saved local project, library defaults, surfaces and matching APX')
  const s = JSON.parse(r.snapshot)
  check(
    s.release === release &&
      s.archicad === 30 &&
      typeof s.path === 'string' &&
      isAbsolute(s.path) &&
      resolve(await realpath(s.path)) === resolve(await realpath(target)),
    'Wrong project or add-on',
  )
  check(
    s.floorIndex === job.p.floorIndex &&
      s.elevation === job.walls.elevation &&
      s.height === job.walls.height &&
      s.wallCount === (phase === 'imported' ? job.walls.walls.length : 0),
    'Wrong active storey or walls already present',
  )
  check(
    isDeepStrictEqual(s.surfaces, job.surfaces) &&
      job.kinds.every((k) => s.library?.[k]?.uid === job.p.library[k]),
    'Surface or library mismatch',
  )
  if (phase) return { job, attributes, evidence: s.evidence }
  return { summary: { ...job.summary, readyForWallReview: true }, walls: job.walls }
}
export const projectTools = [
  [
    'archicad_project_preview',
    'Inspect the explicitly pinned local Leg-Up revision and seed without changing files.',
  ],
  [
    'archicad_project_check',
    'Check the open disposable copy, active storey, defaults and required surfaces before wall review.',
  ],
]
export async function projectTool(args, name, query) {
  try {
    if (name === 'archicad_project_preview') return await inspectProject(args)
    return (await inspectProject(args, query)).summary
  } catch {
    throw new ReviewError('Project check blocked. Run project.mjs locally for diagnostics.')
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const [action, ...args] = process.argv.slice(2)
    let result
    if (action === 'preview' && args.length === 5)
      result = await prepare(args).then((j) => j.summary)
    else if (action === 'create' && args.length === 7) result = await create(args, args[5], args[6])
    else if (['check', 'walls'].includes(action) && args.length === 7) {
      const port = Number(args[6])
      check(Number.isInteger(port) && port >= 19723 && port <= 19743, 'Invalid port')
      const job = await inspectProject(
        args,
        requestData.bind(null, port, AbortSignal.timeout(10000)),
      )
      if (action === 'walls')
        await writeFile(join(args[5], 'walls.json'), JSON.stringify(job.walls, null, 2), {
          flag: 'wx',
        })
      result = job.summary
    } else
      throw Error(
        'Use preview EXPORT PROJECT REV PROFILE SEED or create ... DIR TOKEN or check|walls ... DIR PORT',
      )
    console.log(JSON.stringify(result, null, 2))
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
