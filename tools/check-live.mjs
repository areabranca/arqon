import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import assert from 'node:assert/strict'
const [wall, slab, anchor, prop] = [1, 2, 3, 4].map(
  (n) => n + '2345678-1234-1234-1234-123456789abc',
)
let ids = [wall, slab],
  height = 2500,
  broken = '',
  x = 1
const server = createServer(async (req, res) => {
  let raw = ''
  for await (const part of req) raw += part
  const { command, parameters: p } = JSON.parse(raw)
  let result
  switch (command) {
    case 'API.GetSelectedElements':
      result = { elements: ids.map((guid) => ({ elementId: { guid } })) }
      break
    case 'API.GetTypesOfElements':
      assert(p.elements.some((e) => e.elementId.guid === anchor))
      result = {
        typesOfElements: p.elements.map(({ elementId }) =>
          broken === 'anchor' && elementId.guid === anchor
            ? { error: {} }
            : {
                typeOfElement: {
                  elementId,
                  elementType: elementId.guid === slab ? 'Slab' : 'Wall',
                },
              },
        ),
      }
      break
    case 'API.Get3DBoundingBoxes':
      result = {
        boundingBoxes3D: p.elements.map((_, i) => ({
          boundingBox3D: { xMin: i ? x : 0, xMax: i ? 4 : 2, yMin: 0, yMax: 1, zMin: 0, zMax: 2 },
        })),
      }
      if (broken === 'box') result.boundingBoxes3D.pop()
      if (broken === 'swap') ids = [slab]
      break
    case 'API.GetPropertyValuesOfElements':
      assert.deepEqual(p.properties, [{ propertyId: { guid: prop } }])
      result = {
        propertyValuesForElements: p.elements.map(() => ({
          propertyValues: [{ propertyValue: { status: 'normal', type: 'string', value: 'Brick' } }],
        })),
      }
      break
    case 'API.ExecuteAddOnCommand':
      assert.deepEqual(p, {
        addOnCommandId: { commandNamespace: 'Arqon', commandName: 'SelectedWalls' },
        addOnCommandParameters: {},
      })
      result = {
        addOnCommandResponse: {
          snapshot: JSON.stringify({
            application: 'Archicad',
            building: 'Selection',
            unit: 'mm',
            version: 1,
            elements: [
              {
                externalId: broken === 'guid' ? slab : wall,
                id: 'W' + wall.replaceAll('-', '_'),
                floor: 'Active',
                kind: 'wall',
                floorHeight: 3000,
                elevation: 0,
                min: [0, 0, 0],
                max: [4000, 200, height],
              },
            ],
          }),
        },
      }
      break
    default:
      assert.fail(command)
  }
  res.end(JSON.stringify({ succeeded: true, result }))
})
server.listen(19742, '127.0.0.1')
await once(server, 'listening')
const child = spawn(
  process.execPath,
  ['dist/archicad/mcp.mjs', '19742', '--anchor=' + anchor, '--property=' + prop],
  { stdio: ['pipe', 'pipe', 'inherit'] },
)
const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
let seq = 0
function send(method, params, id) {
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
}
async function call(name, args = {}, failure = false) {
  send('tools/call', { name: 'archicad_' + name, arguments: args }, ++seq)
  const m = JSON.parse((await lines.next()).value)
  assert.equal(m.id, seq)
  assert.equal(Boolean(m.result?.isError || m.error), failure, JSON.stringify(m))
  if (!failure) return JSON.parse(m.result.content[0].text)
}
try {
  const { revision, elements } = await call('inspect')
  assert.equal(elements[0].properties[prop].value, 'Brick')
  assert.equal((await call('clashes', { revision })).count, 1)
  x = 2
  await call('clashes', { revision }, true)
  const delta = await call('inspect', { since: revision })
  assert.deepEqual(delta.delta.changed, [slab])
  assert.equal(delta.elements.length, 1)
  assert.equal((await call('clashes', { revision: delta.revision })).count, 0)
  await call('inspect', { since: revision }, true)
  await call('bridge', {}, true)
  for (broken of ['anchor', 'box', 'swap']) await call('inspect', {}, true)
  ids = [wall]
  broken = 'guid'
  await call('bridge', {}, true)
  broken = ''
  assert.deepEqual((await call('inspect', { since: delta.revision })).delta.noLongerSelected, [
    slab,
  ])
  const { wallRevision, arq, snapshot } = await call('bridge')
  assert.match(arq, /building Selection/)
  const propose = (heightMm) => ({ wallRevision, heightMm })
  for (const h of [0, 2500, 3100, 1.5]) await call('propose_height', propose(h), true)
  const preview = await call('propose_height', propose(2700))
  assert.equal(preview.applied, false)
  assert.notEqual(preview.preview, arq)
  assert.deepEqual(preview.proposal, { action: 'wallHeight.v1', before: snapshot, heightMm: 2700 })
  height = 2400
  await call('propose_height', propose(2700), true)
  send('tools/call', { name: 'archicad_inspect' }, ++seq)
  send('notifications/cancelled', { requestId: seq })
  send('ping', {}, ++seq)
  assert.equal(JSON.parse((await lines.next()).value).id, seq)
  await call('inspect')
  console.log(
    'Live Archicad simulator passed selection, changes, bounds, Bridge, proposal and cancellation',
  )
} finally {
  child.kill()
  server.close()
}
