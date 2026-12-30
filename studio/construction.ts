import { systems, swatches, type System } from '../sdk/facade.js'
import type { Model, Result } from '../sdk/model.js'

export const palette = { ...swatches, EPDM: '#244e78', CorkBoard: '#bb9059' }
export type Layer = { material: string; mm: number; project?: boolean }
export type Scope = { floor?: string; wall?: string }
export const recipe = (system: System): Layer[] =>
  systems[system].map(([material, mm]) => ({ material, mm }))
export function configuration(
  source: string,
  m: Model,
  scope: Scope,
  layers: Layer[],
  compile: (s: string) => Result,
) {
  if (
    !layers.length ||
    layers.length > 32 ||
    layers.some((l) => !Number.isInteger(l.mm) || l.mm <= 0 || l.mm > 5000)
  )
    throw Error('Use 1–32 layers with positive whole millimetres (max. 5000).')
  const tokens = [...source.matchAll(/\/\/[^\n]*|"[^"\n]*"|[A-Za-z_][\w-]*|[{}]|[^\s]/g)].filter(
    (t) => !t[0].startsWith('//'),
  )
  const word = (i: number) => tokens[i]?.[0]
  const start = (i: number) => tokens[i]!.index!
  const end = (i: number) => start(i) + word(i)!.length
  const stack: number[] = [],
    close = new Map<number, number>(),
    depth: number[] = []
  tokens.forEach(([s], i) => {
    if (s === '}') close.set(stack.pop()!, i)
    depth[i] = stack.length
    if (s === '{') stack.push(i)
  })
  const indices = tokens.map((_, i) => i)
  const floors = indices.filter((i) => depth[i] === 1 && word(i) === 'floor' && word(i + 2) === '{')
  const taken = new Set(tokens.map((t) => t[0]))
  let prefix = 'Arq'
  while ([...Object.keys(palette), 'Envelope'].some((k) => taken.has(prefix + k))) prefix += 'X'
  const edits: { a: number; b: number; text: string }[] = []
  function insert(i: number, text: string) {
    edits.push({ a: start(i), b: start(i), text })
  }
  const materialNames = new Map<string, string>()
  const resolved = layers.map((l) => {
    if (l.project) {
      if (!m.materials.some((q) => q.id === l.material))
        throw Error('Missing project material ' + l.material)
      return l.material
    }
    if (!Object.hasOwn(palette, l.material)) throw Error('Unknown material')
    materialNames.set(l.material, prefix + l.material)
    return prefix + l.material
  })
  const same = m.assemblies.find(
    (a) =>
      a.layers.length === layers.length &&
      a.layers.every((v, i) => {
        const l = layers[i]!
        return (
          (l.project
            ? v.material === l.material
            : /^ArqX*/.test(v.material) && v.material.replace(/^ArqX*/, '') === l.material) &&
          Math.abs(v.thickness * 1000 - l.mm) < 1e-6
        )
      }),
  )
  const id = same?.id ?? prefix + 'Envelope'
  if (!same) {
    const at = indices.find(
      (i) =>
        depth[i] === 1 &&
        ['assembly', 'component', 'installation', 'floor'].includes(word(i)!) &&
        word(i + 2) === '{',
    )
    if (at === undefined) throw Error('No editable building')
    const lines = [...materialNames].map(
      ([key, name]) =>
        'material ' + name + ' { color "' + palette[key as keyof typeof palette] + '" }',
    )
    const standard = Object.values(systems).some(
      (s) =>
        s.length === layers.length &&
        s.every(
          ([k, n], i) => !layers[i]!.project && layers[i]!.material === k && layers[i]!.mm === n,
        ),
    )
    for (const [key, name] of materialNames)
      if (key === 'CorkBoard' || (key === 'FacadeEPS' && !standard))
        lines.push('// @insulation ' + name)
    lines.push(
      'assembly ' +
        id +
        ' { layers { ' +
        resolved.map((v, i) => v + ' ' + layers[i]!.mm + ' mm').join(' ') +
        ' } }',
    )
    insert(at, lines.join('\n  ') + '\n  ')
  }
  const targets: string[] = []
  let wallName = scope.wall
  for (const i of floors) {
    const name = word(i + 1)!
    if (scope.floor && scope.floor !== name) continue
    const f = m.floors.find((q) => q.name === name)
    if (!f) continue
    const body = indices.filter((j) => j > i + 2 && j < close.get(i + 2)! && depth[j] === 2)
    if (!scope.wall) {
      if (f.construction) continue
      const j = body.find((j) =>
        ['room', 'terrace', 'pool', 'instance', 'exterior', 'interior'].includes(word(j)!),
      )
      if (j === undefined) continue
      if (word(j) === 'exterior') edits.push({ a: start(j + 1), b: end(j + 1), text: id })
      else insert(j, 'exterior ' + id + '\n    ')
    } else {
      const w = f.walls.find((v) => v.id === scope.wall)
      if (!w) throw Error('Wall no longer exists')
      const j = body.find((k) => word(k) === 'wall' && word(k + 1) === w.id && word(k + 2) === '{')
      if (j !== undefined) {
        const last = close.get(j + 2)!
        const property = indices.find(
          (k) =>
            k > j + 2 &&
            k < last &&
            depth[k] === 3 &&
            ['assembly', 'thickness', 'ifc'].includes(word(k)!),
        )
        if (property === undefined || word(property) === 'ifc')
          insert(property ?? last, ' assembly ' + id + ' ')
        else if (word(property) === 'assembly')
          edits.push({ a: start(property + 1), b: end(property + 1), text: id })
        else {
          const lastValue =
            indices.find((k) => k > property && k < last && word(k) === 'ifc') ?? last
          if (source.slice(start(property), start(lastValue)).includes('//'))
            throw Error('Edit commented thickness in source')
          edits.push({ a: start(property), b: start(lastValue), text: 'assembly ' + id + ' ' })
        }
      } else {
        const [room, edge] = (w.sides[0] ?? '').split('.')
        const r = f.rooms.find((q) => q.name === room)
        if (!r || !edge || !['north', 'south', 'east', 'west'].includes(edge))
          throw Error('Name this wall in source first')
        const offset = Math.floor(((w.start + w.end) / 2 - (w.alongX ? r.x : r.y)) * 1000)
        const at =
          body.find(
            (k) =>
              ['wall', 'door', 'window', 'sill', 'shutter', 'stair', 'member', 'form'].includes(
                word(k)!,
              ) && word(k + 2) === '{',
          ) ?? close.get(i + 2)!
        wallName = 'ArqWall'
        while (taken.has(wallName)) wallName += 'X'
        insert(
          at,
          'wall ' +
            wallName +
            ' { side ' +
            room +
            ' ' +
            edge +
            ' at ' +
            offset +
            ' mm assembly ' +
            id +
            ' }\n    ',
        )
      }
    }
    targets.push(name)
  }
  if (!targets.length) throw Error('No compatible floor. Select an individual wall.')
  let next = source
  for (const { a, b, text } of edits.sort((a, b) => b.a - a.a))
    next = next.slice(0, a) + text + next.slice(b)
  const checked = compile(next)
  if (!checked.success) throw Error(checked.diagnostics[0]?.message)
  if (
    scope.wall &&
    !checked.model.floors
      .find((f) => f.name === scope.floor)
      ?.walls.some((w) => w.id === wallName && w.assembly === id)
  )
    throw Error('Could not resolve wall')
  return { next, id, targets, wallName }
}
