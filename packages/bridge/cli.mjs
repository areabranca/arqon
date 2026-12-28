#!/usr/bin/env node
import { readFileSync, statSync } from 'node:fs'
import { alignSnapshot, syncPlan, reviewRevisions, toArq } from './dist/index.js'
function load(file) {
  const stat = statSync(file)
  if (!stat.isFile() || stat.size > 4194304) throw Error('Expected a regular JSON file up to 4 MiB')
  return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
}
try {
  const [cmd, ...args] = process.argv.slice(2)
  const help =
    'arqon-bridge normalize SNAPSHOT [FRAME] | source SNAPSHOT | review BASE LOCAL INCOMING | sync REQUEST [CHOICES]'
  if (cmd === '--help') console.log(help)
  else if (cmd === 'normalize' && [1, 2].includes(args.length))
    console.log(
      JSON.stringify(
        alignSnapshot(load(args[0]), args.length === 2 ? load(args[1]) : undefined),
        null,
        2,
      ),
    )
  else if (cmd === 'source' && args.length === 1)
    process.stdout.write(toArq(alignSnapshot(load(args[0]))).source)
  else if (cmd === 'sync' && [1, 2].includes(args.length)) {
    const report = await syncPlan(load(args[0]), args.length === 2 ? load(args[1]) : undefined)
    console.log(JSON.stringify(report, null, 2))
    if (report.issues.length) process.exitCode = 2
  } else if (cmd === 'review' && args.length === 3) {
    const report = reviewRevisions(...args.map(load))
    console.log(JSON.stringify(report, null, 2))
    if (report.issues.length) process.exitCode = 2
  } else throw Error(help)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
