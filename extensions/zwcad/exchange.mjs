import { readFileSync, writeFileSync, statSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { createCompiler } from './runtime.js'
import { normalize, toArq } from './bridge.js'
import { floorPlan, exportDXF, importDXF } from './cad.js'
const compiler = await createCompiler(readFileSync(new URL('./arqon.wasm', import.meta.url)))
const check = (ok, message) => {
  if (!ok) throw Error(message)
}
function compile(text) {
  const r = compiler(text)
  check(r.success, JSON.stringify(r.diagnostics))
  return r.model
}
function selection(text) {
  const lines = text
    .replace(/^\uFEFF/, '')
    .trimEnd()
    .split(/\r?\n/)
  let i = 0,
    total = 0
  const next = () => {
    check(i < lines.length, 'Truncated selection')
    return lines[i++]
  }
  function num() {
    const s = next()
    check(/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s) && Number.isFinite(+s), 'Invalid coordinate')
    return +s
  }
  function count(min, max) {
    const n = num()
    check(Number.isInteger(n) && n >= min && n <= max, 'Invalid count')
    return n
  }
  check(next() === 'ARQON-SELECTION-1', 'Expected ARQON-SELECTION-1')
  const unit = { 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm' }[num()]
  check(unit, 'Unsupported INSUNITS')
  const scale = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254, ft: 0.3048 }[unit]
  const point = () => [num() * scale, num() * scale]
  const ids = new Set()
  const rows = Array.from({ length: count(1, 4096) }, () => {
    const handle = next().toUpperCase(),
      layer = next(),
      role = next(),
      kind = next()
    check(/^[0-9A-F]{1,16}$/.test(handle) && !ids.has(handle), 'Missing or duplicate handle')
    ids.add(handle)
    check(/^[ -~]{1,255}$/.test(layer) && layer.trim() === layer, 'Use printable ASCII layers')
    check(['Wall', 'Room', 'Ignore', 'Review'].includes(role), 'Unknown role')
    let entity
    if (kind === 'LINE') entity = { kind, layer, from: point(), to: point() }
    else if (kind === 'LWPOLYLINE') {
      const closed = count(0, 1) === 1,
        n = count(closed ? 3 : 2, 50000)
      total += n
      check(total <= 100000, 'Too many vertices')
      entity = { kind, layer, closed, points: Array.from({ length: n }, point) }
    } else {
      check(kind === 'ARC' || kind === 'CIRCLE', 'Unsupported selection entity')
      entity = { kind, layer, center: point(), radius: num() * scale }
      if (kind === 'ARC') {
        entity.start = num()
        entity.end = num()
      }
    }
    return { handle, role, entity }
  })
  check(i === lines.length, 'Trailing data')
  const drawing = { unit, origin: [0, 0], omitted: {}, entities: rows.map((r) => r.entity) }
  const dxf = exportDXF(drawing)
  check(importDXF(dxf).entities.length === rows.length, 'CAD validation failed')
  return { unit, rows, dxf }
}
function classify(rows, config) {
  const { documentId, building, floor, heightMm, elevationMm } = config
  check(/^[A-Za-z][A-Za-z0-9_]{0,47}$/.test(documentId ?? ''), 'Set a stable documentId')
  check(
    Number.isSafeInteger(heightMm) && heightMm > 0 && Number.isSafeInteger(elevationMm),
    'Set integer floor settings in mm',
  )
  const mm = (x) => {
    const n = Math.round(x * 1000)
    check(Math.abs(x * 1000 - n) < 1e-5, 'Expected whole mm')
    return n
  }
  const elements = []
  for (const { handle, role, entity: e } of rows) {
    if (role === 'Ignore') continue
    check(role !== 'Review', 'Unclassified handle ' + handle)
    check(
      e.kind === 'LWPOLYLINE' && e.closed && e.points.length === 4,
      'Expected a closed four-corner polyline for ' + handle,
    )
    const p = e.points.map(([x, y]) => [mm(x), mm(y)])
    const xs = new Set(p.map((v) => v[0])),
      ys = new Set(p.map((v) => v[1]))
    check(
      xs.size === 2 &&
        ys.size === 2 &&
        new Set(p.map(String)).size === 4 &&
        p.every(([x, y], i) => {
          const [u, v] = p[(i + 1) % 4]
          return x === u || y === v
        }),
      'Expected axis-aligned rectangle for ' + handle,
    )
    const kind = role === 'Wall' ? 'wall' : 'room'
    elements.push({
      kind,
      id: 'H' + handle,
      externalId: documentId + ':' + handle,
      floor,
      elevation: elevationMm,
      floorHeight: heightMm,
      min: [Math.min(...xs), Math.min(...ys), elevationMm],
      max: [Math.max(...xs), Math.max(...ys), elevationMm + (kind === 'wall' ? heightMm : 0)],
    })
  }
  const snapshot = normalize({ application: 'ZWCAD', building, version: 1, unit: 'mm', elements })
  const { source } = toArq(snapshot)
  compile(source)
  return { snapshot, source }
}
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
