import { writeFileSync, copyFileSync, readFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import Ajv from 'ajv'
import {
  normalize,
  wallProfile,
  wallSnapshot,
  toArq,
  readMapping,
  capabilities,
} from '../packages/bridge/dist/index.js'
import { compile } from '../dist/sdk/index.js'
import { slatPieces } from '../dist/sdk/slats.js'
const read = (p) => readFileSync(p, 'utf8'),
  json = (p) => JSON.parse(read(p))
const root = 'packages/bridge/',
  ac = 'extensions/archicad/',
  kit = 'dist/archicad/'
mkdirSync(kit, { recursive: true })
for (const [file, target] of [
  [ac + 'config.json'],
  ['tools/check-archicad-project.mjs', 'simulate-project.mjs'],
  [ac + 'pilot.mjs'],
  [ac + 'assemblies.mjs'],
  [ac + 'wall-plan.mjs'],
  [ac + 'openings.mjs'],
  [ac + 'surfaces.mjs'],
  [ac + 'gdl.mjs'],
  [ac + 'slats.arq'],
  [ac + 'slats-map.json'],
  [ac + 'surfaces.arq'],
  [ac + 'openings.arq'],
  [ac + 'assemblies.arq'],
  [ac + 'mapping.json'],
  [ac + 'exchange.mjs'],
  [ac + 'mcp.mjs'],
  ...[
    'project.mjs',
    'desktop.mjs',
    'legup.mjs',
    'legup-map.json',
    'legup-export.example.json',
    'legup-demo.json',
    'areabranca.example.json',
    'sync.mjs',
    'roundtrip.mjs',
    'opening-sync.mjs',
    'transport.mjs',
  ].map((p) => [ac + p]),
  ...['review', 'contracts', 'coordination', 'services', 'room-edit', 'source'].map((p) => [
    'dist/sdk/' + p + '.js',
  ]),
  [ac + 'live.mjs'],
  [ac + 'demo.arq'],
  [ac + 'README.md'],
  ['LICENSE'],
  ['dist/sdk/runtime.js'],
  ['arqon.wasm'],
  [root + 'dist/index.js', 'bridge.js'],
  [root + 'walls.json'],
  [root + 'snapshot.schema.json'],
])
  copyFileSync(file, kit + (target ?? file.split('/').pop()))
assert.equal(json(ac + 'config.json').arqonVersion, json('package.json').version)
const schema = json(root + 'snapshot.schema.json')
const valid = new Ajv().compile(schema)
const sample = json(root + 'walls.json'),
  full = json(root + 'demo.json')
assert.deepEqual(schema.properties.elements.items.properties.kind.enum, capabilities)
assert.ok(valid(full) && valid(sample))
assert.throws(() => wallProfile(full))
assert.equal(valid({ ...sample, version: 2 }), false)
for (const element of [
  { ...full.elements.find((e) => e.kind === 'door'), host: undefined },
  { ...sample.elements[0], host: 'Other' },
])
  assert.equal(valid({ ...sample, elements: [element] }), false)
for (const [application, unit, k] of [
  ['Archicad', 'm', 1000],
  ['Revit', 'ft', 304.8],
  ['Blender', 'm', 1000],
  ['SketchUp', 'in', 25.4],
]) {
  const s = structuredClone(sample)
  s.application = application
  s.unit = unit
  for (const e of s.elements) {
    for (const key of ['min', 'max']) e[key] = e[key].map((x) => x / k)
    e.elevation /= k
    e.floorHeight /= k
  }
  assert.ok(valid(s))
  assert.deepEqual(normalize(s), { ...sample, application })
  const source = toArq(s).source
  assert.deepEqual(wallSnapshot(compile(source).model, 'Ground', source), sample)
}
const m = compile(read(ac + 'demo.arq')).model
for (const changes of [
  { openings: [{}] },
  { assembly: 'Brick' },
  { from: [1, 1] },
  { height: 10 },
  { thickness: 0.101 },
]) {
  const n = structuredClone(m)
  Object.assign(n.floors[0].walls[0], changes)
  assert.throws(() => wallSnapshot(n, 'Ground'))
}
const dir = mkdtempSync(join(tmpdir(), 'archicad-'))
try {
  const run = (...args) =>
    execFileSync(process.execPath, [resolve(kit + 'exchange.mjs'), ...args], {
      cwd: dir,
      stdio: 'pipe',
    })
  run('walls', resolve(kit + 'demo.arq'), 'input.json', 'Ground')
  assert.deepEqual(json(join(dir, 'input.json')), sample)
  run('source', 'input.json', 'demo.arq')
  const source = read(join(dir, 'demo.arq'))
  assert.equal(readMapping(source).size, 2)
  assert.equal(compile(source).model.floors[0].walls.length, 2)
  assert.throws(() => run('source', 'input.json', 'demo.arq'))
  assert.throws(() => run('walls', resolve(kit + 'demo.arq'), 'bad.json', 'WrongFloor'))
} finally {
  rmSync(dir, { recursive: true, force: true })
}
console.log('Bridge schema, units, four adapter fixtures, wall projection and offline CLI passed')
const work = mkdtempSync(join(tmpdir(), 'assemblies-'))
try {
  const convert = (src, out, map = kit + 'mapping.json', ...flags) =>
    execFileSync(
      process.execPath,
      [kit + 'assemblies.mjs', src, join(work, out), 'Ground', map, ...flags],
      { stdio: 'pipe' },
    )
  convert(kit + 'assemblies.arq', 'demo.json')
  const demo = json(join(work, 'demo.json'))
  assert.equal(demo.building, 'GardenOffice')
  assert.deepEqual(demo.walls[2].from, [8000, 5000])
  assert.deepEqual(
    demo.assemblies[0].layers.map((l) => l.mm),
    [20, 60, 150, 20],
  )
  assert.throws(() => convert(kit + 'assemblies.arq', 'demo.json'), /EEXIST/)
  const mapping = json(kit + 'mapping.json')
  const invalid = join(work, 'invalid.json')
  mapping.materials.Block.name = mapping.materials.Cork.name
  delete mapping.materials.Finish
  mapping.assemblies.Envelope.core = 0
  writeFileSync(invalid, JSON.stringify(mapping))
  assert.throws(
    () => convert(kit + 'assemblies.arq', 'bad.json', invalid),
    /Envelope.*\n.*Block.*\n.*Finish/,
  )
  const prefix = read(kit + 'assemblies.arq').split('    slab')[0]
  const rows = Array.from(
    { length: 35 },
    (_, i) => 'wall W' + i + ' { from (0 m,' + i + ' m) to (8 m,' + i + ' m) assembly Envelope }',
  )
  const openings = Array.from(
    { length: 26 },
    (_, i) =>
      (i < 16 ? 'window' : 'door') +
      ' O' +
      i +
      ' { host W' +
      i +
      ' offset 1 m width 1 m ' +
      (i < 16 ? 'height 1.5 m sill 800 mm' : 'height 2.2 m swing left') +
      ' }',
  )
  const stress = join(work, 'synthetic.arq')
  writeFileSync(
    stress,
    prefix +
      '    slab 200 mm boundary [(-1 m,-1 m),(9 m,-1 m),(9 m,35 m),(-1 m,35 m)]\n' +
      [...rows, ...openings].join('\n') +
      '\n}\n}\n',
  )
  execFileSync(process.execPath, ['dist/sdk/language-cli.js', stress], { stdio: 'pipe' })
  assert.throws(() => convert(stress, 'stress.json'), /26 openings require/)
  convert(stress, 'stress.json', kit + 'mapping.json', '--defer-openings')
  const result = json(join(work, 'stress.json'))
  assert.equal(result.walls.length, 35)
  assert.equal(result.deferredOpenings.length, 26)
  assert.equal(result.deferredOpenings.filter((o) => o.kind === 'window').length, 16)
  assert.equal(result.assemblies.length, 1)
  // Synthetic GUIDs and defaults are only used by portable tests.
  const defaults = {
    format: 'arqon.archicad.defaults.v1',
    project: 'Synthetic',
    door: { uid: 'demo-door', name: 'Single door', reflected: false },
    window: { uid: 'demo-window', name: 'Single window', reflected: false },
  }
  const library = join(work, 'defaults.json'),
    receipt = join(work, 'receipt.json')
  writeFileSync(library, JSON.stringify(defaults))
  function mockReceipt(data) {
    const value = structuredClone(data)
    value.format = 'arqon.archicad.receipt.v1'
    value.walls.forEach(
      (w, i) => (w.guid = '11111111-2222-3333-4444-' + String(i + 1).padStart(12, '0')),
    )
    return value
  }
  function prepare(src, value) {
    writeFileSync(receipt, JSON.stringify(value))
    const out = join(work, 'prepared.json')
    rmSync(out, { force: true })
    execFileSync(
      process.execPath,
      [kit + 'openings.mjs', src, receipt, kit + 'mapping.json', library, out],
      { stdio: 'pipe' },
    )
    return json(out)
  }
  const sampleReceipt = mockReceipt(result)
  const prepared = prepare(stress, sampleReceipt)
  assert.equal(prepared.openings.length, 26)
  assert.equal(prepared.openings.filter((o) => o.kind === 'door').length, 10)
  assert.equal(prepared.openings[0].sill, 800)
  assert.equal(prepared.openings.at(-1).swing, 'left')
  if (process.env.ARQON_OPENING_TEST)
    writeFileSync(process.env.ARQON_OPENING_TEST, JSON.stringify(prepared), { flag: 'wx' })
  sampleReceipt.walls[0].to[0]++
  assert.throws(() => prepare(stress, sampleReceipt), /Stale wall receipt/)
  sampleReceipt.walls[0].guid = sampleReceipt.walls[1].guid
  assert.throws(() => prepare(stress, sampleReceipt), /repeated host GUID/)
  convert(kit + 'openings.arq', 'hosts.json', kit + 'mapping.json', '--defer-openings')
  const demoPlan = prepare(kit + 'openings.arq', mockReceipt(json(join(work, 'hosts.json'))))
  assert.equal(demoPlan.openings.length, 4)
  assert.equal(demoPlan.openings.find((o) => o.host === 'North').width, 2000)
  console.log(
    'Hosted opening conversion, reversed host, stale receipt and duplicate GUID checks passed',
  )
  console.log(
    'Native assembly mapping, direction and synthetic 35-wall / 26-opening preflight passed',
  )
} finally {
  rmSync(work, { force: true, recursive: true })
}
const surfacesDir = mkdtempSync(join(tmpdir(), 'surfaces-'))
try {
  function surfaces(src, floor = 'Ground') {
    const output = join(surfacesDir, 'plan.json')
    rmSync(output, { force: true })
    execFileSync(process.execPath, [kit + 'surfaces.mjs', src, output, floor], { stdio: 'pipe' })
    return json(output).elements
  }
  const example = surfaces(kit + 'surfaces.arq')
  assert.equal(example[0].rings.length, 2)
  assert.equal(example[0].area2, 88e6)
  assert.equal(
    example.filter((e) => e.kind === 'zone').reduce((a, r) => a + r.area2, 0),
    42e6,
  )
  assert.deepEqual(
    example.filter((e) => e.kind === 'roof').map((e) => e.rise),
    [2000, -2000, -2000, 2000],
  )
  const pitches = surfaces('examples/roofs.arq', 'Gallery')
  assert.equal(pitches.filter((e) => e.kind === 'slab').length, 2)
  for (const name of ['Gallery.Pavilion', 'Gallery.GalleryRoof']) {
    const planes = pitches.filter((e) => e.externalId === name)
    assert.equal(planes.length, name.endsWith('Pavilion') ? 4 : 8)
    assert.equal(
      planes.reduce((s, p) => s + p.area2, 0),
      96e6,
    )
  }
  assert.deepEqual(
    surfaces('examples/connections.arq')
      .filter((e) => e.kind === 'roof')
      .map((e) => [e.rise, e.depth]),
    [
      [1760, 200],
      [-1760, 200],
    ],
  )
  assert.equal(
    surfaces('examples/components.arq').filter((e) => e.kind === 'roof' && e.rise === 0).length,
    2,
  )
  assert.throws(
    () => surfaces('examples/parametric.arq'),
    /Unsupported cut, shift or roof drainage/,
  )
  assert.throws(() => surfaces(kit + 'surfaces.arq', 'Unknown'), /Unknown storey/)
  const model = join(surfacesDir, 'synthetic.arq')
  const rooms = Array.from(
    { length: 15 },
    (_, i) => 'room R' + i + ' { at (' + i * 3 + ' m,0 m) size (3 m,6 m) }',
  )
  const roofs = Array.from(
    { length: 3 },
    (_, i) =>
      'form Cover' +
      i +
      ' { roof hip at (' +
      i * 15 +
      ' m,0 m) size (15 m,6 m) eaves 3 m rise 2 m depth 200 mm }',
  )
  writeFileSync(
    model,
    [
      '// @arqon 1',
      'building Sample { floor Ground { height 3 m construction explicit',
      'slab 200 mm boundary [(0 m,0 m),(45 m,0 m),(45 m,6 m),(0 m,6 m)]',
      ...rooms,
      ...roofs,
      '} }',
    ].join('\n'),
  )
  execFileSync(process.execPath, ['dist/sdk/language-cli.js', model], { stdio: 'pipe' })
  const synthetic = surfaces(model)
  assert.equal(synthetic.filter((e) => e.kind === 'zone').length, 15)
  assert.equal(synthetic.filter((e) => e.kind === 'roof').length, 12)
  for (const kind of ['slab', 'roof', 'zone'])
    assert.equal(
      synthetic.filter((e) => e.kind === kind).reduce((a, r) => a + r.area2, 0),
      540e6,
    )
  console.log(
    'Native slab holes, projected roof areas, gables, profiles and synthetic 15-room / 3-roof checks passed',
  )
} finally {
  rmSync(surfacesDir, { force: true, recursive: true })
}
const gdlWork = mkdtempSync(join(tmpdir(), 'slat-case-'))
try {
  const scripts = read(ac + 'Src/SlatScripts.hpp')
  for (const section of ['Parameters', 'Plan', 'Model']) {
    const body = scripts.split('screen' + section + '[]=R"GDL(')[1]?.split(')GDL";')[0]
    assert.ok(body?.length > 50)
    if (section !== 'Parameters') {
      assert.match(body, /FOR arq_i = 1 TO arq_count/)
      assert.match(body, /\(arq_i - 1\) \* \(arq_width \+ arq_gap\)/)
    }
    writeFileSync(kit + 'Slats-' + section + '.gdl', body)
  }
  const output = join(gdlWork, 'screens.json')
  function convertScreens(
    file = kit + 'slats.arq',
    map = kit + 'slats-map.json',
    floor = 'Ground',
  ) {
    execFileSync(process.execPath, [kit + 'gdl.mjs', file, output, floor, map], { stdio: 'pipe' })
    return json(output)
  }
  const screens = convertScreens()
  const source = read(kit + 'slats.arq')
  const compiled = compile(source).model.floors[0].slats
  assert.deepEqual(
    screens.objects.map((s) => s.count),
    [25, 15],
  )
  assert.equal(screens.objects[1].base, 450)
  assert.equal(screens.objects[1].surface, 'Metal - Aço')
  for (const [i, s] of screens.objects.entries()) {
    const expected = slatPieces(compiled[i])
    const [x, y] = s.origin
    const actual = Array.from({ length: s.count }, (_, j) => {
      const u = j * (s.slat + s.gap)
      return s.axis === 'x' ? [x + u, y, s.slat, s.across] : [x, y + u, s.across, s.slat]
    })
    assert.deepEqual(
      actual,
      expected.map((p) => [p.x, p.y, p.width, p.depth].map((m) => Math.round(m * 1000))),
    )
  }
  assert.throws(() => convertScreens(), /EEXIST/)
  rmSync(output)
  assert.throws(() => convertScreens(undefined, undefined, 'Wrong'), /Choose a storey/)
  const missing = join(gdlWork, 'missing.json')
  writeFileSync(missing, '{"surfaces":{"Oak":"Wood"}}')
  assert.throws(() => convertScreens(undefined, missing), /Steel/)
  const unassigned = join(gdlWork, 'blank.arq')
  writeFileSync(unassigned, source.replace('      material Oak\n', ''))
  execFileSync(process.execPath, ['dist/sdk/language-cli.js', unassigned], { stdio: 'pipe' })
  assert.throws(() => convertScreens(unassigned), /defaultSurface/)
  writeFileSync(missing, '{"surfaces":{"Steel":"Steel"},"defaultSurface":"Wood"}')
  assert.equal(convertScreens(unassigned, missing).objects[0].surface, 'Wood')
  console.log('Slat parameters, all 40 SDK footprints, surface mapping and overwrite checks passed')
} finally {
  rmSync(gdlWork, { recursive: true, force: true })
}
