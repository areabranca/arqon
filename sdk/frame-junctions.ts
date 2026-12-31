import { placement } from './placement.js'
import { infill } from './masonry.js'
import { authored } from './return-data.js'
import type { Model } from './model.js'

type Corner = { kind: string; id: string; walls: string[]; gapMm?: number }
const mm = (v: number) => Math.round(v * 1000)
export function frameJunctions(m: Model, findings: Corner[] = []) {
  const returns = new Map((authored.get(m) ?? []).map((p) => [p.target, mm(p.thickness)]))
  const rows = []
  for (const floor of m.floors)
    for (const w of floor.walls) {
      const geometry = infill(w)
      if (!geometry) continue
      const {
        frame,
        report: { layers, spec },
      } = geometry
      const host = spec.host
      let y = 0
      const bands = layers.map((l) => {
        const start = y
        y += l.mm
        return { ...l, start, end: y }
      })
      // Cover is measured from the outside of each specified insulation band
      // to the nearest member face. Count neither interior insulation nor air.
      const faces = Object.entries(spec.faces ?? {}).map(([member, rule]) => {
        const p = floor.members!.find((p) => p.id === member)!
        const sign = /[.](north|east)$/.test(w.sides[0]!) ? -1 : 1
        const across = w.alongX ? p.y : p.x,
          depth = w.alongX ? p.depth : p.width
        const outer = mm(sign * (across - w.axis) + w.thickness / 2 + (sign < 0 ? -depth : 0))
        const band = bands[rule.layer - 1]!
        const actualMm = rule.side === 'outer' ? outer - band.start : outer + mm(depth) - band.end
        const deviationMm = actualMm - rule.offsetMm
        return {
          member,
          ...rule,
          actualMm,
          deviationMm,
          review: Math.abs(deviationMm) > rule.toleranceMm,
        }
      })
      const contacts = frame.flatMap((p) =>
        bands
          .filter((b) => b.kind === 'eps' || b.kind === 'xps')
          .map((b) => {
            const coverMm = Math.max(0, Math.min(p.y, b.end) - b.start)
            return {
              member: p.kind,
              material: b.material,
              layer: b.index + 1,
              nominalMm: b.mm,
              coverMm,
              clearanceMm:
                (spec.memberGapsMm && Object.hasOwn(spec.memberGapsMm, p.kind)
                  ? spec.memberGapsMm[p.kind]
                  : spec.clearanceMm) ?? 0,
              status: coverMm === b.mm ? 'full' : coverMm === 0 ? 'exposed' : 'partial',
            }
          }),
      )
      const openings = w.openings.map((o) => {
        const rule = spec.lintels?.[o.id],
          beam = frame.find((b) => b.kind === rule?.beam)
        const sill = floor.sills?.find((s) => s.wall === w.id && s.host === o.id)
        const edges = [
          'jamb-start',
          'jamb-end',
          'head',
          o.kind === 'door' || !o.sill ? 'threshold' : 'sill',
        ].map((name) => ({ name, mm: returns.get(host + '/' + o.id + '/' + name) ?? 0 }))
        let lintel = null
        if (rule && beam) {
          const startMm = mm(o.offset) - beam.x,
            endMm = beam.x + beam.width - mm(o.offset + o.width)
          const box = (floor.shutters ?? []).find(
            (s) => s.wall === w.id && s.host === o.id && s.mount === 'wall',
          )
          const gapMm = beam.z - mm(o.sill + o.height + (box?.boxHeight ?? 0))
          const leaves = bands
            .filter((b) => b.kind === 'brick' || b.kind === 'thermal')
            .map((b) => ({
              layer: b.index + 1,
              mm: Math.max(0, Math.min(b.end, beam.y + beam.depth) - Math.max(b.start, beam.y)),
              nominalMm: b.mm,
            }))
          const review =
            Math.min(startMm, endMm) < rule.minBearingMm ||
            gapMm > rule.maxGapMm ||
            leaves.some((l) => l.mm < l.nominalMm)
          lintel = { ...rule, recess: box?.id ?? null, startMm, endMm, gapMm, leaves, review }
        }
        return {
          id: o.id,
          placement: placement(o),
          lintel,
          edges,
          sill: sill
            ? {
                id: sill.id,
                embedded: sill.embedded,
                widthMm: mm(sill.width),
                depthMm: mm(sill.depth),
                thicknessMm: mm(sill.thickness),
                startMm: mm(o.offset - sill.offset),
                endMm: mm(sill.offset + sill.width - o.offset - o.width),
              }
            : null,
        }
      })
      const corners = findings
        .filter((a) => a.kind === 'L' && a.walls.includes(host))
        .map((a) => ({ id: a.id, gapMm: a.gapMm ?? null, authored: returns.has(a.id) }))
      rows.push({ host, contacts, openings, corners, faces })
    }
  return rows
}
