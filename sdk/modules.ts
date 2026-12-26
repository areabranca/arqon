import type { Result } from './model.js'

export interface ProjectFiles {
  entry: string
  files: Record<string, string>
}
export interface ImportLink {
  from: string
  to: string
  line: number
  args: Record<string, string>
}
const ident = /^[A-Za-z][A-Za-z0-9_]*$/
const length = /^-?\d+(?:\.\d+)?\s*(?:mm|cm|m)$/
function bindings(input: string, provided: Record<string, string>, file: string) {
  const params = new Map<string, string>()
  for (const [i, text] of input.split(/\r?\n/).entries()) {
    if (!/^\s*\/\/\s*@param\b/.test(text)) continue
    const match = /^\s*\/\/\s*@param\s+([A-Za-z][A-Za-z0-9_]*)\s+(id|length)\s*$/.exec(text)
    if (!match || params.has(match[1]!))
      throw Error(file + ':' + (i + 1) + ' · Invalid or duplicate @param')
    const name = match[1]!,
      value = provided[name]
    if (
      !Object.hasOwn(provided, name) ||
      !value ||
      !(match[2] === 'id' ? ident : length).test(value)
    )
      throw Error(file + ':' + (i + 1) + ' · Expected ' + match[2] + ' for ' + name)
    params.set(name, value)
  }
  for (const name of Object.keys(provided))
    if (!params.has(name)) throw Error(file + ' · Unknown parameter ' + name)
  return params
}
function argumentsFor(text: string | undefined, at: string) {
  const values = new Map<string, string>()
  if (text !== undefined)
    for (const arg of text.split(',')) {
      const pair = /^\s*([A-Za-z][A-Za-z0-9_]*)\s*=\s*(.+?)\s*$/.exec(arg)
      if (!pair || values.has(pair[1]!)) throw Error(at + ' · Invalid or duplicate import argument')
      values.set(pair[1]!, pair[2]!)
    }
  return Object.fromEntries(values)
}
const path = /^[A-Za-z0-9_][A-Za-z0-9_. -]*\.arq$/i
/** Expand only explicitly supplied sibling files. No filesystem/network evaluation. */
export function assembleProject({ entry, files }: ProjectFiles) {
  return resolveProject(entry, (file) => (Object.hasOwn(files, file) ? files[file] : undefined))
}
export function resolveProject(entry: string, read: (file: string) => string | undefined) {
  const lines: string[] = [],
    locations: { file: string; line: number }[] = [],
    dependencies = new Set<string>()
  const bytes = new TextEncoder()
  const imports: ImportLink[] = []
  let size = 0,
    expanded = 0
  function expand(file: string, parents: string[], args: Record<string, string>) {
    if (!path.test(file)) throw Error('Missing or invalid local .arq file · ' + file)
    if (parents.includes(file)) throw Error('Circular import · ' + [...parents, file].join(' → '))
    if (parents.length >= 24) throw Error('Maximum import depth is 24')
    if (file !== entry) dependencies.add(file)
    const input = read(file)
    if (typeof input !== 'string') throw Error('Missing local .arq file · ' + file)
    size += bytes.encode(input).length
    if (size > 262144) throw Error('Maximum project size is 256 KiB')
    const params = bindings(input, args, file)
    for (const [i, raw] of input.split(/\r?\n/).entries()) {
      const at = file + ':' + (i + 1)
      if (/^\s*\/\/\s*@param\b/.test(raw)) continue
      // Only replace complete dollar tokens in code, never comments, paths or strings.
      let budget = 262144
      const text = raw.replace(
        /"[^"]*"|\/\/.*|\$[A-Za-z][A-Za-z0-9_]*/g,
        (token, index: number) => {
          if (token[0] !== '$') return token
          const value = params.get(token.slice(1))
          if (!value || /[A-Za-z0-9_.]/.test(raw[index - 1] ?? ''))
            throw Error(at + ' · Invalid parameter ' + token)
          budget -= value.length
          if (budget < 0) throw Error('Expanded source exceeds 256 KiB')
          return value
        },
      )
      const match =
        /^\s*import\s+"(?:\.\/)?([^"]+)"(?:\s+with\s*\(([^()]*)\))?\s*(?:\/\/.*)?$/.exec(text)
      if (match) {
        const supplied = argumentsFor(match[2], at)
        imports.push({ from: file, to: match[1]!, line: i + 1, args: supplied })
        if (imports.length > 1024) throw Error('Maximum 1024 imports')
        expand(match[1]!, [...parents, file], supplied)
        continue
      }
      if (/^\s*import\b/.test(text))
        throw Error(at + ' · Expected import "file.arq" on its own line')
      expanded += bytes.encode(text).length + (lines.length ? 1 : 0)
      if (expanded > 262144) throw Error('Expanded source exceeds 256 KiB')
      lines.push(text)
      locations.push({ file, line: i + 1 })
    }
  }
  expand(entry, [], {})
  const source = lines.join('\n')
  if (bytes.encode(source).length > 262144) throw Error('Expanded source exceeds 256 KiB')
  return { source, locations, imports, dependencies: [...dependencies] }
}
export function compileProject(project: ProjectFiles, compile: (s: string) => Result) {
  const assembled = assembleProject(project)
  const result = compile(assembled.source)
  const diagnostics = result.diagnostics.map((d) => ({
    ...d,
    location: assembled.locations[d.line - 1] ?? { file: project.entry, line: 1 },
  }))
  return { ...assembled, result, diagnostics }
}
