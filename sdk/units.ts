type Quantity<U extends 'm' | 'm2' | 'm3'> = Readonly<{ unit: U; value: number }>
export type Length = Quantity<'m'>
export type Area = Quantity<'m2'>
export type Volume = Quantity<'m3'>
type Measure = Length | Area | Volume

function finite(n: number) {
  if (!Number.isFinite(n)) throw new RangeError('Expected a finite measurement')
  return n
}
export const meters = (value: number): Length => Object.freeze({ unit: 'm', value: finite(value) })
export const centimeters = (value: number): Length => meters(finite(value) / 100)
export const millimeters = (value: number): Length => meters(finite(value) / 1000)
export const squareMeters = (value: number): Area =>
  Object.freeze({ unit: 'm2', value: finite(value) })
export const cubicMeters = (value: number): Volume =>
  Object.freeze({ unit: 'm3', value: finite(value) })

export function multiply(a: Length, b: Length): Area
export function multiply(a: Area, b: Length): Volume
export function multiply(a: Length, b: Area): Volume
export function multiply(a: Measure, b: Measure): Area | Volume {
  const product = finite(a.value) * finite(b.value)
  if (a.unit === 'm' && b.unit === 'm') return squareMeters(product)
  if ((a.unit === 'm2' && b.unit === 'm') || (a.unit === 'm' && b.unit === 'm2'))
    return cubicMeters(product)
  throw new TypeError('Expected length × length or area × length')
}
