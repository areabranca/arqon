import { readFileSync, writeFileSync, statSync } from 'node:fs'
import { createCompiler } from './runtime.js'
import { readMapping } from './bridge.js'

function check(test, message) {
  if (!test) throw Error(message)
}
function read(path) {
  check(statSync(path).size <= 4194304, 'File exceeds 4 MiB')
  return readFileSync(path, 'utf8').replace(/^\uFEFF/, '')
}
function mm(m) {
  const n = Math.round(m * 1000)
  check(Math.abs(n) <= 1e9 && Math.abs(m * 1000 - n) < 1e-6, 'Expected whole millimetres')
  return n
}
function attribute(name) {
  return (
    typeof name === 'string' &&
    name.trim() === name &&
    name.length > 0 &&
    name.length <= 120 &&
    !/[\x00-\x1f]/.test(name)
  )
}
function plan(model, source, floor, mapping, defer) {
  const f = model.floors.find((x) => x.name === floor)
  check(
    f?.walls.length && f.walls.length <= 4096 && !f.forms?.some((x) => x.role === 'wall'),
    'Choose a storey with 1–4096 straight walls and no wall forms',
  )
  const refs = readMapping(source),
    ids = new Set(),
    deferredOpenings = []
  const walls = f.walls.map((w) => {
    check(w.assembly && !w.mitre, 'Expected a wall with an assembly and no mitre: ' + w.id)
    const key = floor + '.' + w.id,
      externalId = refs.get(key)?.externalId ?? key
    check(
      !ids.has(externalId) && /^[A-Za-z0-9_{}:.+-]{1,128}$/.test(externalId),
      'Invalid or duplicate external ID ' + externalId,
    )
    ids.add(externalId)
    for (const o of w.openings) deferredOpenings.push({ host: w.id, id: o.id, kind: o.kind })
    const base = mm(w.baseOffset ?? 0),
      height = mm(w.height)
    check(base >= 0 && height > 0 && base + height <= mm(f.height), 'Wall outside storey ' + key)
    return {
      id: w.id,
      externalId,
      assembly: w.assembly,
      from: w.from.map(mm),
      to: w.to.map(mm),
      base,
      height,
      thickness: mm(w.thickness),
    }
  })
  check(
    defer || !deferredOpenings.length,
    deferredOpenings.length + ' openings require --defer-openings to import solid hosts only',
  )
  const problems = []
  function entries(group, keys, callback) {
    const seen = new Set()
    return Array.from(new Set(keys), (id) => {
      const x = mapping[group]?.[id],
        name = x?.name
      if (!attribute(name) || seen.has(name.toUpperCase()))
        problems.push(group + '.' + id + ' needs a unique native name')
      else seen.add(name.toUpperCase())
      return { id, name, ...callback(id, x) }
    })
  }
  const assemblies = entries(
    'assemblies',
    walls.map((w) => w.assembly),
    (id, x) => {
      const layers = model.assemblies
        .find((a) => a.id === id)
        .layers.map((l) => ({ material: l.material, mm: mm(l.thickness) }))
      if (
        !Number.isInteger(x?.core) ||
        x.core < 1 ||
        x.core > layers.length ||
        layers.length > 48 ||
        layers.some((l) => l.mm <= 0)
      )
        problems.push(id + ' requires 1–48 layers and a one-based core layer')
      return { core: x?.core, layers }
    },
  )
  const materials = entries(
    'materials',
    assemblies.flatMap((a) => a.layers.map((l) => l.material)),
    (id, x) => {
      if (x?.copyFrom !== undefined && !attribute(x.copyFrom))
        problems.push(id + ' needs a valid template name')
      return { copyFrom: x?.copyFrom ?? '' }
    },
  )
  check(!problems.length, problems.join('\n'))
  return {
    format: 'arqon.archicad.assemblies.v1',
    building: model.building,
    floor,
    elevation: mm(f.elevation),
    height: mm(f.height),
    materials,
    assemblies,
    walls,
    deferredOpenings,
  }
}
try {
  const [file, out, floor, map, flag, ...extra] = process.argv.slice(2)
  check(
    map && !extra.length && (!flag || flag === '--defer-openings'),
    'Use node assemblies.mjs INPUT.arq OUTPUT.json FLOOR mapping.json [--defer-openings]',
  )
  const source = read(file)
  const compile = await createCompiler(readFileSync(new URL('./arqon.wasm', import.meta.url)))
  const r = compile(source)
  check(r.success, JSON.stringify(r.diagnostics))
  const data = plan(r.model, source, floor, JSON.parse(read(map)), !!flag)
  const output = JSON.stringify(data, null, 2) + '\n'
  check(Buffer.byteLength(output) <= 4194304, 'Plan exceeds 4 MiB')
  writeFileSync(out, output, { flag: 'wx' })
  console.error(
    data.walls.length +
      ' solid walls on ' +
      floor +
      ' only. Deferred openings: ' +
      data.deferredOpenings.length +
      '. Other elements excluded.',
  )
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
