import { validateDimensions, type DimensionAnnotation } from './dimensions.js'
import type { Model } from './model.js'

export interface StudySettings {
  dimensions?: DimensionAnnotation[]
  latitude: number
  longitude: number
  /** Clockwise from model +Y to true north. */
  north: number
  zone: string
  date: string
  minute: number
  loadsKN: Record<string, number>
  responsible: Record<string, string>
}
export function defaultStudy(): StudySettings {
  return {
    latitude: 40.926,
    longitude: -8.542,
    north: 0,
    zone: 'Europe/Lisbon',
    date: new Date().toISOString().slice(0, 10),
    minute: 780,
    loadsKN: {},
    responsible: {},
  }
}
const degree = Math.PI / 180
const day = 86400000
function dateMs(date: string) {
  const ms = Date.parse(date + 'T00:00:00Z')
  if (
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    !Number.isFinite(ms) ||
    new Date(ms).toISOString().slice(0, 10) !== date
  )
    throw Error('Invalid study date')
  return ms
}
function validate(s: StudySettings) {
  dateMs(s.date)
  if (s.dimensions !== undefined) validateDimensions(s.dimensions)
  if (
    ![s.latitude, s.longitude, s.north].every(Number.isFinite) ||
    Math.abs(s.latitude) > 90 ||
    Math.abs(s.longitude) > 180 ||
    Math.abs(s.north) > 360 ||
    !Number.isInteger(s.minute) ||
    s.minute < 0 ||
    s.minute >= 1440 ||
    typeof s.zone !== 'string'
  )
    throw Error('Invalid coordinates, bearing or time')
  new Intl.DateTimeFormat('en', { timeZone: s.zone })
  for (const dict of [s.loadsKN, s.responsible])
    if (!dict || typeof dict !== 'object' || Array.isArray(dict))
      throw Error('Expected study assignments')
  if (
    Object.values(s.loadsKN).some(
      (n) => !Number.isFinite(n) || n < 0 || n > Number.MAX_SAFE_INTEGER,
    ) ||
    Object.values(s.responsible).some((n) => typeof n !== 'string' || !n.trim())
  )
    throw Error('Invalid load or responsible person')
  return s
}
const marker = /^[ \t]*\/\/[ \t]*@study\b([^\r\n]*)/gm
export function readStudy(source: string) {
  const rows = Array.from(source.matchAll(marker))
  if (rows.length > 1) throw Error('Duplicate @study')
  return rows.length ? validate({ ...defaultStudy(), ...JSON.parse(rows[0]![1]!) }) : defaultStudy()
}
export function writeStudy(source: string, s: StudySettings) {
  readStudy(source)
  const line = '// @study ' + JSON.stringify(validate(s))
  const next = source.match(marker)
    ? source.replace(marker, () => line)
    : source.trimEnd() + '\n' + line + '\n'
  if (new TextEncoder().encode(next).length > 262144) throw Error('Maximum source size is 256 KiB')
  return next
}

// NOAA general solar position equations. Use the actual UTC instant for declination.
function position(ms: number, lat: number, lon: number) {
  const d = new Date(ms),
    y = d.getUTCFullYear(),
    jan = Date.UTC(y, 0, 1)
  const g = (2 * Math.PI * (ms - jan - day / 2)) / (Date.UTC(y + 1, 0, 1) - jan)
  const c = Math.cos,
    s = Math.sin
  const eq =
    229.18 *
    (0.000075 + 0.001868 * c(g) - 0.032077 * s(g) - 0.014615 * c(2 * g) - 0.040849 * s(2 * g))
  const dec =
    0.006918 -
    0.399912 * c(g) +
    0.070257 * s(g) -
    0.006758 * c(2 * g) +
    0.000907 * s(2 * g) -
    0.002697 * c(3 * g) +
    0.00148 * s(3 * g)
  const ha = ((((ms - jan) % day) / 60000 + eq + 4 * lon - 720) * degree) / 4
  const phi = lat * degree
  const up = s(phi) * s(dec) + c(phi) * c(dec) * c(ha)
  const elevation = Math.asin(Math.min(1, Math.max(-1, up))) / degree
  const azimuth =
    (Math.atan2(-c(dec) * s(ha), c(phi) * s(dec) - s(phi) * c(dec) * c(ha)) / degree + 360) % 360
  return { elevation, azimuth }
}

export function solarStudy(s: StudySettings) {
  validate(s)
  const local = dateMs(s.date)
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: s.zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  function civil(ms: number) {
    const p = Object.fromEntries(fmt.formatToParts(ms).map((k) => [k.type, Number(k.value)]))
    return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!)
  }
  const offsets = [...new Set([-1, 0, 1, 2].map((n) => civil(local + n * day) - (local + n * day)))]
  function instant(target: number) {
    const valid = offsets.map((o) => target - o).filter((u) => civil(u) === target)
    if (!valid.length) throw Error('Local time does not exist. Change the time or date.')
    return Math.min(...valid)
  }
  const ms = instant(local + s.minute * 60000)
  const at = (u: number) => position(u, s.latitude, s.longitude)
  const { azimuth, elevation } = at(ms)
  const start = instant(local),
    end = instant(local + day)
  let sunrise: number | null = null,
    sunset: number | null = null
  const above = (u: number) => at(u).elevation >= -0.833
  let last = above(start)
  for (let left = start; left < end; left += 600000) {
    let lo = left,
      hi = Math.min(end, lo + 600000)
    if (above(hi) === last) continue
    while (hi - lo > 1000) {
      const mid = (hi + lo) / 2
      if (above(mid) === last) lo = mid
      else hi = mid
    }
    const minute = (civil(Math.round(hi / 60000) * 60000) - local) / 60000
    if (last) sunset = minute
    else sunrise = minute
    last = !last
  }
  const bearing = (s.north + azimuth) * degree,
    h = elevation * degree
  const direction: [number, number, number] = [
    Math.sin(bearing) * Math.cos(h),
    Math.sin(h),
    -Math.cos(bearing) * Math.cos(h),
  ]
  return {
    sunrise,
    sunset,
    azimuth,
    elevation,
    direction,
    utc: new Date(ms).toISOString(),
    polarDay: sunrise === null && sunset === null && last,
  }
}

/** Average gross-section compression only. No force distribution or capacity checks. */
export function columnStress(model: Model, loadsKN: Record<string, number>) {
  return model.floors.flatMap((f) =>
    (f.members ?? [])
      .filter((m) => m.kind === 'column')
      .map((m) => {
        const key = f.name + '.' + m.id,
          areaM2 = m.width * m.depth
        const loadKN = Object.hasOwn(loadsKN, key) ? loadsKN[key]! : null
        if (
          !(areaM2 > 0) ||
          (loadKN !== null &&
            (!Number.isFinite(loadKN) || loadKN < 0 || !Number.isFinite(loadKN / areaM2)))
        )
          throw Error('Invalid axial load or column section')
        return { key, loadKN, areaM2, stressMPa: loadKN === null ? null : loadKN / areaM2 / 1000 }
      }),
  )
}
