import { readFileSync, writeFileSync } from 'node:fs'
import { createCompiler } from './runtime.js'
import { check, read, mm } from './wall-plan.mjs'
import { readMapping } from './bridge.js'

function rect(x, y, w, d) {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + d],
    [x, y + d],
  ]
}
function twiceArea(r) {
  const [X, Y] = r[0]
  return r.reduce((sum, [x, y], i) => {
    const [u, v] = r[(i + 1) % r.length]
    return sum + (x - X) * (v - Y) - (y - Y) * (u - X)
  }, 0)
}
function surfacePlan(model, source, floor) {
  const f = model.floors.find((x) => x.name === floor)
  check(f, 'Unknown storey ' + floor)
  const elements = [],
    refs = readMapping(source),
    seen = new Set()
  function add(kind, key, outline, holes, level, depth, axis = 'x', rise = 0, part = 0) {
    const sourceId = floor + '.' + key,
      externalId = refs.get(sourceId)?.externalId ?? sourceId
    const id = sourceId + (part ? '#' + part : '')
    check(!seen.has(id), 'Duplicate source ID ' + id)
    seen.add(id)
    const rings = [outline, ...holes].map((r, i) => {
      const points = r.map((p) => p.map(mm))
      check(
        points.length >= 3 && points.length <= 1024 && twiceArea(points) !== 0,
        'Invalid polygon ' + id,
      )
      return twiceArea(points) > 0 === (i === 0) ? points : points.reverse()
    })
    const area2 = rings.reduce((a, r) => a + twiceArea(r), 0)
    check(
      Number.isSafeInteger(area2) && area2 > 0 && mm(depth) > 0,
      'Invalid area or thickness ' + id,
    )
    elements.push({
      kind,
      id,
      externalId,
      rings,
      area2,
      level: mm(level),
      depth: mm(depth),
      axis,
      rise: mm(rise),
    })
  }
  if (f.construction?.boundary.length) {
    const plates = [{ geometry: f.construction, thickness: f.slab }, ...(f.extraSlabs ?? [])]
    plates.forEach(({ geometry: g, thickness }, i) =>
      add('slab', '@slab' + (i ? i + 1 : ''), g.boundary, g.voids, 0, thickness),
    )
  }
  for (const r of f.rooms) {
    if (!f.construction && f.slab) {
      const s = f.stair
      add(
        'slab',
        r.name + '.slab',
        r.boundary,
        s?.room === r.name ? [rect(s.x, s.y, s.width, s.depth)] : [],
        r.kind === 'pool' ? -0.06 : 0,
        f.slab,
      )
    }
    if (r.kind !== 'room') continue
    add('zone', r.name, r.boundary, [], 0, f.height)
    if (f.roofThickness) add('roof', r.name + '.roof', r.boundary, [], f.height, f.roofThickness)
  }
  for (const form of f.forms ?? []) {
    if (form.role !== 'roof') continue
    const { id, boundary: b, depth, at, pitch } = form
    check(
      !form.cuts.length && !form.shift.some(Boolean) && !pitch?.edge,
      'Unsupported cut, shift or roof drainage: ' + id,
    )
    let part = 0
    function face(points, z, t, axis, rise) {
      add('roof', id, points, [], z, t, axis, rise, ++part)
    }
    if (pitch) {
      const [[x, y], , [X, Y]] = b,
        a = (x + X) / 2,
        c = (y + Y) / 2,
        h = pitch.rise
      check(['hip', 'cross'].includes(pitch.kind) && b.length === 4, 'Unsupported pitch ' + id)
      if (pitch.kind === 'cross') {
        for (const u of [x, X])
          for (const v of [y, Y]) {
            face(
              [
                [u, v],
                [a, v],
                [a, c],
              ],
              at,
              depth,
              'x',
              u === x ? h : -h,
            )
            face(
              [
                [u, v],
                [u, c],
                [a, c],
              ],
              at,
              depth,
              'y',
              v === y ? h : -h,
            )
          }
      } else {
        const d = Math.min(X - x, Y - y) / 2
        const ridge = [
          [x + d, y + d],
          [X - d, y + d],
          [X - d, Y - d],
          [x + d, Y - d],
        ]
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4,
            points = [b[i], b[j], ridge[j]]
          if (Math.hypot(ridge[j][0] - ridge[i][0], ridge[j][1] - ridge[i][1]) > 1e-8)
            points.push(ridge[i])
          face(points, at, depth, i % 2 ? 'x' : 'y', i === 0 || i === 3 ? h : -h)
        }
      }
    } else if (form.plane === 'xy') face(b, at, depth, 'x', 0)
    else {
      // Constant vertical thickness folded sections. Reject tapers and overhangs in section.
      const n = b.length / 2,
        t = b.at(-1)[1] - b[0][1]
      check(
        Number.isInteger(n) && n >= 2 && t > 0 && ['xz', 'yz'].includes(form.plane),
        'Unsupported section ' + id,
      )
      for (let i = 0; i < n; i++) {
        const [u, z] = b[i],
          [v, top] = b.at(-1 - i)
        check(
          mm(u) === mm(v) && mm(top - z) === mm(t) && (!i || u > b[i - 1][0]),
          'Unsupported roof profile ' + id,
        )
        if (!i) continue
        const [start, base] = b[i - 1],
          x = form.plane === 'xz'
        face(
          x ? rect(start, at, u - start, depth) : rect(at, start, depth, u - start),
          Math.min(base, z),
          t,
          x ? 'x' : 'y',
          z - base,
        )
      }
    }
  }
  check(elements.length && elements.length <= 4096, 'Expected 1–4096 slabs, roof planes or zones')
  return {
    format: 'arqon.archicad.surfaces.v1',
    building: model.building,
    floor,
    elevation: mm(f.elevation),
    height: mm(f.height),
    elements,
  }
}
try {
  const [file, out, floor, ...extra] = process.argv.slice(2)
  check(floor && !extra.length, 'Use node surfaces.mjs INPUT.arq OUTPUT.json FLOOR')
  const source = read(file)
  const compile = await createCompiler(readFileSync(new URL('./arqon.wasm', import.meta.url)))
  const r = compile(source)
  check(r.success, JSON.stringify(r.diagnostics))
  const plan = surfacePlan(r.model, source, floor)
  const bytes = JSON.stringify(plan, null, 2) + '\n'
  check(Buffer.byteLength(bytes) <= 4194304, 'Plan exceeds 4 MiB')
  writeFileSync(out, bytes, { flag: 'wx' })
  for (const kind of ['slab', 'roof', 'zone']) {
    const rows = plan.elements.filter((e) => e.kind === kind)
    console.error(kind, rows.length, 'projected m²', rows.reduce((a, r) => a + r.area2, 0) / 2e6)
  }
  console.error(
    'One storey only. Roof counts are planes. Only rooms produce zones. Other elements excluded.',
  )
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
