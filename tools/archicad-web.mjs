import { zipSync, unzipSync } from 'fflate'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { versionPattern } from '../site/distribution.ts'
const out = process.argv[2] ?? 'site/dist/downloads'
const { version } = JSON.parse(readFileSync('package.json'))
assert.match(version, versionPattern)
const file = 'arqon-archicad-source-' + version + '.zip'
const inputs = {}
for (const path of [
  'pilot.mjs',
  'assemblies.mjs',
  'wall-plan.mjs',
  'openings.mjs',
  'surfaces.mjs',
  'gdl.mjs',
  'slats.arq',
  'slats-map.json',
  'Slats-Parameters.gdl',
  'Slats-Plan.gdl',
  'Slats-Model.gdl',
  'surfaces.arq',
  'openings.arq',
  'assemblies.arq',
  'mapping.json',
  'exchange.mjs',
  'mcp.mjs',
  'sync.mjs',
  'roundtrip.mjs',
  'project.mjs',
  'desktop.mjs',
  'legup.mjs',
  'legup-map.json',
  'legup-export.example.json',
  'simulate-project.mjs',
  'legup-demo.json',
  'areabranca.example.json',
  'opening-sync.mjs',
  'transport.mjs',
  'review.js',
  'contracts.js',
  'coordination.js',
  'services.js',
  'room-edit.js',
  'source.js',
  'live.mjs',
  'runtime.js',
  'bridge.js',
  'arqon.wasm',
  'demo.arq',
  'README.md',
  'LICENSE',
  'snapshot.schema.json',
  'walls.json',
])
  inputs[path] = readFileSync(join('dist/archicad', path))
for (const path of [
  'Src/AddOnMain.cpp',
  'Src/APIEnvir.h',
  'Src/Walls.hpp',
  'Src/Assemblies.hpp',
  'Src/Openings.hpp',
  'Src/OpeningSync.hpp',
  'Src/NativeSync.hpp',
  'Src/Surfaces.hpp',
  'Src/Slats.hpp',
  'Src/NativeSlats.hpp',
  'Src/SlatScripts.hpp',
  'Src/NativeSurfaces.hpp',
  'Src/NativeOpenings.hpp',
  'Src/NativeAssemblies.hpp',
  'tests/walls.cpp',
  'CMakeLists.txt',
  'build.ps1',
  'verify-apx.mjs',
  'JSON-LICENSE.txt',
  'config.json',
  'RFIX/Identity.grc.in',
  'RFIX.win/AddOnMain.rc2',
  'RINT/AddOn.grc',
])
  inputs[path] = readFileSync(join('extensions/archicad', path))
const zip = zipSync(inputs, { mtime: new Date(2020, 0, 1) })
const extracted = unzipSync(zip)
for (const [name, data] of Object.entries(inputs))
  assert.ok(data.length && data.equals(extracted[name]))
mkdirSync(out, { recursive: true })
writeFileSync(join(out, file), zip)
const sha256 = createHash('sha256').update(zip).digest('hex')
writeFileSync(
  join(out, 'archicad.json'),
  JSON.stringify({ version, file, bytes: zip.length, sha256 }, null, 2) + '\n',
)
