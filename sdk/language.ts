import { versions } from './contracts.js'
import type { Diagnostic, Result } from './model.js'
import { readParcel, planning } from './planning.js'
import { readSurvey } from './survey.js'
import {readMunicipal} from './municipal.js'
import {readLicensing} from './licensing.js'
import { readPT } from './portugal.js'
import { fieldReview } from './field-review.js'
import { revision } from './review.js'
type Compiler = (s: string) => Result
const hints: Record<string, string> = {
  L001: 'Use // @arqon 1 on a separate line. Check the original edition before editing.',
  L002: 'Keep a single language declaration.',
  L003: 'Reduce the UTF-8 source to 262,144 bytes or less.',
  A001: 'Check statement order and matching braces.',
  A002: 'Start names with an ASCII letter. Use letters, digits and underscores.',
  A004: 'Use a length such as 3 m, 30 cm or 150 mm.',
  A005: 'Use whole millimetres and stay within 100 km.',
  A008: 'Move or resize one of the overlapping spaces.',
  A011: 'Declare the referenced space earlier on the same floor.',
  E004: 'Add like dimensions. Multiply a length by a scalar.',
  E005: 'Check that the denominator is nonzero.',
  F002: 'Use the immediately preceding floor name after above.',
  M011: 'Declare the material before the building floors.',
  N001: 'Check the system name. Ducts carry air or cables, pipes carry cables and the other systems.',
  N002: 'Use a drop such as fall 40 mm south, along the pipe direction.',
  N003: 'Name a pipe, box or point on this floor, or Floor.Element on the floor directly below.',
  N004: 'Move the pipe end onto the connected element. Check x, y and elevation.',
  N005: 'Connect matching systems. Only grey water may join black water.',
  N006: 'Use chamber, junction, panel, meter or equipment.',
  N007: 'Check the point type and its systems. For example, a light uses electric or knx and a basin uses water and drainage.',
  N008: 'Name a box of type panel that carries the system of this point, such as circuit Lights from Panel.',
  N009: 'Switches, sensors and detectors can control lights, sockets, actuators, valves, sirens and heating or cooling equipment.',
  M014: 'Use tile (300 mm, 600 mm) for the piece size and waste 10 for ten percent.',
  T004: 'Name an indoor room and its sides, such as side [north, east]. Polygon rooms use edge1, edge2.',
  T005: 'Keep base plus height within the storey height.',
  T006: 'Separate the finishes using offset and width or base and height.',
  T007: 'Measure from the left of the finished interior elevation. Use a positive width or omit it to reach the right edge.',
  U001: 'Give a positive size. Use along x or along y when the screen is square.',
  U002: 'Fit a whole number of slats and gaps into the run. Keep slat, gap and depth valid.',
  U003: 'Keep base plus height within the storey height.',
  U004: 'Split the screen, or use fewer than 257 slats.',
  K001: 'Name a window or door on this floor. Each one takes a single sill.',
  K002: 'Use a positive thickness. Only doors and openings at floor level accept raise.',
  K003: 'Leave masonry below the opening for the thickness, and beside it for the ears.',
  K004: 'Leave out overhang and inside when the opening is between two rooms.',
  V001: 'Name a window or door on this floor. Each one takes a single shutter.',
  V002: 'Use roller, venetian, screen or blind, and mount wall, inside or outside. Closed goes from 0 to 100.',
  V003: 'Lower the opening or use a smaller box. A box in the wall must stay below the top of the wall.',
  V004: 'Shutters need one indoor side. Use mount wall with a box no deeper than the wall between two rooms.',
  R001: 'Give each system or circuit one installation rule. Name circuits that points already use.',
  R002: 'Use route ceiling or route floor, a positive diameter and 1 to 64 wires after a cable. Ratings use mm2, A and mA.',
  R003: 'Price tubes and cables in EUR/m, or leave them without a price.',
  M012: 'Use EUR/m2 or EUR/m3 for surfaces and layers. EUR/m is for tubes and cables.',
  T001: 'Name an indoor room on this floor and keep the ceiling inside its outline.',
  T002: 'Lower the ceiling or make it thinner. Its top must stay within the storey height.',
  T003: 'Give each suspended ceiling its own area. Use at and size, or boundary.',
  H001: 'Name an indoor room and keep the heated zone inside it. A polygon room needs at and size.',
  H002: 'Check spacing, margin and zone size. The pipes must lie below the finished floor, such as elevation -60 mm.',
  H003: 'Give each loop its own zone and keep it clear of stairwells.',
  H004: 'Declare a point of type manifold with heating_flow and heating_return on this floor.',
  P073: 'Check the pad boundary, slope percentages, edge indices, survey coverage and overlap with other grading zones.',
  P065: 'Check the physical ID, floor, site edge, host order, dimensions and zero-based indices.',
  P066: 'Check the catchment, pipe direction, node identifiers, host, clearance and shaft dimensions.',
  F004: 'Allow room for the slab below the next finished floor.',
}
export function diagnosticHint(code: string) {
  return hints[code] ?? 'Check the grammar and references near this line.'
}
const marker = /^[^\S\n]*\/\/[^\S\n]*@arqon(?=\s|$)/m
const journal = /^[ \t]*\/\/[ \t]*@fieldReview\b/m
type Finding = Diagnostic & { hint: string }
export async function inspectSource(source: string, compile: Compiler) {
  const bytes = new TextEncoder().encode(source).length
  const diagnostics: Finding[] = []
  const add = (d: Diagnostic, hint = diagnosticHint(d.code)) => diagnostics.push({ ...d, hint })
  const result = bytes <= versions.maxBytes ? compile(source) : undefined
  if (!result) add({ code: 'L003', line: 1, message: 'Maximum source size is 256 KiB' })
  else if (!result.success) for (const d of result.diagnostics) add(d)
  else {
    const tags = ['parcel', 'survey', 'pdm', 'pt', 'licensing', 'fieldReview'] as const
    const lines = source.split('\n')
    const checks = { parcel: readParcel, survey: readSurvey, pdm: readMunicipal, pt: readPT, licensing:readLicensing, fieldReview }
    const declared = tags
      .map((tag) => ({
        tag,
        line: lines.findIndex((s) => new RegExp('^[ \\t]*//[ \\t]*@' + tag + '\\b').test(s)) + 1,
      }))
      .filter((t) => t.line)
    for (const { tag, line } of declared) {
      try {
        await checks[tag](source)
      } catch (err) {
        const message = String(err instanceof Error ? err.message : err)
        const at = tag === 'pt' ? Number(/^PT line (\d+)/.exec(message)?.[1]) || line : line
        add(
          { line: at, code: 'L010', message: '@' + tag + ' · ' + message },
          'Check the declaration JSON, required fields and evidence references.',
        )
      }
    }
    const site = declared.find((t) => t.tag !== 'pt' && t.tag !== 'licensing')
    if (site && !diagnostics.length) {
      try {
        planning(source, result.model)
      } catch (e) {
        add(
          { line: site.line, code: 'L011', message: String(e) },
          'Check parcel, zoning and survey dependencies.',
        )
      }
    }
  }
  return {
    valid: diagnostics.length === 0,
    contracts: versions,
    declared: marker.test(source),
    hasReview: journal.test(source),
    bytes,
    revision: await revision(source),
    diagnostics,
  }
}
export async function pinEdition(source: string, compile: Compiler) {
  const report = await inspectSource(source, compile)
  if (!report.valid) throw Error(report.diagnostics[0]?.message ?? 'Invalid source')
  if (report.declared) return source
  if (report.hasReview)
    throw Error('Pinning changes the review basis. Keep this reviewed project unmarked.')
  const next = '// @arqon 1' + (source.includes('\r\n') ? '\r\n' : '\n') + source
  if (new TextEncoder().encode(next).length > versions.maxBytes)
    throw Error('No room for edition marker within 256 KiB.')
  const before = compile(source),
    after = compile(next)
  if (
    !before.success ||
    !after.success ||
    JSON.stringify(before.model) !== JSON.stringify(after.model)
  )
    throw Error('Migration changed the compiled model.')
  return next
}
