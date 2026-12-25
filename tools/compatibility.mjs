import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { compile, checkSource, pinLanguage } from '../dist/sdk/index.js'
import { idsFromModel } from '../dist/sdk/arq.js'
import { isResult } from '../dist/sdk/validate.js'
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const baseline = JSON.parse(readFileSync('fixtures/compatibility/v0.9.8.json', 'utf8'))
const tmp = mkdtempSync(join(tmpdir(), 'arqon-compat-'))
const binary = join(
  process.env.CARGO_TARGET_DIR ?? 'target',
  'debug',
  process.platform === 'win32' ? 'arqon.exe' : 'arqon',
)
let pinned = 0
try {
  for (const [path, expected] of Object.entries(baseline.cases)) {
    const source = readFileSync(path, 'utf8') + expected.wrapper
    const report = await checkSource(source)
    assert.ok(report.valid, path + JSON.stringify(report.diagnostics))
    const result = compile(source)
    assert.ok(isResult(result) && result.success, path)
    assert.equal(digest(result.model), expected.model, path + ' model drift')
    assert.equal(digest(idsFromModel(result.model)), expected.ids, path + ' ID drift')
    const run = (text) => {
      const input = join(tmp, 'project.arq')
      writeFileSync(input, text)
      const native = JSON.parse(
        execFileSync(binary, [input], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }),
      )
      assert.deepEqual(native, result, path + ' native/WASM drift')
    }
    run(source)
    if (!report.hasReview) {
      const next = await pinLanguage(source)
      assert.deepEqual(compile(next), result, path + ' migration drift')
      run(next)
      pinned++
    }
  }
  console.log(
    JSON.stringify({
      baseline: baseline.commit,
      matching: Object.keys(baseline.cases).length,
      pinned,
      reviewProtected: Object.keys(baseline.cases).length - pinned,
    }),
  )
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
