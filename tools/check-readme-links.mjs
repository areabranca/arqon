import { readFileSync } from 'node:fs'
import { checkReadmeLinks } from './check-readme.mjs'

for (const path of ['README.md', 'packages/viewer/README.md'])
  checkReadmeLinks(readFileSync(path, 'utf8'), path)
