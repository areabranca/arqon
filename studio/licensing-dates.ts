// National reference dates, independent from the accessibility evidence pack.
// Neither a submission nor the parcel's municipal planning context is inferred.
export const reviewed = '2027-01-01'
export const reform = '2026-10-01'
export const amendment = '2026-12-29'
export type Stage = 'unknown' | 'preliminary' | 'later'
const date = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s
export function licensingDates(start: string, action: string, stage: Stage) {
  if (!date(start) || !date(action)) return 'missing'
  if (action < start) return 'invalid'
  if (action > reviewed) return 'future'
  if (action < reform) return 'prior'
  if (start === reform) return 'boundary'
  if (start < reform) {
    if (stage === 'unknown') return 'stage'
    if (stage === 'later') return 'prior'
  }
  return action < amendment ? 'original' : 'amended'
}
