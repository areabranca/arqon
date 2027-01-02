import { lstat, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

// Only the opt-in local Codex server reads this office-managed list. Never take
// a path from the browser, a project, its imports or the current directory.
export async function designCriteria(): Promise<string[]> {
  const file = join(
    homedir(),
    '.agents',
    'skills',
    'areabranca-arqon',
    'references',
    'criterios-de-projeto.md',
  )
  const invalid = 'Reveja os critérios da Areabranca em criterios-de-projeto.md.'
  let doc: string
  try {
    const info = await lstat(file)
    if (!info.isFile() || info.size > 64 * 1024) throw Error()
    doc = await readFile(file, 'utf8')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw Error(invalid)
  }
  const parts = doc.split(/^[ \t]*<!-- (\/?arqon:criterios) -->[ \t]*$/m)
  if (parts.length !== 5 || parts[1] !== 'arqon:criterios' || parts[3] !== '/arqon:criterios')
    throw Error(invalid + ' Confirme os marcadores da lista ativa.')
  const lines = parts[2]!
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
  const ids = new Set<string>()
  return lines.map((line) => {
    const match = /^- \*\*([A-Z]+-\d+)\*\*\s+(\S.*)$/.exec(line)
    if (!match) throw Error(invalid + ' Use uma linha por critério, como «- **ABC-01** Texto».')
    const id = match[1]!
    if (ids.has(id)) throw Error(invalid + ' Código repetido ' + id + '.')
    ids.add(id)
    return id + ' ' + match[2]
  })
}
