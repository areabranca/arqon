// Nominal study layers, outside to inside. The LSF stud zone is an equivalent band.
export const systems = {
  masonry: [
    ['RenderCoat', 10],
    ['FacadeEPS', 80],
    ['ClayBlock', 200],
    ['InteriorPlaster', 15],
  ],
  lsf: [
    ['RenderCoat', 10],
    ['FacadeEPS', 60],
    ['CementBoard', 12],
    ['SteelStudZone', 150],
    ['ServiceZone', 40],
    ['GypsumBoard', 25],
  ],
  icf: [
    ['RenderCoat', 10],
    ['FacadeEPS', 80],
    ['CastCore', 150],
    ['FacadeEPS', 60],
    ['GypsumBoard', 15],
  ],
  concrete: [
    ['RenderCoat', 10],
    ['FacadeEPS', 80],
    ['ReinforcedCore', 200],
    ['InteriorPlaster', 15],
  ],
  timber: [
    ['RenderCoat', 10],
    ['FacadeEPS', 60],
    ['Sheathing', 15],
    ['TimberStudZone', 145],
    ['ServiceZone', 40],
    ['GypsumBoard', 25],
  ],
  clt: [
    ['RenderCoat', 10],
    ['FacadeEPS', 100],
    ['CrossLaminated', 120],
    ['ServiceZone', 40],
    ['GypsumBoard', 25],
  ],
} as const
export const swatches = {
  RenderCoat: '#f7f1e7',
  FacadeEPS: '#ddd9c5',
  ClayBlock: '#c27550',
  InteriorPlaster: '#f6f2e9',
  CementBoard: '#9f9e94',
  SteelStudZone: '#8098aa',
  ServiceZone: '#dac298',
  GypsumBoard: '#f3eee1',
  ReinforcedCore: '#ababab',
  TimberStudZone: '#c48f55',
  Sheathing: '#d5b081',
  CrossLaminated: '#d0a56f',
  CastCore: '#93918d',
}
export type System = keyof typeof systems
export const choices = Object.keys(systems) as System[]
export function facade(source: string, system: System) {
  if (!choices.includes(system)) throw Error('Unknown facade system')
  // Only floor declarations, never comments, strings, form assemblies or wall overrides.
  const tokens = [...source.matchAll(/\/\/[^\n]*|"[^"\n]*"|[A-Za-z_][\w-]*|[{}]|[^\s]/g)].filter(
    (m) => !m[0].startsWith('//'),
  )
  const inserts: { start: number; end: number; text: string }[] = []
  const taken = new Set(tokens.map((m) => m[0]))
  let prefix = 'Arq'
  while ([...Object.keys(swatches), 'Envelope'].some((k) => taken.has(prefix + k))) prefix += 'X'
  let depth = 0,
    floor = false,
    at = -1
  for (const [i, t] of tokens.entries()) {
    if (t[0] === '{') {
      depth++
      if (
        depth === 2 &&
        at === -1 &&
        ['assembly', 'component', 'installation', 'floor'].includes(tokens[i - 2]?.[0] ?? '')
      )
        at = tokens[i - 2]!.index!
      if (depth === 2) floor = tokens[i - 2]?.[0] === 'floor'
    } else if (t[0] === '}') depth--
    else if (depth === 2 && floor) {
      if (t[0] === 'construction') {
        floor = false
        continue
      }
      if (['interior', 'room', 'terrace', 'pool', 'instance'].includes(t[0])) {
        inserts.push({
          start: t.index!,
          end: t.index!,
          text: 'exterior ' + prefix + 'Envelope\n    ',
        })
        floor = false
        continue
      }
      if (t[0] !== 'exterior') continue
      floor = false
      const id = tokens[i + 1]
      if (!id || !/^\w/.test(id[0])) throw Error('Expected exterior assembly')
      inserts.push({ start: id.index!, end: id.index! + id[0].length, text: prefix + 'Envelope' })
    }
  }
  if (at < 0 || !inserts.length)
    throw Error('Use a room-based floor. Assign explicit walls individually.')
  const layers = systems[system]
  const materials = [...new Set(layers.map(([id]) => id))].map(
    (id) => '  material ' + prefix + id + ' { color "' + swatches[id] + '" }',
  )
  const assembly =
    '  assembly ' +
    prefix +
    'Envelope { layers { ' +
    layers.map(([id, mm]) => prefix + id + ' ' + mm + ' mm').join(' ') +
    ' } }'
  for (const edit of inserts.reverse())
    source = source.slice(0, edit.start) + edit.text + source.slice(edit.end)
  return (
    source.slice(0, at) +
    [
      '',
      '  // ' + system + ' - conceptual wall, outside to inside',
      ...materials,
      assembly,
      '',
    ].join('\n') +
    source.slice(at)
  )
}
