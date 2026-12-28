import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { promisify } from 'node:util'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const dir = mkdtempSync(join(tmpdir(), 'archicad pilot '))
const kit = resolve(process.argv[2] ?? 'dist/archicad')
const json = (name) => JSON.parse(readFileSync(join(kit, name), 'utf8'))
const { arqonVersion: release } = json('config.json')
const ids = ['12345678-1234-1234-1234-123456789abc', '98765432-1234-1234-1234-123456789abc']
let scenario, reads
const server = createServer(async (req, res) => {
  let raw = ''
  for await (const part of req) raw += part
  const { command, parameters } = JSON.parse(raw)
  let result
  switch (command) {
    case 'API.GetProductInfo':
      result = { version: scenario === 'host' ? 29 : 30, buildNumber: 3000, languageCode: 'INT' }
      break
    case 'API.GetSelectedElements':
      result = {
        elements: ids.slice(0, scenario === 'one' ? 1 : 2).map((guid) => ({ elementId: { guid } })),
      }
      break
    case 'API.GetTypesOfElements':
      result = {
        typesOfElements: parameters.elements.map(({ elementId }) => ({
          typeOfElement: { elementId, elementType: 'Wall' },
        })),
      }
      break
    case 'API.ExecuteAddOnCommand': {
      assert.equal(parameters.addOnCommandId.commandNamespace, 'Arqon')
      const name = parameters.addOnCommandId.commandName
      if (name === 'Status') {
        result = {
          addOnCommandResponse: {
            release: scenario === 'old' ? '0.0.0' : release,
            protocol: 1,
            archicad: 30,
            maxWalls: 32,
          },
        }
        break
      }
      assert.equal(name, 'SelectedWalls')
      reads++
      const data = json('walls.json')
      data.application = 'Archicad'
      data.building = 'Selection'
      data.elements.forEach((e, i) => {
        e.externalId = '{' + ids[i].toUpperCase() + '}'
        e.id = 'W' + i
        e.floor = 'Active'
      })
      if (scenario === 'wrong' || (scenario === 'stale' && reads > 1))
        data.elements[0].max[2] -= 100
      result = { addOnCommandResponse: { snapshot: JSON.stringify(data) } }
      break
    }
    default:
      assert.fail('Unexpected command ' + command)
  }
  res.end(
    JSON.stringify({
      succeeded: scenario !== 'missing' || command !== 'API.ExecuteAddOnCommand',
      result,
    }),
  )
})
server.listen(19741, '127.0.0.1')
await once(server, 'listening')
try {
  for (scenario of ['status', 'demo', 'one', 'host', 'missing', 'old', 'wrong', 'stale']) {
    reads = 0
    const file = join(dir, scenario + '.json')
    const run = () =>
      promisify(execFile)(
        process.execPath,
        [join(kit, 'pilot.mjs'), '19741', file, ...(scenario === 'status' ? [] : ['--demo-walls'])],
        { cwd: dir, timeout: 20000 },
      )
    const ok = ['status', 'demo'].includes(scenario)
    if (ok) await run()
    else await assert.rejects(run())
    const text = readFileSync(file, 'utf8'),
      report = JSON.parse(text)
    assert.equal(report.passed, ok)
    assert(!text.includes('12345678') && !text.includes('building Selection'))
    if (scenario === 'demo') {
      assert.equal(report.matchedWalls, 2)
      assert.equal(reads, 2)
      await assert.rejects(run(), /EEXIST/)
      assert.equal(readFileSync(file, 'utf8'), text)
    }
    if (scenario === 'status') assert.equal(reads, 0)
  }
  console.log(
    'Archicad pilot simulator passed version, missing APX, geometry, selection, stale data and report checks',
  )
} finally {
  server.close()
  rmSync(dir, { recursive: true, force: true })
}
