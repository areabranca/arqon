import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync as read, writeFileSync as write, rmSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { PNG } from 'pngjs'
import { hash, decode } from '../tools/frames.mjs'
import { schedule } from '../dist/sdk/catalogue.js'

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'arqon-review-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = (x) => join(dir, x)
  const frame = file('test.png'),
    source = 'examples/lounge.arq',
    catalogue = 'examples/views/areabranca.json'
  const c = JSON.parse(read(catalogue)),
    assets = [{ id: 'sofa', sku: 'DEMO-001' }]
  function image(name, value, height = 24) {
    const data = Buffer.alloc(24 * height * 4, 255)
    for (let i = 0; i < 24 * height; i++) data.set(value(i), i * 4)
    const bytes = PNG.sync.write({ width: 24, height, data })
    write(file(name), bytes)
    return hash(bytes)
  }
  const referenceHash = image('test.png', (i) => [i % 24 < 12 ? 40 : 200, 50, 50])
  const passes = Object.entries({
    enhanced: () => [50, 50, 50],
    depth: (i) => [i % 24 < 11 ? 120 : 150, 0, 0],
    mask: (i) => [i % 24 === 4 ? 0 : 255, 0, 0],
    editable: (i) => (i % 24 === 16 ? [0, 0, 0] : [255, 255, 255]),
  }).map(([name, value]) => ({ name, sha256: image('test.' + name + '.png', value) }))
  const report = {
    width: 24,
    height: 24,
    referenceHash,
    revision: hash(read(source)),
    assets,
    proposal: schedule(c, assets),
    enhancement: { referenceHash, passes },
  }
  write(file('test.review.json'), JSON.stringify(report))
  image('new.png', () => [180, 180, 180])
  const run = (tool, ...args) =>
    execFileSync(
      process.execPath,
      ['tools/' + tool + '.mjs', ...(tool === 'generative' ? [args.shift()] : []), frame, ...args],
      { stdio: 'pipe' },
    )
  const apply = (s = '1', input = 'new.png') =>
    run('generative', 'apply', file('out'), file(input), s)
  return { frame, source, catalogue, c, report, run, apply, file, image }
}
test('Guides exclude catalogue and adapter round trip preserves reference', (t) => {
  const { run, file, frame } = setup(t)
  run('generative', 'prepare', file('pack'))
  assert.doesNotMatch(read(file('pack/request.json'), 'utf8'), /DEMO|supplier|unitCents/)
  write(
    file('echo.mjs'),
    "import fs from 'node:fs';process.stdout.write(Buffer.from(JSON.parse(fs.readFileSync(0)).png['original.png'],'base64'))",
  )
  run('generative', 'run', file('out'), file('echo.mjs'))
  assert.deepEqual(decode(read(file('out/guided.png'))).data, decode(read(frame)).data)
})
test('Keep depth jumps, context and black mask locked. Flag lost edges and reject tampering', (t) => {
  const { apply, run, file, frame } = setup(t)
  const v = JSON.parse(apply())
  assert.ok(v.flagged && v.missing > 0 && v.changed > 0 && v.protectedChanged === 0)
  const a = decode(read(frame)).data,
    b = decode(read(file('out/guided.png'))).data
  for (const x of [0, 4, 10, 11, 16, 23]) assert.equal(a[4 * (240 + x)], b[4 * (240 + x)])
  assert.throws(() => apply(), /new output/)
  run('visual-review', file('review.html'), file('out'))
  write(file('out/guided.png'), read(frame))
  assert.throws(() => run('visual-review', file('bad.html'), file('out')), /variant hash/)
})
test('Reject invalid strength, wrong crop, broken PNG and mixed passes', (t) => {
  const { image, apply, file } = setup(t)
  assert.throws(() => apply('1.01'), /prepare frame/)
  image('crop.png', () => [0, 0, 0], 12)
  assert.throws(() => apply('1', 'crop.png'), /Aspect ratio/)
  write(file('broken'), 'invalid')
  assert.throws(() => apply('1', 'broken'), /PNG/)
  assert.equal(JSON.parse(apply('0')).changed, 0)
})
test('Reject stale depth before export', (t) => {
  const { file, run } = setup(t)
  write(file('test.depth.png'), 'invalid')
  assert.throws(() => run('generative', 'prepare', file('pack')), /Mismatched pass/)
})
test('Print only for matching source, complete prices and original frame', (t) => {
  const { file, run, source, catalogue, c, report } = setup(t)
  const print = (s = source, p = catalogue) => run('office-pilot', s, p, file('quote.html'))
  assert.throws(() => print(catalogue), /revision changed/)
  c.products[0].unitCents++
  write(file('new.json'), JSON.stringify(c))
  assert.throws(() => print(source, file('new.json')), /Estimate changed/)
  print()
  assert.match(read(file('quote.html'), 'utf8'), /DEMONSTRAÇÃO/)
  c.products[0].unitCents = null
  report.proposal = schedule(c, report.assets)
  write(file('test.review.json'), JSON.stringify(report))
  write(file('new.json'), JSON.stringify(c))
  assert.throws(() => print(source, file('new.json')), /missing prices/)
})
