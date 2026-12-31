// Offline review of one width change. No project, connector or LegUp writes.
import { readFileSync } from 'node:fs'
import { reviewChanges, revision } from '../dist/sdk/index.js'

const [file, target, width] = process.argv.slice(2)
if (!file || !target || !(Number(width) > 0) || !Number.isFinite(Number(width)))
  throw Error('Use node tools/opening-impact.mjs project.arq Floor.Opening width_m')
const source = readFileSync(file, 'utf8')
const base = await revision(source)
const result = await reviewChanges(source, {
  revision: base,
  operations: [{ target, kind: 'opening', changes: { width: Number(width) } }],
})
if (!result.success) throw Error(JSON.stringify(result.diagnostics))
const change = result.changed.find((c) => c.kind === 'opening' && c.target === target)
if (!change?.before || !change.after) throw Error('No opening width change')
const { before, after } = change
const host = target.split('.')[0] + '.' + before.host
const wall = result.changed.find((c) => c.kind === 'wall' && c.target === host)
if (
  !wall?.before ||
  !wall.after ||
  before.host !== after.host ||
  before.height !== after.height ||
  before.offset !== after.offset ||
  before.sill !== after.sill
)
  throw Error('Cannot isolate this change on the original host')
const round = (v) => Number(v.toFixed(6))
const proposal = await revision(result.source)
const checks = [
  ['Arquitetura', 'Confirmar a composição do alçado e a posição das ombreiras'],
  ['Estruturas', 'Rever verga e apoios para a nova largura'],
  ['Interiores', 'Confirmar mobiliário e circulação junto ao vão'],
  ['Eletricidade', 'Verificar interruptores e tomadas na faixa alterada'],
  ['Caixilharia', 'Confirmar caixa de estore e proteção solar aplicáveis'],
  ['Térmica', 'Rever ligações e continuidade do isolamento'],
  ['Orçamentação', 'Pedir cotação para a nova caixilharia e vidro'],
  ['Documentação', 'Identificar plantas, cortes, alçados e mapas dependentes'],
  ['Apresentação', 'Comparar vistas com a mesma câmara'],
]
console.log(
  JSON.stringify(
    {
      status: 'draft',
      base,
      proposal,
      target,
      host,
      sides: wall.after.sides,
      measured: {
        beforeWidthM: before.width,
        afterWidthM: after.width,
        heightM: after.height,
        widthDeltaM: round(after.width - before.width),
        openingAreaDeltaM2: round((after.width - before.width) * after.height),
        hostNetAreaDeltaM2: round(wall.after.netArea - wall.before.netArea),
      },
      changed: result.changed.map((c) => c.target),
      reviewPrompts: checks.map(([ownerRole, action]) => ({
        ownerRole,
        action,
        location: target,
        status: 'unverified',
        evidence: null,
      })),
      decision: { status: 'pending', reviewer: null, legUpId: null },
      candidate: result.source,
    },
    null,
    2,
  ),
)
