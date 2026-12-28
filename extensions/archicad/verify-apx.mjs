#!/usr/bin/env node
// Inspect build output as bytes. Never load a DLL in the verifier.
import { readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
const [path, manifest, ...rest] = process.argv.slice(2)
function check(ok, why) {
  if (!ok) throw Error(why)
}
check(path && !rest.length, 'Use node verify-apx.mjs Arqon.apx [build.json]')
check(statSync(path).size < 134217728, 'Oversized APX')
const bytes = readFileSync(path)
const release = JSON.parse(readFileSync(new URL('config.json', import.meta.url))).arqonVersion
check(bytes.length >= 256 && bytes.toString('ascii', 0, 2) === 'MZ', 'Expected Windows executable')
const pe = bytes.readUInt32LE(60)
check(
  pe >= 64 && pe + 26 <= bytes.length && bytes.readUInt32LE(pe) === 0x4550,
  'Invalid PE signature',
)
check(
  bytes.readUInt16LE(pe + 4) === 0x8664 &&
    bytes.readUInt16LE(pe + 24) === 0x20b &&
    bytes.readUInt16LE(pe + 22) & 0x2000,
  'Expected AMD64 PE32+ DLL',
)
for (const name of ['GetExportedFuncAddrs', 'SetImportedFuncAddrs', release]) {
  check(
    bytes.includes(Buffer.from(name)) || bytes.includes(Buffer.from(name, 'utf16le')),
    'Missing build marker ' + name,
  )
}
const sha256 = createHash('sha256').update(bytes).digest('hex')
if (manifest) {
  const expected = JSON.parse(readFileSync(manifest))
  check(expected.release === release && expected.sha256 === sha256, 'Build manifest mismatch')
}
console.log(
  JSON.stringify({ release, sha256, architecture: 'x64', devkit: '30.3000', desktop: 'pending' }),
)
