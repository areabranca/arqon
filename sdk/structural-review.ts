import { connections, footings } from './supports.js'
import { revision } from './review.js'
import type { Result } from './model.js'

type RecordRow = { id: string; kind: string; value: unknown }
function snapshot(source: string, compile: (s: string) => Result) {
  const r = compile(source)
  if (!r.success) throw Error(r.diagnostics[0]?.message ?? 'Projeto inválido.')
  const model = r.model
  const support = connections(model, footings(source))
  const rows = new Map<string, RecordRow>()
  function add(id: string, kind: string, value: unknown) {
    const key = kind + '|' + id
    if (rows.has(key)) throw Error('Identificação ambígua · ' + id)
    rows.set(key, { id, kind, value })
  }
  for (const floor of model.floors) {
    const prefix = floor.name + '.'
    const { elevation, height, slab, extraSlabs, roofThickness, construction, envelope } = floor
    add(floor.name, 'Piso, lajes e cobertura', {
      elevation,
      height,
      slab,
      extraSlabs,
      roofThickness,
      construction,
      envelope,
      rooms: floor.rooms.filter((r) => r.kind === 'room').map((r) => [r.name, r.boundary]),
      stair: floor.stair,
    })
    for (const w of floor.walls) {
      const { from, to, thickness, height, assembly, baseOffset } = w
      add(prefix + w.id, 'Parede', { from, to, thickness, height, assembly, baseOffset, elevation })
      for (const o of w.openings)
        add(prefix + o.id, 'Vão', {
          host: prefix + w.id,
          kind: o.kind,
          offset: o.offset,
          sill: o.sill,
          width: o.width,
          height: o.height,
        })
    }
    for (const m of floor.members ?? [])
      if (m.kind === 'column' || m.kind === 'beam') {
        add(prefix + m.id, m.kind === 'column' ? 'Pilar' : 'Viga', {
          x: m.x,
          y: m.y,
          z: elevation + m.elevation,
          width: m.width,
          height: m.height,
          depth: m.depth,
          material: m.materialId,
        })
      }
  }
  for (const pad of support.members)
    if (pad.kind === 'footing') add(pad.id, 'Sapata de estudo', pad)
  // Group by contact face, not by the support ID: a support can disappear or be replaced.
  for (const b of support.bearings) {
    const face = { base: 'Base', top: 'Topo', start: 'Início da viga', end: 'Fim da viga' }[b.face]
    const { area, offsetMm } = b.direct
    add(b.id.replace('/', '.'), 'Contacto · ' + face, {
      z: b.z,
      directM2: area,
      offsetMm,
      projectedM2: b.projected.area,
      projectedOffsetMm: b.projected.offsetMm,
      supports: b.supports
        .map((s) => ({ id: s.id, via: s.via }))
        .sort((a, b) => a.id.localeCompare(b.id)),
    })
  }
  for (const p of support.points) add(p.id.replace('/', '.'), 'Sondagem · ' + p.end, p)
  return { building: model.building, rows, skipped: support.skipped }
}

export async function compareStructure(
  before: string,
  after: string,
  compile: (s: string) => Result,
) {
  const base = snapshot(before, compile),
    next = snapshot(after, compile)
  if (base.building !== next.building)
    throw Error('Os nomes dos edifícios não coincidem. Confirme a revisão de referência.')
  const differences = []
  for (const key of new Set([...base.rows.keys(), ...next.rows.keys()])) {
    const a = base.rows.get(key),
      b = next.rows.get(key)
    if (JSON.stringify(a) === JSON.stringify(b)) continue
    const { id, kind } = (a ?? b)!
    differences.push({
      id,
      kind,
      change: !a ? 'Adicionado' : !b ? 'Removido' : 'Alterado',
      before: a?.value ?? null,
      after: b?.value ?? null,
    })
  }
  return {
    building: base.building,
    baseRevision: await revision(before),
    candidateRevision: await revision(after),
    units: 'm, m², offsetMm em mm',
    differences,
    skipped: { before: base.skipped, after: next.skipped },
    scope:
      'Triagem geométrica parcial. Confirmar identidade, revisão, referencial, cargas e ligações com o engenheiro de estruturas. Sem cálculo de estabilidade.',
    professionalReviewRequired: true as const,
  }
}
