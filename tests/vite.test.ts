import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { compile } from '../sdk/index.js'
import { declarationsFor, idsFromModel, moduleSource } from '../sdk/arq.js'
import { arqon } from '../sdk/vite.js'

const courtyard = readFileSync('fixtures/vite/courtyard.arq', 'utf8')

test('compiled .arq modules expose stable IDs without shipping the compiler', () => {
  const result = compile(courtyard)
  assert.equal(result.success, true)
  if (!result.success) return
  const ids = idsFromModel(result.model)
  assert.ok(ids.rooms.includes('Ground.Living'))
  assert.ok(ids.walls.includes('Ground.Link'))
  const code = moduleSource(courtyard, result, '@areabranca/arqon/project')
  assert.match(code, /fromResult/)
  assert.doesNotMatch(code, /arqon\.wasm|createCompiler/)
  const dts = declarationsFor(ids)
  assert.match(dts, /Ground\.Living/)
  const renamed = compile(courtyard.replaceAll('Living', 'Lounge'))
  assert.equal(renamed.success, true)
  if (!renamed.success) return
  const next = declarationsFor(idsFromModel(renamed.model))
  assert.match(next, /Ground\.Lounge/)
  assert.doesNotMatch(next, /Ground\.Living/)
})

test('invalid .arq input reports the file, code and line', () => {
  const result = compile(courtyard.replace('size (6 m, 5 m)', 'size (0 m, 5 m)'))
  assert.equal(result.success, false)
  if (result.success) return
  assert.ok(result.diagnostics[0]?.code)
  assert.ok((result.diagnostics[0]?.line ?? 0) > 0)
})

test('checked-in fixture declarations match the compiler', () => {
  execFileSync(process.execPath, ['dist/tools/check-arq.js', '--check'], { stdio: 'inherit' })
})

test('renaming Living invalidates the old lookup under tsc', () => {
  const temp = mkdtempSync(join(tmpdir(), 'arqon-rename-'))
  try {
    cpSync('fixtures/vite', temp, { recursive: true })
    const file = join(temp, 'courtyard.arq')
    writeFileSync(file, readFileSync(file, 'utf8').replaceAll('Living', 'Lounge'))
    const result = compile(readFileSync(file, 'utf8'))
    assert.equal(result.success, true)
    if (!result.success) return
    writeFileSync(file + '.d.ts', declarationsFor(idsFromModel(result.model)))
    writeFileSync(
      join(temp, 'lookup.ts'),
      "import courtyard from './courtyard.arq'\ncourtyard.getRoom('Ground.Living')\n",
    )
    writeFileSync(
      join(temp, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          strict: true,
          noEmit: true,
          module: 'ESNext',
          moduleResolution: 'bundler',
          target: 'ES2022',
          paths: { '@areabranca/arqon/project': [join(process.cwd(), 'dist/sdk/query.d.ts')] },
        },
        include: ['lookup.ts', 'courtyard.arq.d.ts'],
      }),
    )
    assert.throws(() =>
      execFileSync(
        process.execPath,
        ['node_modules/typescript/bin/tsc', '-p', join(temp, 'tsconfig.json')],
        { stdio: 'pipe' },
      ),
    )
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})

test('vite dev server keeps the last valid model after an invalid edit', async () => {
  const temp = realpathSync(mkdtempSync(join(tmpdir(), 'arqon-vite-')))
  cpSync('fixtures/vite', temp, { recursive: true })
  const file = join(temp, 'courtyard.arq')
  const projectModule = join(process.cwd(), 'dist/sdk/query.js')
  const server = await createServer({
    configFile: false,
    root: temp,
    plugins: [arqon({ projectModule })],
    resolve: { alias: { '@areabranca/arqon/project': projectModule } },
    server: {
      host: '127.0.0.1',
      port: 0,
      strictPort: false,
      fs: { allow: [realpathSync(process.cwd()), temp] },
    },
  })
  try {
    await server.listen()
    const first = await server.transformRequest('/courtyard.arq')
    assert.match(first?.code ?? '', /Ground\.Living|Living/)
    assert.match(first?.code ?? '', /stale = false/)
    writeFileSync(file, readFileSync(file, 'utf8').replace('size (6 m, 5 m)', 'size (0 m, 5 m)'))
    const stale = await server.transformRequest('/courtyard.arq?t=invalid')
    assert.match(stale?.code ?? '', /stale = true/)
    assert.match(stale?.code ?? '', /"success":true/)
    writeFileSync(file, courtyard.replace('size (6 m, 5 m)', 'size (7 m, 5 m)'))
    const recovered = await server.transformRequest('/courtyard.arq?t=recovered')
    assert.match(recovered?.code ?? '', /"success":true/)
    assert.match(recovered?.code ?? '', /stale = false/)
    assert.match(recovered?.code ?? '', /size \(7 m, 5 m\)/)
  } finally {
    await server.close()
    rmSync(temp, { recursive: true, force: true })
  }
})

test('production builds fail on invalid .arq input', () => {
  const file = 'fixtures/vite/courtyard.arq'
  const original = readFileSync(file, 'utf8')
  try {
    writeFileSync(file, original.replace('size (6 m, 5 m)', 'size (0 m, 5 m)'))
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          ['node_modules/vite/bin/vite.js', 'build', '--config', 'fixtures/vite/vite.config.ts'],
          { stdio: 'pipe' },
        ),
      (error: unknown) => {
        const err = error as { stderr?: Buffer; stdout?: Buffer }
        const text = String(err.stderr ?? '') + String(err.stdout ?? '')
        return /courtyard\.arq/.test(text) && /Line \d+/.test(text)
      },
    )
  } finally {
    writeFileSync(file, original)
  }
})

test('Vite expands a sibling project and regenerates types when a part changes', async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'arqon-parts-')))
  cpSync('examples/team', root, { recursive: true })
  const projectModule = join(process.cwd(), 'dist/sdk/query.js')
  const server = await createServer({
    configFile: false,
    root,
    plugins: [arqon({ projectModule })],
    server: { middlewareMode: true, fs: { allow: [root, process.cwd()] } },
  })
  try {
    const first = await server.transformRequest('/Main.arq')
    assert.match(first?.code ?? '', /Ground\.C1|C1/)
    const part = join(root, 'Structure.arq')
    writeFileSync(part, readFileSync(part, 'utf8').replace('column C1', 'column West'))
    for (
      let i = 0;
      i < 60 && !readFileSync(join(root, 'Main.arq.d.ts'), 'utf8').includes('Ground.West');
      i++
    )
      await new Promise((r) => setTimeout(r, 50))
    assert.match(readFileSync(join(root, 'Main.arq.d.ts'), 'utf8'), /Ground\.West/)
    assert.match((await server.transformRequest('/Main.arq'))?.code ?? '', /column West/)
  } finally {
    await server.close()
    rmSync(root, { recursive: true, force: true })
  }
})
