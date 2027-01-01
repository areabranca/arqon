import {perimeterReview} from '../sdk/perimeter.js'
import { foundations } from '../sdk/foundations.js'
import type { Entry, Span } from './navigation.js'
import type { Model } from '../sdk/model.js'
import { crawlspaces } from '../sdk/crawlspace.js'
import { ventilation } from '../sdk/ventilation.js'
import { stormwater } from '../sdk/stormwater.js'
import { siteWalls } from '../sdk/site-walls.js'
import { skylights } from '../sdk/skylights.js'
import { catchments } from '../sdk/catchments.js'
import { drainage } from '../sdk/drainage.js'

export function nativeEntries(text: string, model: Model, spans: Span[]) {
  const rows: Entry[] = []
  const groups = new Map(spans.map((s) => [s.kind + '/' + s.name, s]))
  const children = new Map<Span, Map<string, Span>>()
  function element(parent: Span, child: string, name: string) {
    let index = children.get(parent)
    if (!index) {
      index = new Map()
      children.set(parent, index)
      const block = text
        .slice(parent.start, parent.end)
        .replace(/\/\/[^\n]*/g, (m) => ' '.repeat(m.length))
      for (const token of block.matchAll(
        /\bsplit\s+([A-Za-z][A-Za-z0-9_]*)\s+([A-Za-z][A-Za-z0-9_]*)/g,
      )) {
        for (const name of token.slice(1)) {
          const start =
            parent.start +
            token.index +
            (name === token[2] ? token[0].lastIndexOf(name) : token[0].indexOf(name, 5))
          index.set('zone/' + name, { start, end: start + name.length, kind: 'zone', name, parent })
        }
      }
      for (const token of block.matchAll(
        /\b(node|pipe|duct|vent|zone|pad|buried|passage|member|opening|membrane|perimeterDrain)\s+([A-Za-z][A-Za-z0-9_]*)\b/g,
      )) {
        const start = parent.start + token.index
        const kind = token[1]!,
          id = token[2]!
        index.set(kind + '/' + id, { start, end: start + token[0].length, kind, name: id, parent })
      }
    }
    return index.get(child + '/' + name)
  }
  function add(
    floor: string,
    group: string,
    id: string,
    name: string,
    kind: string,
    facts: Entry['facts'],
    child?: string,
  ) {
    const parent = groups.get(group + '/' + id)
    const source = child && parent ? (element(parent, child, name) ?? parent) : parent
    const key = floor + '.@' + group + '/' + id + (child ? '/' + child + '/' + name : '')
    rows.push({ floor, kind, name, key, source, facts })
  }
  const grid=model.routingMm?.terrain
  if(grid){
    add(grid.floor,'terrain',grid.id,grid.id,'terrain',{Datum:grid.datum/1000+' m',...(grid.tin?{TIN:grid.tin.points.length+' / '+grid.tin.faces.length,Contours:String(grid.tin.contours.length),Breaklines:String(grid.tin.breaklines.length)}:{Grid:grid.xs.length+' × '+grid.ys.length})})
    for(const p of grid.pads??[])add(grid.floor,'terrain',grid.id,p.id,'pad',{...(p.boundary?{Vertices:String(p.boundary.length)}:{Size:p.size.map(v=>v/1000).join(' × ')+' m'}),...(p.vertexLevels?{Levels:p.vertexLevels.map(z=>z/1000).join(' / ')+' m'}:{...(p.slope?{Slope:p.slope.join(' / ')+' %'}:{}),Level:p.level/1000+' m'}),Cut:p.cut+'H:1V',Fill:p.fill+'H:1V'},'pad')
    for(const d of grid.buried)add(grid.floor,'terrain',grid.id,d.id,'buried',{Service:d.kind,Diameter:d.diameter+' mm',Cover:grid.cover+' mm'},'buried')
  }
  for(const s of perimeterReview(model)){
    for(const l of s.liners)add(s.floor,'foundation',s.id,l.id,'membrane',{Host:l.host,Material:l.material,Area:l.areaM2.toFixed(2)+' m²',Lap:l.lap+' mm'},'membrane')
    for(const d of s.drains)add(s.floor,'foundation',s.id,d.id,'perimeterDrain',{Length:d.lengthM.toFixed(2)+' m',Diameter:d.diameter+' mm',Network:d.network+'/'+d.chamber},'perimeterDrain')
  }
  for (const s of foundations(model))
    for (const h of s.members) {
      add(
        s.floor,
        'foundation',
        s.id,
        h.id,
        h.kind,
        {
          Size: h.size.join(' × ') + ' mm',
          Volume: h.netM3.toFixed(3) + ' m³',
          Voids: String(h.holes.length),
        },
        'member',
      )
      for (const o of h.holes)
        add(
          s.floor,
          'foundation',
          s.id,
          o.id,
          'opening',
          {
            Host: h.id,
            Diameter: o.diameter + ' mm',
            Thickness: o.sleeve + ' mm',
            Network: o.routes.join(', ') || '—',
          },
          'opening',
        )
    }
  for (const s of crawlspaces(model)) {
    for (const z of s.zones)
      add(
        s.floor,
        'crawlspace',
        s.id,
        z.id,
        'zone',
        {
          Volume: z.volumeM3.toFixed(2) + ' m³',
          Exits: z.exits.join(', ') || '—',
          Status: z.status,
        },
        'zone',
      )
    for (const v of s.vents) {
      const tag = v.to ? 'passage' : 'vent'
      add(
        s.floor,
        'crawlspace',
        s.id,
        v.id,
        tag,
        {
          From: v.from,
          To: v.to ?? 'outside',
          Diameter: v.diameter + ' mm',
          Mount: v.mode,
          Status: v.open ? 'open' : 'obstructed',
        },
        tag,
      )
    }
  }
  for (const s of ventilation(model)) {
    for (const n of s.nodes)
      add(
        s.floor,
        'ventilation',
        s.id,
        n.id,
        n.role,
        { System: s.id, Room: n.room ?? '—', Position: n.point.join(', ') + ' mm' },
        'node',
      )
    for (const d of s.runs)
      add(
        s.floor,
        'ventilation',
        s.id,
        d.id,
        'duct',
        {
          System: s.id,
          From: d.from,
          To: d.to,
          Flow: d.flow + ' m³/h',
          Mount: d.mode,
          Length: d.lengthM.toFixed(2) + ' m',
        },
        'duct',
      )
  }
  for (const s of model.routingMm?.shafts ?? [])
    add(model.floors[0]!.name, 'serviceShaft', s.id, s.id, 'shaft', {
      Size: s.size.join(' × ') + ' mm',
      Access: String(s.access),
    })
  for (const n of stormwater(model)) {
    for (const a of n.nodes)
      add(
        n.floor,
        'stormwater',
        n.spec.roof,
        a.id,
        a.kind,
        { Network: n.spec.roof, Position: a.point.join(', ') + ' mm' },
        'node',
      )
    for (const p of n.pipes)
      add(
        n.floor,
        'stormwater',
        n.spec.roof,
        p.installation?.id ?? p.from + '_' + p.to,
        'pipe',
        {
          From: p.from,
          To: p.to,
          Length: p.lengthM + ' m',
          Diameter: p.mm + ' mm',
          Mount: p.installation?.mode ?? '—',
        },
        'pipe',
      )
  }
  for (const r of siteWalls(model))
    add(r.spec.floor, 'siteWall', r.spec.id, r.spec.id, 'siteWall', {
      Type: r.spec.kind,
      Gates: String(r.spec.gates?.length ?? 0),
    })
  for (const l of skylights(model))
    add(l.floor, 'skylight', l.spec.id, l.spec.id, 'skylight', {
      Host: l.spec.roof,
      Area: l.surfaceM2.toFixed(2) + ' m²',
    })
  for (const c of catchments(model))
    add(c.spec.floor, 'catchment', c.spec.id, c.spec.id, 'catchment', {
      Area: c.surfaceM2.toFixed(2) + ' m²',
    })
  for (const d of drainage(model)) {
    add(d.floor, 'roofSheet', d.roof, d.roof, 'roofSheet', { Host: d.wall })
    for (const kind of new Set(d.parts.map((p) => p.kind)))
      add(
        d.floor,
        'drainage',
        d.roof,
        kind,
        kind,
        {
          Host: d.roof,
          Length:
            d.parts
              .filter((p) => p.kind === kind)
              .reduce((a, p) => a + p.length, 0)
              .toFixed(2) + ' m',
        },
        'part',
      )
  }
  return rows
}
