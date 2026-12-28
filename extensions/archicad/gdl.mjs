import { readFileSync, writeFileSync } from 'node:fs'
import { createCompiler } from './runtime.js'
import { check, read, mm } from './wall-plan.mjs'
import { readMapping } from './bridge.js'

try {
  const [file, out, floor, map, ...extra] = process.argv.slice(2)
  check(map && !extra.length, 'Use node gdl.mjs INPUT.arq OUTPUT.json FLOOR slats-map.json')
  const source = read(file)
  const compile = await createCompiler(readFileSync(new URL('./arqon.wasm', import.meta.url)))
  const r = compile(source)
  check(r.success, JSON.stringify(r.diagnostics))
  const f = r.model.floors.find((x) => x.name === floor)
  check(f?.slats?.length && f.slats.length <= 1024, 'Choose a storey with 1–1024 slatted screens')
  const refs = readMapping(source),
    ids = new Set(),
    mapping = JSON.parse(read(map))
  const objects = f.slats.map((s) => {
    const key = floor + '.' + s.id,
      externalId = refs.get(key)?.externalId ?? key
    check(
      !ids.has(externalId) && /^[A-Za-z0-9_{}:.+-]{1,180}$/.test(externalId),
      'Invalid or duplicate external ID ' + externalId,
    )
    ids.add(externalId)
    const material = s.materialId ?? null
    const surface = material === null ? mapping.defaultSurface : mapping.surfaces?.[material]
    check(
      typeof surface === 'string' &&
        surface.length > 0 &&
        surface.length <= 120 &&
        surface.trim() === surface &&
        !/[\x00-\x1f]/.test(surface),
      'Provide an exact native surface name for ' +
        (material ?? 'defaultSurface') +
        ' (' +
        key +
        ')',
    )
    const [x, y, base, run, across, slat, gap, height] = [
      s.x,
      s.y,
      s.base,
      s.run,
      s.across,
      s.slat,
      s.gap,
      s.height,
    ].map(mm)
    check(
      run === s.count * slat + (s.count - 1) * gap &&
        run === mm(s.alongX ? s.width : s.depth) &&
        across === mm(s.alongX ? s.depth : s.width),
      'Inconsistent slat extent ' + key,
    )
    return {
      id: s.id,
      externalId,
      material,
      surface,
      axis: s.alongX ? 'x' : 'y',
      origin: [x, y],
      base,
      run,
      across,
      slat,
      gap,
      height,
      count: s.count,
    }
  })
  const data = {
    format: 'arqon.archicad.slats.v1',
    building: r.model.building,
    floor,
    elevation: mm(f.elevation),
    height: mm(f.height),
    objects,
  }
  const bytes = JSON.stringify(data, null, 2) + '\n'
  check(Buffer.byteLength(bytes) <= 4194304, 'Plan exceeds 4 MiB')
  writeFileSync(out, bytes, { flag: 'wx' })
  console.error(
    objects.length +
      ' editable screens, ' +
      objects.reduce((a, s) => a + s.count, 0) +
      ' slats. Only slats on ' +
      floor +
      ' included. Verify surface names in the active template.',
  )
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
