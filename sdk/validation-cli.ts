#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { compile } from './index.js'
import { planningReport } from './planning.js'
import { blankAssessment, compareAssessment, comparisonHTML } from './validation.js'
async function main() {
  const [project, input, option, ...rest] = process.argv.slice(2)
  if (
    !project?.endsWith('.arq') ||
    !input ||
    rest.length ||
    (option !== undefined && (option !== '--html' || input === '--template'))
  )
    throw Error('Usage: arqon-validate-field project.arq (--template | assessment.json [--html])')
  const plan = await planningReport(await readFile(project, 'utf8'), compile)
  if (!plan.fieldReview || !plan.survey) throw Error('Survey evidence required.')
  if (input === '--template') {
    console.log(JSON.stringify(blankAssessment(plan, plan.fieldReview), null, 2))
    return
  }
  const result = await compareAssessment(
    plan,
    plan.fieldReview,
    JSON.parse(await readFile(input, 'utf8')),
  )
  console.log(option ? comparisonHTML(result) : JSON.stringify(result, null, 2))
  process.exitCode = result.differences ? 2 : result.missing ? 3 : 0
}
main().catch((e) => {
  console.error(String(e))
  process.exitCode = 1
})
