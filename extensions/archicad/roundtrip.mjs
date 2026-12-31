// Audit a chronological series of local checkpoint/readback pairs without a live connection.
import { isDeepStrictEqual as equal } from 'node:util'
import { read } from './wall-plan.mjs'
import { fingerprint, uniqueRows } from './opening-sync.mjs'
import { join } from 'node:path'
import { readFileSync, readdirSync } from 'node:fs'

const version = JSON.parse(readFileSync(new URL('./config.json', import.meta.url))).arqonVersion
const load = (name) => JSON.parse(read(name))
function requireThat(value, message) {
  if (!value) throw Error(message)
}
const hash = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s)
async function audit([initial, ...pairs]) {
  requireThat(
    initial && pairs.length && pairs.length % 2 === 0 && pairs.length <= 400,
    'Use node roundtrip.mjs INITIAL.json NEXT.json READBACK.json [NEXT.json READBACK.json ...]',
  )
  let prior = load(initial)
  requireThat(
    prior.format === 'arqon.archicad.opening-receipt.v1' &&
      !prior.sync &&
      uniqueRows(prior.openings) &&
      uniqueRows(prior.receipt.walls),
    'Start at the original or bound creation receipt.',
  )
  const events = []
  const counts = new Map()
  let document, product
  for (let i = 0; i < pairs.length; i += 2) {
    const sequence = i / 2 + 1
    const next = load(pairs[i]),
      proof = load(pairs[i + 1]),
      s = next.sync
    product ??= proof.product
    const error = 'Invalid transition or readback at step ' + sequence
    requireThat(
      s?.sequence === sequence &&
        s.previous === (await fingerprint(prior)) &&
        [s.sourceHash, s.snapshotHash, s.revision].every(hash),
      error,
    )
    const { checksum, ...step } = s
    requireThat(checksum === (await fingerprint({ ...next, sync: step })), error)
    const row = prior.openings.find((r) => prior.receipt.floor + '.' + r.id === s.target)
    requireThat(
      row?.binding && hash(row.binding.document) && ['door', 'window'].includes(row.kind),
      error,
    )
    document ??= row.binding.document
    requireThat(row.binding.document === document, error)
    const expected = Object.fromEntries(
      ['width', 'height', 'offset', 'sill'].map((k) => [k, row[k]]),
    )
    requireThat(
      equal(expected, s.before) &&
        !equal(expected, s.after) &&
        equal(Object.keys(s.after).sort(), Object.keys(expected).sort()) &&
        Object.values(s.after).every(Number.isSafeInteger),
      error,
    )
    Object.assign(row, s.after)
    requireThat(
      equal({ ...prior, sync: s }, next) &&
        proof.format === 'arqon.archicad.readback.v1' &&
        product?.version === 30 &&
        Number.isSafeInteger(product.buildNumber) &&
        equal(proof.product, product) &&
        Number.isSafeInteger(proof.durationMs) &&
        proof.durationMs >= 0 &&
        proof.sequence === sequence &&
        proof.target === s.target &&
        proof.release === version &&
        proof.receiptHash === (await fingerprint(next)) &&
        proof.sourceHash === s.sourceHash &&
        proof.snapshotHash === s.snapshotHash &&
        hash(proof.revision) &&
        Number.isFinite(Date.parse(proof.observedAt)),
      error,
    )
    counts.set(s.target, { kind: row.kind, cycles: (counts.get(s.target)?.cycles ?? 0) + 1 })
    events.push({
      sequence,
      target: s.target,
      kind: row.kind,
      before: s.before,
      after: s.after,
      sourceHash: s.sourceHash,
      receiptHash: proof.receiptHash,
      observedAt: proof.observedAt,
      durationMs: proof.durationMs,
    })
    prior = next
  }
  const sampleComplete = ['door', 'window'].every((k) =>
    [...counts.values()].some((e) => e.kind === k && e.cycles >= 10),
  )
  return {
    format: 'arqon.archicad.roundtrip.v1',
    version,
    product,
    sampleComplete,
    targets: Object.fromEntries(counts),
    events,
    desktopValidation: 'pending',
    note: 'Local consistency only. Verify reopening, Undo, edit direction, native settings and duplicate count in the PLN.',
  }
}
try {
  let args = process.argv.slice(2)
  if (args.length === 1) {
    const dir = args[0],
      names = readdirSync(dir).filter((n) => /^(step|proof)\d+\.json$/i.test(n))
    const expected = ['initial.json']
    for (let i = 1; i <= names.length / 2; i++)
      expected.push('step' + i + '.json', 'proof' + i + '.json')
    requireThat(
      names.length % 2 === 0 && expected.slice(1).every((n) => names.includes(n)),
      'Expected numbered step and proof pairs without gaps.',
    )
    args = expected.map((n) => join(dir, n))
  }
  console.log(JSON.stringify(await audit(args), null, 2))
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
