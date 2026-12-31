import { writeFileSync } from 'node:fs'
import { requestData } from './transport.mjs'
import { syncOpening } from './opening-sync.mjs'
const [endpoint, file, receipt, action = 'preview', revision, out, prefer, ...extra] =
  process.argv.slice(2)
try {
  const port = Number(endpoint)
  if (
    !Number.isInteger(port) ||
    port < 19723 ||
    port > 19743 ||
    !receipt ||
    extra.length ||
    (action === 'preview'
      ? revision !== undefined
      : !['to_source', 'to_archicad', 'checkpoint', 'verify', 'bind'].includes(action) ||
        !out ||
        !revision ||
        (prefer !== undefined && !['native', 'source'].includes(prefer)))
  )
    throw Error(
      'Use node sync.mjs PORT SOURCE.arq RECEIPT.json [to_source|to_archicad|checkpoint|verify|bind REVISION OUTPUT [source|native]]',
    )
  const signal = AbortSignal.timeout(12000)
  const result = await syncOpening(
    file,
    receipt,
    requestData.bind(null, port, signal),
    action,
    { revision, prefer },
    signal,
    true,
  )
  signal.throwIfAborted()
  if (action === 'preview') console.log(JSON.stringify(result, null, 2))
  else
    writeFileSync(
      out,
      typeof result === 'string' ? result : JSON.stringify(result, null, 2) + '\n',
      { flag: 'wx' },
    )
} catch (err) {
  console.error(err.message)
  process.exitCode = 1
}
