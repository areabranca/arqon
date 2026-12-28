import { readFileSync } from 'node:fs'
import { isDeepStrictEqual as equal } from 'node:util'
import { createCompiler } from './runtime.js'
import { revision, review } from './review.js'
import { readMapping } from './bridge.js'
import { read, mm } from './wall-plan.mjs'
import { ReviewError } from './live.mjs'

const token = { type: 'string', pattern: '^[a-f0-9]{64}$' }
const decision = {
  revision: token,
  prefer: {
    type: 'string',
    enum: ['source', 'native'],
    description: 'Only to resolve listed conflicts. Applies to conflicting dimensions only.',
  },
}
export const syncTools = [
  [
    'archicad_sync_preview',
    'Compare one selected door or window against the bound .arq and creation receipt, in mm.',
  ],
  [
    'archicad_sync_to_archicad',
    'Prepare a masked proposal for manual add-on review. Does not change Archicad.',
    decision,
    ['revision'],
  ],
  [
    'archicad_sync_to_source',
    'Prepare a compiler-checked change request for Studio. Does not save source.',
    decision,
    ['revision'],
  ],
  [
    'archicad_sync_checkpoint',
    'Verify convergence and preview the next baseline. Does not persist it.',
    { revision: token },
    ['revision'],
  ],
]
const fields = ['offset', 'width', 'height', 'sill']
const dimensions = (o) => Object.fromEntries(fields.map((k) => [k, o[k]]))
function check(ok, message) {
  if (!ok) throw new ReviewError(message)
}
function guid(s) {
  check(
    typeof s === 'string' &&
      /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s) &&
      /[1-9a-f]/i.test(s),
    'Invalid GUID.',
  )
  return s.toLowerCase()
}
function fits(o, wall) {
  return (
    fields.every((k) => Number.isSafeInteger(o[k])) &&
    o.offset >= 0 &&
    o.width > 0 &&
    o.height > 0 &&
    o.sill >= 0 &&
    o.sill + o.height <= wall.height &&
    o.offset + o.width <= Math.hypot(wall.to[0] - wall.from[0], wall.to[1] - wall.from[1]) + 1e-6
  )
}
let compiler
async function snapshot(query) {
  const r = await query('API.ExecuteAddOnCommand', {
    addOnCommandId: { commandNamespace: 'Arqon', commandName: 'SelectedOpening' },
    addOnCommandParameters: {},
  })
  const text = r.addOnCommandResponse?.snapshot
  check(
    typeof text === 'string' && text.length < 65536,
    'Select one supported door or window and load the matching Arqon APX.',
  )
  const native = JSON.parse(text)
  check(
    native.release ===
      JSON.parse(readFileSync(new URL('./config.json', import.meta.url))).arqonVersion,
    'APX and kit versions differ.',
  )
  return native
}
export async function syncOpening(
  file,
  receiptPath,
  query,
  action,
  args,
  signal,
  exportFile = false,
) {
  const source = read(file),
    raw = read(receiptPath),
    record = JSON.parse(raw)
  check(
    record.format === 'arqon.archicad.opening-receipt.v1' &&
      record.receipt?.format === 'arqon.archicad.receipt.v1',
    'Bind the opening receipt, not the wall receipt.',
  )
  const { receipt, library, openings } = record
  const native = await snapshot(query)
  const index = openings.findIndex((o) => guid(o.guid) === guid(native.guid))
  check(
    index >= 0 && new Set(openings.map((o) => guid(o.guid))).size === openings.length,
    'Unknown or duplicate opening GUID.',
  )
  const row = openings[index],
    base = dimensions(row),
    live = dimensions(native.values),
    part = library[row.kind]
  const wall = receipt.walls.find((w) => w.id === row.host)
  check(
    wall &&
      guid(wall.guid) === guid(row.hostGuid) &&
      guid(row.hostGuid) === guid(native.hostGuid) &&
      new Set(receipt.walls.map((w) => guid(w.guid))).size === receipt.walls.length,
    'Host GUID mismatch.',
  )
  check(
    library.project === native.project &&
      receipt.elevation === native.elevation &&
      receipt.height === native.storeyHeight &&
      native.kind === row.kind &&
      part.uid === native.uid &&
      native.reflected === (row.swing === 'right' ? !part.reflected : part.reflected),
    'Wrong project, storey, library part or hand.',
  )
  const axis = {
    from: wall.from,
    to: wall.to,
    base: wall.base,
    height: wall.height,
    thickness: wall.thickness,
  }
  check(
    equal(axis, native.wall) && fits(base, wall) && fits(live, wall),
    'Host geometry or opening bounds changed.',
  )
  compiler ??= await createCompiler(readFileSync(new URL('./arqon.wasm', import.meta.url)))
  const result = compiler(source)
  check(result.success, 'Compile and correct the bound .arq before synchronizing.')
  const floor = result.model.floors.find((f) => f.name === receipt.floor),
    host = floor?.walls.find((w) => w.id === wall.id)
  const key = receipt.floor + '.' + row.id
  const refs = readMapping(source)
  check(
    host &&
      result.model.building === receipt.building &&
      mm(floor.elevation) === receipt.elevation &&
      mm(floor.height) === receipt.height &&
      host.assembly === wall.assembly &&
      !host.mitre &&
      equal(axis, {
        from: host.from.map(mm),
        to: host.to.map(mm),
        height: mm(host.height),
        base: mm(host.baseOffset ?? 0),
        thickness: mm(host.thickness),
      }) &&
      (refs.get(key)?.externalId ?? key) === row.externalId &&
      (refs.get(receipt.floor + '.' + host.id)?.externalId ?? receipt.floor + '.' + host.id) ===
        wall.externalId,
    'Source project, host or identity changed.',
  )
  const assembly = receipt.assemblies.find((a) => a.id === host.assembly)
  const compiled = result.model.assemblies.find((a) => a.id === host.assembly)
  check(
    assembly &&
      compiled &&
      native.composite === assembly.name &&
      equal(
        assembly.layers,
        compiled.layers.map((l) => ({ material: l.material, mm: mm(l.thickness) })),
      ),
    'Wall assembly changed.',
  )
  const opening = host.openings.find((o) => o.id === row.id)
  check(
    opening?.kind === row.kind &&
      (opening.swing ?? 'default') === row.swing &&
      (opening.frame == null ? null : mm(opening.frame)) === row.frame &&
      (!opening.family || opening.family === 'single'),
    'Opening removed, moved or unsupported properties changed.',
  )
  const local = Object.fromEntries(fields.map((k) => [k, mm(opening[k])]))
  const conflicts = fields.filter(
    (k) => local[k] !== base[k] && live[k] !== base[k] && local[k] !== live[k],
  )
  const merged = Object.fromEntries(
    fields.map((k) => [
      k,
      local[k] === base[k] || (conflicts.includes(k) && args.prefer === 'native')
        ? live[k]
        : local[k],
    ]),
  )
  check(
    typeof native.stamp === 'string' &&
      typeof native.hostStamp === 'string' &&
      native.neighbors &&
      typeof native.neighbors === 'object',
    'Incomplete native snapshot.',
  )
  const digest = await revision(JSON.stringify([source, raw, native]))
  const summary = {
    revision: digest,
    project: native.project,
    target: key,
    guid: row.guid,
    hostGuid: row.hostGuid,
    unit: 'mm',
    base,
    source: local,
    native: live,
    conflicts,
    status: equal(local, live)
      ? equal(base, live)
        ? 'unchanged'
        : 'converged'
      : conflicts.length
        ? 'conflict'
        : equal(local, base)
          ? 'native-only'
          : equal(live, base)
            ? 'source-only'
            : 'merge',
  }
  if (action === 'preview') return { ...summary, merged: conflicts.length ? null : merged }
  check(args.revision === digest, 'Stale revision. Preview again.')
  check(!args.prefer || conflicts.length, 'No conflict to resolve.')
  check(
    !conflicts.length || ['source', 'native'].includes(args.prefer),
    'Resolve conflicts explicitly with prefer=source or native.',
  )
  check(fits(merged, wall), 'Combined dimensions do not fit the host.')
  for (const neighbor of Object.values(native.neighbors)) {
    check(
      fits(neighbor, wall) &&
        (merged.offset + merged.width <= neighbor.offset ||
          neighbor.offset + neighbor.width <= merged.offset ||
          merged.sill + merged.height <= neighbor.sill ||
          neighbor.sill + neighbor.height <= merged.sill),
      'Proposed dimensions overlap another native opening.',
    )
  }
  const changes = Object.fromEntries(
    fields.filter((k) => merged[k] !== local[k]).map((k) => [k, merged[k] / 1000]),
  )
  let candidate
  if (Object.keys(changes).length) {
    const request = {
      revision: await revision(source),
      operations: [{ kind: 'opening', target: key, changes }],
    }
    try {
      candidate = await review(source, request, compiler)
    } catch {
      throw new ReviewError('Only explicit literal opening fields can be synchronized.')
    }
    check(
      candidate.success,
      'Combined dimensions failed compilation. Check other openings and constraints.',
    )
  }
  let answer
  if (action === 'checkpoint') {
    check(equal(local, live), 'Both sides must agree before advancing the checkpoint.')
    Object.assign(row, live)
    answer = exportFile ? record : { ...summary, checkpoint: live }
  } else if (action === 'to_source') {
    check(candidate, 'No source edit needed.')
    answer = exportFile ? candidate.source : { ...summary, merged, request: candidate.request }
  } else {
    check(action === 'to_archicad' && !equal(merged, live), 'No native edit needed.')
    const proposal = { action: 'openingDimensions.v1', before: native, after: merged }
    answer = exportFile ? proposal : { ...summary, merged, proposal }
  }
  signal.throwIfAborted()
  check(
    equal(native, await snapshot(query)) && read(file) === source && read(receiptPath) === raw,
    'Selection, source or receipt changed. Preview again.',
  )
  return answer
}
