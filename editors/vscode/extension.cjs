const vscode = require('vscode')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const snippets = {
  building:
    'building ${1:House} {\n\tfloor ${2:Ground} {\n\t\theight ${3:2.8} m\n\t\troom ${4:Living} { at (0 m, 0 m) size (5 m, 4 m) }\n\t}\n}',
  floor: 'floor ${1:Ground} {\n\theight ${2:2.8} m\n\t$0\n}',
  room: 'room ${1:Living} {\n\tat (${2:0} m, ${3:0} m)\n\tsize (${4:5} m, ${5:4} m)\n}',
  wall: 'wall ${1:Front} { side ${2:Living} ${3:south} }',
  height: 'height ${1:2.8} m',
  size: 'size (${1:5} m, ${2:4} m)',
  at: 'at (${1:0} m, ${2:0} m)',
  thickness: 'thickness ${1:150} mm',
}
exports.activate = async function (context) {
  const { createCompiler } = await import('./runtime.mjs')
  const { formatArq } = await import('./format.mjs')
  const compile = await createCompiler(readFileSync(join(__dirname, 'arqon.wasm')))
  const diagnostics = vscode.languages.createDiagnosticCollection('arqon')
  const pending = new Map()
  function close(doc) {
    clearTimeout(pending.get(doc))
    pending.delete(doc)
    diagnostics.delete(doc.uri)
  }
  function queue(doc) {
    if (doc.languageId !== 'arqon') return
    clearTimeout(pending.get(doc))
    pending.set(
      doc,
      setTimeout(() => {
        pending.delete(doc)
        const text = doc.getText()
        const range = (n) => doc.lineAt(Math.max(0, Math.min(doc.lineCount - 1, n - 1))).range
        try {
          if (
            /^\s*import\s+"/m.test(text) ||
            (!/^\s*building\b/m.test(text) &&
              /^\s*(room|wall|component|instance|material|floor|pipe|duct|column|beam|form)\b/m.test(
                text,
              ))
          ) {
            diagnostics.set(doc.uri, [
              new vscode.Diagnostic(
                range(1),
                'Check the assembled project in Studio. This file may be a module.',
                vscode.DiagnosticSeverity.Information,
              ),
            ])
            return
          }
          diagnostics.set(
            doc.uri,
            compile(text).diagnostics.map((d) => {
              const item = new vscode.Diagnostic(
                range(d.line),
                d.message,
                vscode.DiagnosticSeverity.Error,
              )
              item.source = 'Arqon'
              item.code = d.code
              return item
            }),
          )
        } catch (e) {
          diagnostics.set(doc.uri, [
            new vscode.Diagnostic(range(1), e.message, vscode.DiagnosticSeverity.Error),
          ])
        }
      }, 200),
    )
  }
  context.subscriptions.push(
    diagnostics,
    {
      dispose() {
        for (const t of pending.values()) clearTimeout(t)
        pending.clear()
      },
    },
    vscode.workspace.onDidOpenTextDocument(queue),
    vscode.workspace.onDidChangeTextDocument((e) => queue(e.document)),
    vscode.workspace.onDidCloseTextDocument(close),
    vscode.languages.registerDocumentFormattingEditProvider('arqon', {
      provideDocumentFormattingEdits(doc) {
        const src = doc.getText(),
          formatted = formatArq(src)
        return src === formatted
          ? []
          : [
              vscode.TextEdit.replace(
                new vscode.Range(doc.positionAt(0), doc.positionAt(src.length)),
                formatted,
              ),
            ]
      },
    }),
    vscode.languages.registerCompletionItemProvider('arqon', {
      provideCompletionItems(doc, pos) {
        const line = doc.lineAt(pos.line).text.slice(0, pos.character)
        if (line.includes('//') || line.split('"').length % 2 === 0) return []
        return Object.entries(snippets).map(([name, value]) => {
          const item = new vscode.CompletionItem(name, vscode.CompletionItemKind.Snippet)
          item.insertText = new vscode.SnippetString(value)
          return item
        })
      },
    }),
  )
  vscode.workspace.textDocuments.forEach(queue)
}
