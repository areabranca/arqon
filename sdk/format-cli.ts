#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { formatArq } from './format.js'
try {
  const [path, flag, ...rest] = process.argv.slice(2)
  if (!path?.endsWith('.arq') || rest.length || (flag !== undefined && flag !== '--check'))
    throw Error('Usage: arqon-format file.arq [--check]')
  const bytes = readFileSync(path)
  if (bytes.length > 262144) throw Error('Maximum source size is 256 KiB')
  const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  const output = formatArq(source)
  if (flag) {
    if (source !== output) {
      console.error(path + ' needs formatting')
      process.exitCode = 1
    }
  } else process.stdout.write(output)
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e))
  process.exitCode = 2
}
