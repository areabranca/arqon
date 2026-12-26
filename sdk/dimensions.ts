export type Point3 = [number, number, number]
export interface Anchor {
  key: string
  part: number
  parts: number
  geometry: string
  vertices: number
  indices: Point3
  weights: Point3
  snap: 'vertex' | 'midpoint' | 'surface'
}
export interface DimensionAnnotation {
  from: Anchor
  to: Anchor
  label: string
  axis: '3D' | 'X' | 'Y' | 'Z'
  rule: 'none' | 'min' | 'max' | 'equal'
  targetMm: number
  toleranceMm: number
}
function triple(a: unknown, check: (n: number) => boolean) {
  return Array.isArray(a) && a.length === 3 && a.every(check)
}
const whole = (v: number) => Number.isSafeInteger(v) && v >= 0 && v <= 1e9
function valid(a: Anchor) {
  return (
    a &&
    typeof a.key === 'string' &&
    a.key.length > 0 &&
    typeof a.geometry === 'string' &&
    whole(a.parts) &&
    whole(a.part) &&
    a.part < a.parts &&
    whole(a.vertices) &&
    triple(a.indices, (i) => whole(i) && i < a.vertices) &&
    triple(a.weights, (n) => Number.isFinite(n) && n >= 0 && n <= 1) &&
    Math.abs(a.weights.reduce((x, y) => x + y, 0) - 1) < 1e-8 &&
    ['vertex', 'midpoint', 'surface'].includes(a.snap)
  )
}
export function validateDimensions(list: DimensionAnnotation[]) {
  if (
    !Array.isArray(list) ||
    list.length > 100 ||
    list.some(
      (d) =>
        !d ||
        !valid(d.from) ||
        !valid(d.to) ||
        typeof d.label !== 'string' ||
        d.label.length > 80 ||
        !['3D', 'X', 'Y', 'Z'].includes(d.axis) ||
        !['none', 'min', 'max', 'equal'].includes(d.rule) ||
        !whole(d.targetMm) ||
        !whole(d.toleranceMm),
    )
  )
    throw Error('Invalid dimensions (maximum 100, whole millimetres required)')
}
export function checkDimension(d: DimensionAnnotation, a: Point3, b: Point3) {
  const delta = a.map((n, i) => b[i]! - n)
  if (delta.length !== 3 || !delta.every(Number.isFinite)) throw Error('Invalid point')
  const metres = d.axis === '3D' ? Math.hypot(...delta) : Math.abs(delta['XYZ'.indexOf(d.axis)]!)
  const mm = Math.round(metres * 1000),
    diff = mm - d.targetMm
  const pass =
    d.rule === 'none'
      ? null
      : d.rule === 'equal'
        ? Math.abs(diff) <= d.toleranceMm
        : d.rule === 'min'
          ? diff >= -d.toleranceMm
          : diff <= d.toleranceMm
  return { mm, pass }
}
