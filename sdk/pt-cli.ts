#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { compile } from './index.js'
import { portugalReport } from './portugal.js'

async function run() {
  const [path, ...rest] = process.argv.slice(2)
  if (!path?.endsWith('.arq') || rest.length) throw Error('Usage: arqon-pt project.arq')
  const report = await portugalReport(await readFile(path, 'utf8'), compile)
  console.log(JSON.stringify(report, null, 2))
}
run().catch((e: Error) => {
  console.error(e.message)
  process.exitCode = 1
})
