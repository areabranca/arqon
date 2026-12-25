import { feiraPack, feiraZones } from './feira.js'
import { validRing } from './geography.js'
import type { XY } from './planning.js'
export type Evidence = {
  digest?: string
  acquired: string
  edition?: string
  authority?: string
  layer?: string
  files: { kind: 'boundary' | 'controls' | 'zones'; name: string; sha256: string }[]
  context: { id: string; date: string; label: string; ring: XY[] }[]
}
export function date(v: unknown): v is string {
  return (
    typeof v === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v
  )
}
const label = (v: unknown) =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= 500 && !/[\r\n]/.test(v)
export function validateEvidence(e: Evidence) {
  if (
    !e ||
    !date(e.acquired) ||
    !Array.isArray(e.files) ||
    !e.files.some((f) => f.kind === 'boundary') ||
    new Set(e.files.map((f) => f.kind)).size !== e.files.length ||
    e.files.some(
      (f) =>
        !['boundary', 'controls', 'zones'].includes(f.kind) ||
        !label(f.name) ||
        typeof f.sha256 !== 'string' ||
        !/^[a-f0-9]{64}$/.test(f.sha256),
    ) ||
    ('layer' in e && !label(e.layer)) ||
    ('edition' in e && !date(e.edition)) ||
    ('authority' in e && !label(e.authority)) ||
    !Array.isArray(e.context) ||
    e.context.length > 24
  )
    throw Error('Invalid geographic evidence record.')
  for (const c of e.context) {
    if (!label(c.id) || !date(c.date) || !label(c.label)) throw Error('Invalid vector provenance.')
    validRing(c.ring, false)
  }
}
export function editionMatches(e?: Evidence) {
  return (
    !!e &&
    e.authority === '0109' &&
    e.edition === feiraPack.published &&
    e.acquired >= feiraPack.effectiveFrom &&
    e.context.every((c) => c.date === e.edition)
  )
}
export function codeFor(label: string) {
  const key = (s: string) => s.toLowerCase().trim().replace(/\s+/g, ' ')
  return (Object.keys(feiraZones) as (keyof typeof feiraZones)[]).find(
    (k) => key(feiraZones[k].name) === key(label),
  )
}
