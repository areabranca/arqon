import * as monaco from 'monaco-editor/editor/editor.api.js'
import Worker from 'monaco-editor/editor/editor.worker.js?worker&inline'
import 'monaco-editor/editor/contrib/find/browser/findController.js'
import 'monaco-editor/editor/contrib/bracketMatching/browser/bracketMatching.js'
import 'monaco-editor/editor/contrib/linesOperations/browser/linesOperations.js'
import 'monaco-editor/editor/contrib/comment/browser/comment.js'
import 'monaco-editor/editor/contrib/hover/browser/hoverContribution.js'
import type { Span } from './navigation'

Object.assign(self, { MonacoEnvironment: { getWorker: () => new Worker() } })
monaco.languages.register({ id: 'arq', extensions: ['.arq'] })
monaco.languages.setLanguageConfiguration('arq', {
  comments: { lineComment: '//' },
  brackets: [
    ['{', '}'],
    ['(', ')'],
    ['[', ']'],
  ],
  autoClosingPairs: [
    { open: '{', close: '}' },
    { open: '(', close: ')' },
  ],
})
monaco.languages.setMonarchTokensProvider('arq', {
  tokenizer: {
    root: [
      [/\/\/.*$/, 'comment'],
      [/"[^"]*"/, 'string'],
      [
        /\b(terrain|datum|pad|boundary|slope|edge|cut|retain|heights|embed|inside|outside|drain|levels|level|tin|contour|breakline|existing|proposed|cover|separation|buried|foundation|membrane|perimeterDrain|gravel|geotextile|lap|member|sleeve|sealed|waterproof|crawlspace|zone|vent|passage|ventilation|transfer|serviceShaft|roofSheet|drainage|stormwater|node|siteBoundary|skylight|catchment|siteWall|gate|beam|column|deck|duct|pipe|box|point|underfloor|installation|tiling|shutter|form|path|curve|trim|opening|join|fill|lintel|bearing|hip|cross|eaves|rise|overhang|gutter|downpipe|swing|arc|recess|shift|sweep|segments|building|component|floor|room|terrace|pool|wall|door|window|roof|stair|instance|material|assembly|let)\b/,
        'keyword',
      ],
      [
        /\b(mount|clearance|access|protects|gutterSlope|invert|coefficient|levels|post|footing|cap|retained|edge|inset|curb|flashing|faces|outlets|points|system|type|vertical|insulation|fall|start|end|spacing|margin|route|tube|cable|wires|breaker|rcd|tile|waste|mount|box|closed|motor|overhang|inside|ears|raise|circuit|controls|from|construction|explicit|reference|ifc|base|wrap|family|single|double|envelope|void|slab|elevation|along|diameter|length|width|depth|height|at|size|offset|side|sill|host|frame|of|swing|finish|ceiling|thickness|boundary|color|price|texture|layers|exterior|interior)\b/,
        'attribute',
      ],
      [/\b\d+(\.\d+)?\b/, 'number'],
      [/\b(m|mm|cm|m2|m3)\b/, 'number'],
      [/[A-Z]\w*/, 'type'],
    ],
  },
})
monaco.editor.defineTheme('studio', {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: 'keyword', foreground: '75DFC4' },
    { token: 'attribute', foreground: 'A1BCE0' },
    { token: 'type', foreground: 'F6D598' },
    { token: 'number', foreground: 'ECA584' },
    { token: 'comment', foreground: '8197A2' },
    { token: 'string', foreground: 'C6DC99' },
  ],
  colors: {
    'editor.background': '#14232D',
    'editor.foreground': '#DFE9ED',
    'editorLineNumber.foreground': '#627983',
    'editor.lineHighlightBackground': '#1D323E',
    'editor.selectionBackground': '#345869',
    'editorCursor.foreground': '#80F4D6',
  },
})
export function createEditor(el: HTMLElement, value: string) {
  const ed = monaco.editor.create(el, {
    value,
    language: 'arq',
    theme: 'studio',
    automaticLayout: true,
    fontSize: 13,
    lineHeight: 21,
    tabSize: 2,
    wordWrap: 'on',
    wrappingIndent: 'indent',
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    overviewRulerLanes: 0,
    padding: { top: 16, bottom: 22 },
    lineNumbersMinChars: 3,
    folding: false,
    glyphMargin: false,
    scrollbar: { verticalScrollbarSize: 7 },
    stickyScroll: { enabled: false },
    ariaLabel: 'Arqon source',
  })
  const model = ed.getModel()!
  const decoration = ed.createDecorationsCollection()
  return {
    ed,
    model,
    mark(line: number, message: string) {
      const n = Math.min(Math.max(1, line), model.getLineCount())
      monaco.editor.setModelMarkers(
        model,
        'arq',
        message
          ? [
              {
                startLineNumber: n,
                endLineNumber: n,
                startColumn: 1,
                endColumn: model.getLineMaxColumn(n),
                severity: monaco.MarkerSeverity.Error,
                message,
              },
            ]
          : [],
      )
    },
    reveal(s?: Span, scroll = true) {
      decoration.clear()
      if (!s) return
      const p = model.getPositionAt(s.start)
      if (scroll) ed.revealLineInCenterIfOutsideViewport(p.lineNumber)
      decoration.set([
        {
          range: new monaco.Range(p.lineNumber, 1, p.lineNumber, 1),
          options: { isWholeLine: true, className: 'linked-line' },
        },
      ])
    },
    dispose() {
      ed.dispose()
      model.dispose()
    },
  }
}
export const explicitCursor = monaco.editor.CursorChangeReason.Explicit
