import type { ChangeRequest } from './review.js'
import { dimensions } from './room-edit.js'
export const versions = Object.freeze({
  language: 1,
  model: 4,
  changes: 1,
  mcp: '2025-06-18',
  maxBytes: 262144,
  maxOperations: 32,
} as const)
const fields = {
  service: ['elevation'],
  room: dimensions,
  opening: ['width', 'height', 'offset', 'sill', 'frame'],
} as const
const revisionPattern = '^[a-f0-9]{64}$'
const targetPattern = '^[A-Za-z][A-Za-z0-9_]*\\.[A-Za-z][A-Za-z0-9_]*$'
const object = (properties: Record<string, unknown>, required = Object.keys(properties)) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
})
export function changeRequestSchema() {
  return object({
    revision: { type: 'string', pattern: revisionPattern },
    operations: {
      type: 'array',
      minItems: 1,
      maxItems: versions.maxOperations,
      items: {
        oneOf: Object.entries(fields).map(([kind, keys]) =>
          object({
            kind: { type: 'string', enum: [kind] },
            target: { type: 'string', pattern: targetPattern, description: 'Floor.Element' },
            changes: {
              ...object(
                Object.fromEntries(
                  keys.map((k) => [
                    k,
                    {
                      type: 'number',
                      minimum: -100000,
                      maximum: 100000,
                      description: 'Metres at whole millimetre precision',
                    },
                  ]),
                ),
                [],
              ),
              minProperties: 1,
            },
          }),
        ),
      },
    },
  })
}
function exact(v: unknown, keys: readonly string[]): asserts v is Record<string, unknown> {
  if (
    !v ||
    typeof v !== 'object' ||
    Array.isArray(v) ||
    (Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) ||
    Object.keys(v).some((k) => !keys.includes(k))
  )
    throw Error('Unexpected proposal format or field.')
}
function validate(value: unknown): asserts value is ChangeRequest {
  exact(value, ['revision', 'operations'])
  if (
    !Array.isArray(value.operations) ||
    !value.operations.length ||
    value.operations.length > versions.maxOperations
  )
    throw Error('Supply 1–32 operations.')
  if (typeof value.revision !== 'string' || !new RegExp(revisionPattern).test(value.revision))
    throw Error('Stale proposal. Supply a lowercase SHA-256 revision.')
  const seen = new Set<string>()
  for (const op of value.operations) {
    exact(op, ['kind', 'target', 'changes'])
    if (
      typeof op.kind !== 'string' ||
      !Object.hasOwn(fields, op.kind) ||
      typeof op.target !== 'string' ||
      !new RegExp(targetPattern).test(op.target)
    )
      throw Error('Unknown target. Expected a room, opening or service at Floor.Element.')
    const key = op.kind + ':' + op.target
    if (seen.has(key)) throw Error('Unknown or repeated target ' + op.target)
    seen.add(key)
    exact(op.changes, fields[op.kind as keyof typeof fields])
    if (
      !Object.keys(op.changes).length ||
      Object.values(op.changes).some(
        (n) =>
          typeof n !== 'number' ||
          !Number.isFinite(n) ||
          Math.abs(n) > 100000 ||
          Math.abs(n * 1000 - Math.round(n * 1000)) > 1e-7,
      )
    )
      throw Error('Supply dimensions in metres with millimetre precision.')
  }
}
export function parseChangeRequest(input: unknown): ChangeRequest {
  const copy: unknown = structuredClone(input)
  validate(copy)
  return copy
}
export function isChangeRequest(input: unknown): input is ChangeRequest {
  try {
    validate(input)
    return true
  } catch {
    return false
  }
}
