#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises'
import { compile, exportIFC } from './index.js'

async function run() {
  const [input, output, ...extra] = process.argv.slice(2)
  if (!input?.endsWith('.arq') || !output?.endsWith('.ifc') || extra.length)
    throw Error('Usage: arqon-ifc project.arq output.ifc')
  const result = compile(await readFile(input, 'utf8'))
  if (!result.success)
    throw Error(
      result.diagnostics.map((d) => d.code + ' · Line ' + d.line + ' · ' + d.message).join('\n'),
    )
  const step = await exportIFC(result.model)
  await writeFile(output, step, { flag: 'wx' })
  console.log('IFC4 exported to ' + output)
}
run().catch((e: Error) => {
  console.error(e.message)
  process.exitCode = 1
})
