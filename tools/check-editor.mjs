import { snapshot, unpack } from '../site/share.ts'
import { createRequire, Module } from 'node:module'
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { formatArq } from '../dist/sdk/format.js'
import { compile } from '../dist/sdk/index.js'

const source = readFileSync('examples/courtyard.arq', 'utf8')
const raw = source.replace(/^ +/gm, '')
assert.equal(formatArq(raw), source)
const edge = 'building A {\r\n// }\r\nmaterial A { color "a//}" }  \r\n}\r\n'
assert.equal(formatArq(edge), 'building A {\r\n  // }\r\n  material A { color "a//}" }\r\n}\r\n')
for (const [id] of JSON.parse(readFileSync('site/examples.json', 'utf8'))) {
  const src = readFileSync('examples/' + id + '.arq', 'utf8')
  const formatted = formatArq(src)
  assert.equal(formatArq(formatted), formatted)
  assert.deepEqual(compile(formatted), compile(src))
}
const dir = mkdtempSync(join(tmpdir(), 'editor-'))
try {
  const path = join(dir, 'sample.arq')
  const cli = 'dist/sdk/format-cli.js'
  writeFileSync(path, raw)
  assert.equal(spawnSync(process.execPath, [cli, path, '--check']).status, 1)
  assert.equal(execFileSync(process.execPath, [cli, path], { encoding: 'utf8' }), source)
  assert.equal(readFileSync(path, 'utf8'), raw)
  writeFileSync(path, source)
  assert.equal(spawnSync(process.execPath, [cli, path, '--check']).status, 0)
  execFileSync('unzip', ['-q', 'dist/developer/arqon.vsix', '-d', dir])
  // Run the extracted extension against a minimal VS Code API double.
  let onChange,
    format,
    suggest,
    text = raw
  const doc = {
    languageId: 'arqon',
    uri: 'demo',
    lineCount: 100,
    getText: () => text,
    positionAt: (n) => n,
    lineAt: (n) => ({ range: n, text: text.split('\n')[n] }),
  }
  const problems = new Map()
  const api = {
    workspace: {
      textDocuments: [doc],
      onDidChangeTextDocument: (cb) => {
        onChange = cb
      },
      onDidOpenTextDocument() {},
      onDidCloseTextDocument() {},
    },
    languages: {
      createDiagnosticCollection: () => problems,
      registerDocumentFormattingEditProvider: (_, f) => {
        format = f
      },
      registerCompletionItemProvider: (_, c) => {
        suggest = c
      },
    },
    Range: class {},
    TextEdit: { replace: (_, s) => s },
    CompletionItemKind: { Snippet: 1 },
    CompletionItem: class {},
    SnippetString: class {
      constructor(v) {
        this.value = v
      }
    },
    DiagnosticSeverity: { Error: 0, Information: 2 },
    Diagnostic: class {
      constructor(range, message, severity) {
        Object.assign(this, { range, message, severity })
      }
    },
  }
  const load = Module._load
  let extension
  try {
    Module._load = function (name, ...args) {
      return name === 'vscode' ? api : load.call(this, name, ...args)
    }
    extension = createRequire(import.meta.url)(join(dir, 'extension/extension.cjs'))
  } finally {
    Module._load = load
  }
  const subscriptions = []
  await extension.activate({ subscriptions })
  await wait(300)
  assert.deepEqual(problems.get('demo'), [])
  assert.equal(format.provideDocumentFormattingEdits(doc)[0], source)
  const items = suggest.provideCompletionItems(doc, { line: 0, character: 0 })
  assert.ok(items.length >= 8)
  const sample = items[0].insertText.value.replace(/\$\{\d+:([^}]+)\}/g, '$1')
  assert.ok(compile(sample).success)
  for (const [src, severity] of [
    ['building Bad {', 0],
    [readFileSync('examples/team/Main.arq', 'utf8'), 2],
    [source, undefined],
  ]) {
    text = src
    onChange({ document: doc })
    await wait(300)
    assert.equal(problems.get('demo')[0]?.severity, severity)
  }
  for (const item of subscriptions) item?.dispose?.()
  console.log('Formatter, CLI, compiler round trips and isolated VSIX providers passed')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
for (const text of ['// Área de João 🌵\n' + source, 'x'.repeat(12288)]) {
  const code = snapshot(text)
  assert.match(code, /^[A-Za-z0-9_-]+$/)
  assert.equal(unpack(code), text)
}
for (const bad of ['', 'A', 'a?', '_w', 'x'.repeat(16385)]) assert.throws(() => unpack(bad))
assert.throws(() => snapshot('á'.repeat(6145)))
