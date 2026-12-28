import { readFileSync, writeFileSync, statSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { floorPlan, exportDXF } from './cad.js'
import { check, compile, selection, classify } from './shared.mjs'
function plan(text, level) {
  const floor = compile(text).floors.find((f) => f.name === level)
  check(floor, 'Unknown floor')
  const drawing = floorPlan(floor)
  const dxf = exportDXF(drawing, 'mm')
  check(drawing.entities.length <= 4096, 'Plan too large')
  const data = ['ARQON-PLAN-1', drawing.entities.length]
  let vertices = 0
  for (const e of drawing.entities) {
    check(
      e.kind === 'LWPOLYLINE' && e.closed && /^[A-Z]+-[A-Z]+$/.test(e.layer),
      'Expected plan polygons',
    )
    vertices += e.points.length
    check(vertices <= 100000, 'Too many vertices')
    data.push(e.layer, e.points.length)
    for (const p of e.points) for (const v of p) data.push((v * 1000).toFixed(6))
  }
  return {
    'plan.aqp': data.join('\r\n') + '\r\n',
    'plan.dxf': dxf,
    'report.json': {
      floor: level,
      entities: drawing.entities.length,
      omitted: drawing.omitted,
      scope: 'Schematic footprints only, no dimensions, annotation or trims.',
    },
  }
}
function read(file) {
  check(statSync(file).size <= 8388608, 'Input exceeds 8 MiB')
  return new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file))
}
try {
  const [mode, file, out, arg, ...rest] = process.argv.slice(2)
  check(
    !rest.length &&
      file &&
      out &&
      ((mode === 'review' && !arg) || (['bridge', 'plan'].includes(mode) && arg)),
    'Use review INPUT.aqs NEW_DIR | bridge INPUT.aqs NEW_DIR settings.json | plan INPUT.arq NEW_DIR FLOOR',
  )
  const text = read(file)
  let files
  if (mode === 'plan') files = plan(text, arg)
  else {
    const { unit, rows, dxf } = selection(text)
    const report = {
      coverage: 'selection',
      sourceUnit: unit,
      coordinateUnit: 'm',
      sha256: createHash('sha256').update(text).digest('hex'),
      rows,
    }
    files = { 'selection.dxf': dxf, 'review.json': report }
    if (mode === 'bridge') {
      const { snapshot, source } = classify(rows, JSON.parse(read(arg)))
      files['candidate.arq'] = source
      files['snapshot.json'] = snapshot
    }
  }
  mkdirSync(out)
  for (const [name, value] of Object.entries(files))
    writeFileSync(
      join(out, name),
      typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n',
      { flag: 'wx' },
    )
  console.log(Object.keys(files).join(', '))
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
