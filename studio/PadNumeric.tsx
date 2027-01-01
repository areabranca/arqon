import { useEffect, useRef } from 'react'
export function Numeric({
  name,
  label,
  value,
  update,
  step = 0.001,
  min,
  max,
}: {
  name: string
  label: string
  value: number
  update: (x: number) => void
  step?: number
  min?: number
  max?: number
}) {
  // Keep intermediate strings (a minus sign or decimal point) while the field has focus.
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const input = ref.current!
    if (input !== document.activeElement) input.value = String(value)
  }, [value])
  return (
    <label>
      {label}
      <input
        ref={ref}
        type="number"
        name={name}
        defaultValue={value}
        required
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const n = e.target.valueAsNumber
          if (Number.isFinite(n)) update(n)
        }}
        onBlur={(e) => {
          if (e.target.validity.valid) e.target.value = String(value)
        }}
      />
    </label>
  )
}
