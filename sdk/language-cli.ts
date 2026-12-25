#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises'
import { checkSource, pinLanguage } from './index.js'
async function main() {
  const [path, flag, out, ...extra] = process.argv.slice(2)
  if (
    !path?.endsWith('.arq') ||
    extra.length ||
    (flag !== undefined && (flag !== '--pin' || !out?.endsWith('.arq')))
  )
    throw Error('Usage: arqon-check project.arq [--pin new.arq]')
  const bytes = await readFile(path)
  const source = new TextDecoder('utf8', { fatal: true, ignoreBOM: true }).decode(bytes)
  const report = await checkSource(source)
  if (!report.valid) process.exitCode = 2
  else if (out) {
    const pinned = await pinLanguage(source)
    await writeFile(out, pinned, { flag: 'wx' })
    console.log(
      JSON.stringify(
        {
          ...(await checkSource(pinned)),
          previousRevision: report.revision,
          changed: pinned !== source,
        },
        null,
        2,
      ),
    )
    return
  }
  console.log(JSON.stringify(report, null, 2))
}
main().catch((e) => {
  console.error(String(e))
  process.exitCode = 1
})
