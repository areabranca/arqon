import type { Result } from './model.js'

export interface ProjectFiles {
  entry: string
  files: Record<string, string>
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
  let size = 0
  function expand(file: string, parents: string[]) {
    if (!path.test(file)) throw Error('Missing or invalid local .arq file · ' + file)
    if (parents.includes(file)) throw Error('Circular import · ' + [...parents, file].join(' → '))
    if (parents.length >= 24) throw Error('Maximum import depth is 24')
    if (file !== entry) dependencies.add(file)
    const input = read(file)
    if (typeof input !== 'string') throw Error('Missing local .arq file · ' + file)
    size += bytes.encode(input).length
    if (size > 65536) throw Error('Maximum project size is 64 KiB')
    for (const [i, text] of input.split(/\r?\n/).entries()) {
      const match = /^\s*import\s+"(?:\.\/)?([^"]+)"\s*(?:\/\/.*)?$/.exec(text)
      if (match) {
        expand(match[1]!, [...parents, file])
        continue
      }
      if (/^\s*import\b/.test(text))
        throw Error(file + ':' + (i + 1) + ' · Expected import "file.arq" on its own line')
      lines.push(text)
      locations.push({ file, line: i + 1 })
    }
  }
  expand(entry, [])
  const source = lines.join('\n')
  if (bytes.encode(source).length > 65536) throw Error('Expanded source exceeds 64 KiB')
  return { source, locations, dependencies: [...dependencies] }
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
