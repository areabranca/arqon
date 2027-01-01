// Report only directive names and locations. Never include a survey or decision payload.
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const groups = {
  native: ['skylight', 'siteWall', 'catchment'],
  physical: [
    'drainage',
    'stormwater',
    'footing',
    'masonry',
    'membrane',
    'placement',
    'return',
    'insulation',
  ],
  split: ['parcel', 'pt', 'study', 'rainfall'],
  language: ['arqon', 'param'],
  project: [
    'camera',
    'deliverable',
    'discipline',
    'fieldReview',
    'ifcReference',
    'legup',
    'pdm',
    'survey',
  ],
}
const known = new Map(
  Object.entries(groups).flatMap(([group, keys]) => keys.map((k) => [k, group])),
)
const args = process.argv.slice(2)
const files = args.length
  ? args
  : execFileSync('git', ['ls-files', '-z', '--', '*.arq'], { encoding: 'utf8' })
      .split('\0')
      .filter(Boolean)
const found = new Map([...known.keys()].map((k) => [k, []]))
for (const file of files) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/)
  for (const [i, line] of lines.entries()) {
    const key = line.match(/^\s*\/\/\s*@([\w-]+)/)?.[1]
    if (!key) continue
    if (!found.has(key)) found.set(key, [])
    found.get(key).push({ file, line: i + 1 })
  }
}
const directives = [...found].map(([key, locations]) => ({
  key,
  group: known.get(key) ?? 'unclassified',
  count: locations.length,
  locations,
}))
console.log(
  JSON.stringify(
    { files: files.length, observed: directives.filter((d) => d.count).length, directives },
    null,
    2,
  ),
)
if (directives.some((d) => d.group === 'unclassified')) process.exitCode = 1
