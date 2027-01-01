import { readFileSync as file } from 'node:fs'
import assert from 'node:assert/strict'
import { compile, project, exportIFC, reviewChanges, revision } from '@areabranca/arqon'
const read = (p) => file(p, 'utf8')
const samples = JSON.parse(read('examples.json'))
const guide = read('guide.md')
assert.equal(guide.split(/\n---\n/).length, 7)
assert.ok(read('public/llms.txt').includes('./guide.md'))
for (const [, id] of guide.matchAll(/\(#play\/([a-z]+)\)/g))
  assert.ok(samples.some((x) => x[0] === id))
const snippets = Array.from(guide.matchAll(/```arq\n([\s\S]*?)\n```/g), (m) => m[1])
for (const text of [...samples.map(([id]) => read('../examples/' + id + '.arq')), ...snippets]) {
  const result = compile(text)
  assert.ok(result.success, JSON.stringify(result.diagnostics))
}
const source = snippets[0]
const room = project(source)
assert.equal(room.getRoom('Ground.Studio').area, 12)
assert.equal(room.measure('floorArea').value, 12)
assert.ok((await exportIFC(compile(source).model)).includes('IFCSPACE('))
const proposal = await reviewChanges(source, {
  revision: await revision(source),
  operations: [{ kind: 'room', target: 'Ground.Studio', changes: { width: 5 } }],
})
assert.equal(proposal.quantities[0].delta, 3)
console.log(
  samples.length,
  'examples and',
  snippets.length,
  'guide snippets passed, including SDK checks',
)
