import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const version = JSON.parse(readFileSync('package.json', 'utf8')).version
const roadmap = readFileSync('ROADMAP.md', 'utf8').split('\n')
const summary = roadmap
  .find((line) => line.startsWith('| ' + version + ' |'))
  ?.split('|')[2]
  ?.trim()
if (!summary) throw Error('Missing ROADMAP entry for ' + version)
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const prior = git('tag', '--merged', 'HEAD', '--sort=-version:refname', '--list', 'v*')
  .split('\n')
  .find((tag) => /^v\d+\.\d+\.\d+(?:-rc\.\d+(?:\.\d+){0,2})?$/.test(tag) && tag !== 'v' + version)
const log = git('log', '--no-merges', '--format=- %h %s', ...(prior ? [prior + '..HEAD'] : ['-10']))
console.log(
  [
    '# @areabranca/arqon ' + version,
    summary,
    'npm channel `rc`. Approve core first, then stage the matching viewer and verify both public downloads.',
    prior ? '## Changes since ' + prior : '## Recent base commits',
    log,
  ].join('\n\n'),
)
