import { performance } from 'node:perf_hooks'
import { compile } from '../dist/sdk/index.js'
import { isResult } from '../dist/sdk/validate.js'
import { cpus } from 'node:os'
const rows = []
for (const [floors, count] of [
  [1, 10],
  [4, 25],
  [10, 50],
  [20, 50],
]) {
  const rooms = Array.from(
    { length: count },
    (_, i) =>
      'room R' +
      i +
      ' { at (' +
      4 * (i % 10) +
      ' m,' +
      3 * Math.floor(i / 10) +
      ' m) size (4 m,3 m) }',
  ).join('\n')
  const source =
    '// @arqon 1\nbuilding Scale {\n' +
    Array.from(
      { length: floors },
      (_, i) => 'floor F' + i + ' { height 3 m\n' + rooms + '\n}',
    ).join('\n') +
    '\n}'
  const times = []
  for (let n = -3; n < 25; n++) {
    const start = performance.now()
    const result = compile(source)
    const ms = performance.now() - start
    if (
      !result.success ||
      result.model.floors.length !== floors ||
      result.model.floors.some((f) => f.rooms.length !== count) ||
      !isResult(result)
    )
      throw Error('Incorrect benchmark output')
    if (n >= 0) times.push(ms)
  }
  times.sort((a, b) => a - b)
  const pct = (p) => Number(times[Math.ceil(times.length * p) - 1].toFixed(3))
  rows.push({
    floors,
    rooms: floors * count,
    bytes: Buffer.byteLength(source),
    medianMs: pct(0.5),
    p95Ms: pct(0.95),
  })
}
console.log(
  JSON.stringify(
    {
      runtime: process.version,
      cpu: cpus()[0]?.model,
      scope: 'Warm WASM compile + JSON decode, validation outside timer',
      warmups: 3,
      runs: 25,
      rows,
    },
    null,
    2,
  ),
)
