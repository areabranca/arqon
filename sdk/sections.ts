import {formMesh} from './forms.js'
import {catchments} from './catchments.js'
import {skylights} from './skylights.js'
import clip from 'polygon-clipping'
import {sillSolids} from './sill-drain.js'
import {CURTAIN,curtainOffset} from './details.js'
import {placement} from './placement.js'
import {infill} from './masonry.js'
import { drainSection } from './drain-section.js'
import type { Model, Wall } from './model.js'
import type { thermal } from './thermal.js'
import { wallParts, names } from './physical.js'
import { renderFrame } from './junctions.js'
import { slabs } from './details.js'
import { rectangleDXF } from './exchange.js'

type Report = ReturnType<typeof thermal>
type Finding = Report['findings'][number]
type Profile = {
  polygon?: [number, number][]
  x: number
  y: number
  w: number
  h: number
  role: string
  label: string
  layer: string
}
const mm = (v: number) => Number((1000 * v).toFixed(5))
const membrane = (id: string) => /imperme|waterproof|membran|epdm/i.test(id)
const dir = (wall: Wall) => (/\.(north|east)$/.test(wall.sides[0] ?? '') ? -1 : 1)
export const eligible = (a: Finding) =>
  !!a.opening || a.kind === 'slab' || a.kind === 'roof' || a.kind === 'L'
export function sectionBuilder(m: Model, report: Report) {
  const cache = new Map<Wall, ReturnType<typeof wallParts>>()
  return (a: Finding) => {
    if (!eligible(a)) return
    const floor = m.floors.find((f) => f.name === a.floor)!
    const rows = report.floors.find((f) => f.name === a.floor)!.walls
    const row = rows.find((r) => r.external && r.bands.length && a.walls.includes(r.id))
    if (!row) return
    const host = floor.walls.find((w) => floor.name + '/' + w.id === row.id)!
    const xy = a.kind === 'L' || a.kind.startsWith('jamb')
    const opening = host.openings.find((o) => o.id === a.opening)
    const base = floor.elevation + (host.baseOffset ?? 0)
    const z =
      base +
      (opening
        ? opening.sill + (xy ? opening.height / 2 : a.kind === 'head' ? opening.height : 0)
        : a.kind === 'L'
          ? host.height / 2
          : a.id.includes('/top/')
            ? host.height
            : 0)
    const station = host.alongX ? a.x : a.y
    const axis = xy ? 'XY' : host.alongX ? 'YZ' : 'XZ'
    const cx = xy ? a.x : host.axis,
      cy = xy ? a.y : z
    const profiles: Profile[] = []
    const labels: string[] = []
    const add = (l: number, b: number, r: number, t: number, role: string, label: string) => {
      const x = Math.max(-500, mm(l - cx)),
        y = Math.max(-475, mm(b - cy)),
        w = +(Math.min(500, mm(r - cx)) - x).toFixed(5),
        h = +(Math.min(475, mm(t - cy)) - y).toFixed(5)
      if (w <= 0 || h <= 0) return
      if (!labels.includes(label)) labels.push(label)
      profiles.push({
        x,
        y,
        w,
        h,
        role,
        label,
        layer: 'SEC_' + role + '_' + (labels.indexOf(label) + 1),
      })
    }
    function cut(
      x: number,
      y: number,
      b: number,
      r: number,
      d: number,
      t: number,
      role: string,
      label: string,
    ) {
      if (xy) {
        if (b <= z && z < t) add(x, y, r, d, role, label)
      } else if (host.alongX ? x <= station && station < r : y <= station && station < d)
        add(host.alongX ? y : x, b, host.alongX ? d : r, t, role, label)
    }
    for (const f of m.floors) {
      if (f.elevation > z + 0.5 || f.elevation + f.height < z - 0.5) continue
      const walls = report.floors.find((q) => q.name === f.name)!.walls
      for (const w of f.walls) {
        const id = f.name + '/' + w.id
        if (
          xy
            ? !a.walls.includes(id)
            : w.alongX !== host.alongX ||
              Math.abs(w.axis - host.axis) > 0.5 ||
              station < w.solidStart ||
              station >= w.solidEnd
        )
          continue
        const rw = walls.find((r) => r.id === id)
        if (!rw) continue
        const zero = f.elevation + (w.baseOffset ?? 0),
          sign = dir(w),
          outer = w.axis - (sign * w.thickness) / 2
        function block(
          u: number,
          v: number,
          lo: number,
          hi: number,
          b: number,
          t: number,
          role: string,
          label: string,
        ) {
          cut(
            w.alongX ? u : lo,
            w.alongX ? lo : u,
            zero + b,
            w.alongX ? v : hi,
            w.alongX ? hi : v,
            zero + t,
            role,
            label,
          )
        }
        const mapped = infill(w)
        if (mapped || rw.system) {
          if (!cache.has(w)) cache.set(w, mapped ? [...mapped.units,...mapped.frame] : wallParts(w, rw.system!))
          for (const p of cache.get(w)!) {
            const l = outer + (sign * p.y) / 1000,
              r = l + (sign * p.depth) / 1000
            block(
              w.start + p.x / 1000,
              w.start + (p.x + p.width) / 1000,
              Math.min(l, r),
              Math.max(l, r),
              p.z / 1000,
              (p.z + p.height) / 1000,
              mapped?.frame.includes(p) ? 'STRUCTURE' : mapped && p.phase===2 ? 'INS' : 'PART',
              p.kind,
            )
          }
        } else
          for (const s of w.solids) {
            for (const band of rw.bands) {
              const lo = w.alongX ? band.y : band.x
              block(
                s.start,
                s.end,
                lo,
                lo + (w.alongX ? band.depth : band.width),
                s.bottom,
                s.top,
                membrane(band.material) ? 'MEMBRANE' : band.insulated ? 'INS' : 'WALL',
                band.material,
              )
            }
            if (!rw.bands.length)
              block(
                s.start,
                s.end,
                w.axis - w.thickness / 2,
                w.axis + w.thickness / 2,
                s.bottom,
                s.top,
                'WALL',
                w.id,
              )
          }
        for (const o of w.openings) {
          const frame = renderFrame(w, o),
            start = w.start + o.offset,
            end = start + o.width,
            top = o.sill + o.height
          const set=placement(o)
          const axis=w.axis+sign*(set?.centreMm??0)/1000
          const lo = axis - frame.depth / 2, hi = axis + frame.depth / 2
          for(const p of set?.pieces??[]){
            const a=outer+sign*p.y/1000,b=a+sign*p.depth/1000
            block(start+p.x/1000,start+(p.x+p.width)/1000,Math.min(a,b),Math.max(a,b),o.sill+p.z/1000,o.sill+(p.z+p.height)/1000,p.kind.toUpperCase(),{boxFront:'Isolamento frontal',boxRear:'Isolamento traseiro',boxFinish:'Revestimento',rail:'Guia',hatch:'Tampa',headSheet:'Membrana',subframe:'Pré-aro',seal:'Vedante',flashing:'Rufo',drip:'Pingadeira'}[p.kind])
          }
          const bottom = o.kind === 'door' ? 0 : frame.width
          block(start, start + frame.width, lo, hi, o.sill, top, 'FRAME', 'Aro')
          block(end - frame.width, end, lo, hi, o.sill, top, 'FRAME', 'Aro')
          block(
            start + frame.width,
            end - frame.width,
            lo,
            hi,
            top - frame.width,
            top,
            'FRAME',
            'Aro',
          )
          if (bottom)
            block(
              start + frame.width,
              end - frame.width,
              lo,
              hi,
              o.sill,
              o.sill + bottom,
              'FRAME',
              'Aro',
            )
        }
        for(const s of f.shutters??[]){
          if(s.wall!==w.id)continue
          const o=w.openings.find(q=>q.id===s.host)!
          const travel=placement(o)?.shutters.find(q=>q.id===s.id)
          const centre=w.start+o.offset+o.width/2,head=o.sill+o.height
          const offset=(v:number)=>w.axis+(w.alongX?1:-1)*v
          const axis=offset(travel?.coreOffset??s.boxOffset),lane=offset(travel?.laneOffset??curtainOffset(s,w.thickness)),core=travel?travel.coreDepthMm/1000:s.boxDepth
          block(centre-s.width/2,centre+s.width/2,axis-core/2,axis+core/2,head+(travel?.lining?.hatch??0)/1000,head+s.boxHeight,'SHUTTER','Caixa · '+s.id)
          const span=travel?travel.widthMm/1000:s.width,drop=travel?travel.dropMm/1000:s.height*s.closed/100
          if(drop>0)block(centre-span/2,centre+span/2,lane-CURTAIN/2,lane+CURTAIN/2,head-drop,head,'CURTAIN','Estore · '+s.id)
        }
        for (const s of f.sills ?? [])
          if (s.wall === w.id) {
            const parts=sillSolids(w,s)
            if(parts.length&&f===floor){
              for(const p of parts)sliced(p.mesh,p.kind==='stone'?'SILL':'FLASHING',p.kind==='stone'?s.id:'Remate · '+p.kind)
              continue
            }
            const c = w.axis + (w.alongX ? 1 : -1) * s.across
            block(
              w.start + s.offset,
              w.start + s.offset + s.width,
              c - s.depth / 2,
              c + s.depth / 2,
              s.top - s.thickness,
              s.top,
              'SILL',
              s.id + ' · ' + (s.materialId ?? ''),
            )
          }
      }
      if (!xy) {
        // Even-odd scan across each polygon, including voids.
        const plate = (rings: number[][][], bottom: number, top: number, role: string) => {
          const hits: number[] = [],
            i = host.alongX ? 0 : 1,
            j = 1 - i
          for (const ring of rings)
            ring.forEach((v, k) => {
              const u = ring[(k + 1) % ring.length]!
              if (v[i]! > station !== u[i]! > station)
                hits.push(v[j]! + ((station - v[i]!) * (u[j]! - v[j]!)) / (u[i]! - v[i]!))
            })
          hits.sort((x, y) => x - y)
          for (let k = 1; k < hits.length; k += 2)
            add(
              hits[k - 1]!,
              bottom,
              hits[k]!,
              top,
              role,
              role === 'SLAB' ? 'Laje' : 'Cobertura plana',
            )
        }
        const rooms = f.rooms.filter((r) => r.kind === 'room'),
          plates = slabs(f)
        for (const p of plates)
          plate(
            [p.geometry.boundary, ...p.geometry.voids],
            f.elevation - p.thickness,
            f.elevation,
            'SLAB',
          )
        if (!plates.length)
          for (const r of rooms) plate([r.boundary], f.elevation - f.slab, f.elevation, 'SLAB')
        const boundary = f.envelope ?? f.construction?.boundary
        if (f.roofThickness)
          for (const ring of boundary ? [boundary] : rooms.map((r) => r.boundary))
            plate([ring,...skylights(m).filter(l=>l.floor===f.name&&l.room&&(boundary||rooms.some(r=>r.name===l.room&&r.boundary===ring))).map(l=>l.ring)], f.elevation + f.height, f.elevation + f.height + f.roofThickness, 'ROOF')
      }
    }
    for (const p of report.returns.pieces)
      cut(
        p.x,
        p.y,
        p.z,
        p.x + p.width,
        p.y + p.depth,
        p.z + p.height,
        'RETURN',
        'Retorno · ' + p.material,
      )
    function sliced(mesh: Parameters<typeof drainSection>[0], role: string, label: string) {
      if (xy) return
      for (const polygon of drainSection(mesh, host.alongX, station, cx, cy - floor.elevation)) {
        const xs = polygon.map((p) => p[0]),
          ys = polygon.map((p) => p[1])
        const x = Math.min(...xs),
          y = Math.min(...ys)
        if (!labels.includes(label)) labels.push(label)
        profiles.push({
          polygon,
          x,
          y,
          w: Math.max(...xs) - x,
          h: Math.max(...ys) - y,
          role,
          label,
          layer: 'SEC_' + role + '_' + (labels.indexOf(label) + 1),
        })
      }
    }
    for(const l of skylights(m))if(l.floor===floor.name)for(const p of l.parts)sliced(p.mesh,p.kind.toUpperCase(),l.spec.id+' · '+p.kind)
    for (const n of report.stormwater)
      if (n.floor === floor.name)
        for (const p of [...n.pipes, ...n.components])
          sliced(p.mesh, 'STORM', n.spec.roof + ' · ' + ('from' in p ? p.from + '-' + p.to : p.id))
    for (const c of report.catchments)
      if (c.spec.floor === floor.name) {
        for (const p of c.planes) sliced(p.mesh, 'ROOF', c.spec.id + ' · ' + p.face)
        for (const p of c.terminals) sliced(p.mesh, 'DRAIN', c.spec.id + ' · ' + p.n)
      }
    for (const d of report.drainage)
      if (d.floor === floor.name)
        for (const p of d.parts) sliced(p.mesh, 'DRAIN', d.roof + ' · ' + p.kind)
    const routed = new Set<string>()
    for (const r of report.membranes.runs)
      for (const p of r.pieces) {
        const n = profiles.length
        if (p.mesh) {
          if (r.floor === floor.name) sliced(p.mesh, 'MEMBRANE', r.id + ' · ' + r.material)
        } else
          cut(
            p.x,
            p.y,
            p.z,
            p.x + p.width,
            p.y + p.depth,
            p.z + p.height,
            'MEMBRANE',
            r.id + ' · ' + r.material,
          )
        if (profiles.length > n) routed.add(r.id)
      }
    const bands = row.bands.map((b) => ({
      material: b.material,
      mm: b.mm,
      insulation: b.insulated,
    }))
    // Keep penetrations visible rather than silently cutting away modelled material.
    const overlaps: { x: number; y: number; w: number; h: number }[] = []
    const ring=(p:Profile):[number,number][]=>p.polygon??[
      [p.x,p.y],[p.x+p.w,p.y],[p.x+p.w,p.y+p.h],[p.x,p.y+p.h]]
    for (const trim of profiles.filter((p) => p.role === 'SILL'))
      for (const q of profiles) {
        if (q.role === 'SILL') continue
        const x = Math.max(trim.x, q.x),
          y = Math.max(trim.y, q.y)
        const w = Math.min(trim.x + trim.w, q.x + q.w) - x,
          h = Math.min(trim.y + trim.h, q.y + q.h) - y
        if(w<=0.001||h<=0.001)continue
        if((trim.polygon||q.polygon)&&!clip.intersection([ring(trim)],[ring(q)]).length)continue
        overlaps.push({x,y,w,h})
      }
    const frame = opening ? renderFrame(host, opening) : null
    return {
      target: a.id,
      overlaps,
      exterior:
        xy && host.alongX
          ? dir(host) > 0
            ? 'baixo'
            : 'cima'
          : dir(host) > 0
            ? 'esquerda'
            : 'direita',
      normal: xy && host.alongX ? 'y' : 'x',
      axis,
      origin: [mm(a.x), mm(a.y), mm(z)],
      system: row.system ? names[row.system] : host.assembly,
      profiles,
      bands,
      labels,
      thickness: mm(host.thickness),
      frame: frame ? [mm(frame.width), mm(frame.depth)] : null,
      plate: a.throughMm,
      trim: a.trimMm,
      waterproofing: [
        ...routed,
        ...bands.filter((b) => membrane(b.material)).map((b) => b.material),
      ],
    }
  }
}
export type Section = NonNullable<ReturnType<ReturnType<typeof sectionBuilder>>>
export const sectionDXF = (s: Section) => rectangleDXF(s.profiles)
const escape = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export function assemblySheet(s: Section, scale: 5 | 10) {
  const water=s.target.startsWith('Stormwater/')
  const sky=s.target.startsWith('Skylight/')
  const X = (x: number) => 140 + x / scale,
    Y = (y: number) => 144 - y / scale
  const fills = ['#ece4d6', '#e4c29f', '#d4e5e9', '#d5d9d3', '#ecd9c0', '#b6c8c0']
  const patterns = s.labels
    .map((label, i) => {
      const role = s.profiles.find((p) => p.label === label)!.role
      const fill =
        role==='GLASS'?'#bce3f3':role==='UPSTAND'||role==='APRON'?'#27776f':role === 'STRUCTURE' ? '#95a6c1' : role === 'MEMBRANE'
          ? '#2155aa'
          : role === 'RETURN'
            ? '#41b69e'
            : role === 'INS' || role === 'BOXFRONT' || role === 'BOXREAR' || label.includes('EPS')
              ? '#c3e6db'
              : role === 'FRAME'
                ? '#425d68'
                : role === 'SILL'
                  ? '#9ca8a1'
                  : role === 'SLAB' || role === 'ROOF'
                    ? '#dce1df'
                    : fills[i % fills.length]
      const line =
        role === 'INS' || role === 'BOXFRONT' || role === 'BOXREAR' || role === 'RETURN' || label.includes('EPS')
          ? 'M0 2L1 0L3 4L4 2'
          : role === 'SLAB' || role === 'ROOF'
            ? 'M1 1h1l-.5 1z M3 3h.4'
            : i % 2
              ? 'M0 0L4 4'
              : 'M0 4L4 0'
      return `<pattern id="p${i}" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="${fill}"/><path d="${line}" stroke="#374d49" stroke-opacity=".48" fill="none" stroke-width=".16"/></pattern>`
    })
    .join('')
  const body = s.profiles
    .map((p) =>
      p.polygon
        ? `<polygon points="${p.polygon.map(([x, y]) => X(x) + ',' + Y(y)).join(' ')}" stroke="#1b3736" stroke-width=".2" fill="url(#p${s.labels.indexOf(p.label)})"><title>${escape(p.label)}</title></polygon>`
        : `<rect x="${X(p.x)}" y="${Y(p.y + p.h)}" width="${p.w / scale}" height="${p.h / scale}" stroke="#1b3736" stroke-width=".25" fill="url(#p${s.labels.indexOf(p.label)})"><title>${escape(p.label)} · ${p.w} × ${p.h} mm</title></rect>`,
    )
    .join('')
  const dimension = (n: number, vertical: boolean, offset: number) => {
    const a = n / (scale * 2)
    return `<g transform="translate(140 144) rotate(${vertical ? -90 : 0}) translate(0 ${offset})"><path d="M${-a} -4v8 M${a} -4v8 M${-a - 2} 0H${a + 2} M${-a - 1.4} 1.4l2.8 -2.8 M${a - 1.4} 1.4l2.8 -2.8" fill="none" stroke="#375955" stroke-width=".25"/><text y="-2" text-anchor="middle">${n}</text></g>`
  }
  const key =
    s.profiles.find((p) => p.role === 'RETURN') ??
    s.profiles.find((p) => p.role === 'SILL') ??
    s.profiles.find((p) => p.role === 'FRAME')
  let callout = ''
  if (key) {
    const x = X(key.x + key.w / 2),
      y = Y(key.y + key.h / 2)
    const right = x <= 140,
      end = right ? 255 : 24,
      anchor = right ? 'end' : 'start'
    const yy = y > 144 ? 60 : 224
    callout = `<path d="M${x} ${y} L${right ? 198 : 81} ${yy} H${end}" stroke="white" fill="none" stroke-width="1"/><path d="M${x} ${y} L${right ? 198 : 81} ${yy} H${end}" stroke="#145e53" fill="none" stroke-width=".28"/><circle cx="${x}" cy="${y}" r="1.1" fill="#145e53"/><text x="${end}" y="${yy - 2}" text-anchor="${anchor}" font-weight="bold" paint-order="stroke" stroke="white" stroke-width="1">${sky?'Caixilho · '+Number(key.w.toFixed(2))+' × 60 mm':[key.w,key.h].join(' × ')+' mm'}</text>`
  }
  const legend = s.labels
    .slice(0, 13)
    .map(
      (label, i) =>
        `<rect x="287" y="${130 + i * 7}" width="10" height="5" stroke="#385451" stroke-width=".15" fill="url(#p${i})"/><text x="301" y="${134 + i * 7}">${escape(label.slice(0, 42))}</text>`,
    )
    .join('')
  const layers = s.bands
    .slice(0, 9)
    .map(
      (b, i) =>
        `<text x="287" y="${55 + i * 7}">${i + 1}   /   ${escape(b.material.slice(0, 36))}</text><text x="400" y="${55 + i * 7}" text-anchor="end">${b.mm}</text>`,
    )
    .join('')
  const notes = [
    s.frame ? 'Aro de estudo  ' + s.frame.join(' × ') + ' mm' : '',
    s.trim ? 'Peça de remate  ' + s.trim + ' mm' : '',
    s.plate ? 'Espessura de referência  ' + s.plate + ' mm' : '',
  ]
    .filter(Boolean)
    .join('     /     ')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="420mm" height="297mm" viewBox="0 0 420 297" font-family="Arial,sans-serif" font-size="3.6" fill="#183d39">
 <defs>${patterns}</defs><rect width="420" height="297" fill="white"/>
 <text x="16" y="16" font-weight="bold" font-size="6">ARQON   /   ${escape(s.system ?? 'Parede')}</text>
 <text x="16" y="25">${escape(s.target)}</text>
 <text x="400" y="17" text-anchor="end" font-size="5">${s.axis === 'XY' ? 'PLANTA' : 'CORTE'}   ·   ${s.axis}   /   1:${scale}   /   A3</text>
 <path d="M16 32H404 M275 32V260 M16 260H404 M287 118H402" stroke="#708680" stroke-width=".28"/>
 ${body}${callout}${s.overlaps.map((p) => `<rect x="${X(p.x)}" y="${Y(p.y + p.h)}" width="${p.w / scale}" height="${p.h / scale}" fill="#cc502b" fill-opacity=".72"/>`).join('')}${!sky && !water && s.thickness <= 900 ? dimension(s.thickness, s.normal === 'y', s.normal === 'y' ? -112 : 106) : ''}
 <text x="287" y="44" font-weight="bold">${water?'PLUVIAIS   /   COTAS LOCAIS   ·   mm':sky?'CLARABOIA   /   DIMENSÕES   ·   mm':'PAREDE   /   EXTERIOR → INTERIOR   ·   mm'}</text>${layers}
 <text x="287" y="125" font-weight="bold">MATERIAIS E PEÇAS${s.labels.length > 13 ? '  ·  13 DE ' + s.labels.length : ''}</text>${legend}
 <text x="287" y="230">${water?'Largura':sky?'Cobertura':'Parede'}   ·   ${s.thickness} mm   ·   ${s.bands.length} ${sky||water?'cotas':'camadas'}${s.bands.length > 9 ? ' (lista parcial)' : ''}</text>
 <text x="287" y="240">${water?'Referência · piso do projeto':'Impermeabilização / '+(s.waterproofing.length ? escape(s.waterproofing.join(', ').slice(0, 29)) : 'a definir')}</text>
 <text x="287" y="249">Estudo   /   ${water?'Superfície':sky?'Exterior da cobertura':'Exterior da parede de referência'} → ${s.exterior}</text>
 <text x="16" y="270">${notes}</text>${s.overlaps.length ? '<text x="155" y="270" fill="#aa3617">Sobreposição no remate · verificar encaixe</text>' : ''}<text x="16" y="281">Origem XYZ   /   ${s.origin.join('   ·   ')} mm    /    Área de corte 1000 × 950 mm</text>
 <text x="288" y="278">100 mm</text><path d="M310 277h${100 / scale}" stroke="#183d39" stroke-width="1.5"/><text x="400" y="278" text-anchor="end">Imprimir a 100%</text></svg>`
}

// A detail at each of the two perpendicular rough-opening edges.
export function lightSections(m:Model,l:ReturnType<typeof skylights>[number]):Section[]{
 const f=m.floors.find(f=>f.name===l.floor)!
 const {x,y,width,length}=l.spec
 const c=skylights(m).filter(q=>q.floor===l.floor&&q.room===l.room)
 return [false,true].map(along=>{
 const u=(x+(along?width/2:0))/1000,v=(y+(along?0:length/2))/1000
 const z=l.top+l.dx*u+l.dy*v
 const labels:string[]=[],profiles:Profile[]=[]
 function slice(mesh:Parameters<typeof drainSection>[0],role:string,label:string){
  for(const polygon of drainSection(mesh,along,along?u:v,along?v:u,z)){
   const xs=polygon.map(p=>p[0]),ys=polygon.map(p=>p[1]),a=Math.min(...xs),b=Math.min(...ys)
   if(!labels.includes(label))labels.push(label)
   profiles.push({polygon,role,label,x:a,y:b,w:Math.max(...xs)-a,h:Math.max(...ys)-b,layer:'SEC_'+role+'_'+(labels.indexOf(label)+1)})
  }
 }
 if(l.room){
 const boundary=f.rooms.find(r=>r.name===l.room)!.boundary
 slice(formMesh({boundary,depth:l.slab,at:f.height,shift:[0,0],plane:'xy',volume:0,role:'roof',id:'Roof',cuts:c.map(q=>({boundary:q.ring,depth:l.slab}))}),'ROOF','Laje')
 }
 for(const p of catchments(m).find(q=>q.spec.id===l.spec.roof)?.planes??[])slice(p.mesh,'ROOF','Cobertura')
 const names:Record<string,string>={shaftWall:'Poço de luz',shaftInsulation:'Isolamento do poço',curb:'Murete',insulation:'Isolamento',upstand:'Impermeabilização',apron:'Rufo',frame:'Caixilho',glass:'Vidro'}
 for(const part of l.parts)slice(part.mesh,(part.kind==='insulation'||part.kind==='shaftInsulation')?'INS':part.kind.toUpperCase(),names[part.kind]!)
 const axis=along?'YZ':'XZ'
 return {target:'Skylight/'+l.spec.id+'/'+axis,axis,origin:[mm(u),mm(v),mm(z+f.elevation)],profiles,labels,normal:'x',system:l.spec.roof,exterior:'cima',thickness:mm(l.slab+l.depth),frame:null,plate:mm(l.slab),trim:undefined,waterproofing:['Rufo','Impermeabilização'],bands:[{material:'Murete',mm:l.spec.curb,insulation:false},{material:'Isolamento',mm:l.spec.insulation,insulation:true},{material:'Rufo',mm:l.spec.flashing,insulation:false}],overlaps:[]}
 })
}

type StormNetwork = Report['stormwater'][number]
export function boxSections(m:Model,n:StormNetwork,b:StormNetwork['boxes'][number]):Section[]{
 const {rim,bottom,size}=b.spec
 const floor=m.floors.find(q=>q.name===n.floor)!
 const centres=rim-bottom>950?[rim-475,bottom+475]:[(rim+bottom)/2]
 return centres.flatMap((z,i)=>[false,true].map(along=>{
 const labels:string[]=[],profiles:Profile[]=[]
 const axis=along?'YZ':'XZ'
 for(const p of [b,...n.pipes.filter(p=>p.from===b.id||p.to===b.id)]){
 const role='from' in p?'PIPE':'CHAMBER'
 const label='from' in p?p.from+' → '+p.to+' · Ø'+p.mm:b.kind==='gully'?'Sumidouro':b.kind==='trap'?'Retenção de sedimentos':'Caixa de visita'
 for(const polygon of drainSection(p.mesh,along,(along?b.x:b.y)/1000,(along?b.y:b.x)/1000,z/1000)){
 const xs=polygon.map(p=>p[0]),ys=polygon.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys)
 if(!labels.includes(label))labels.push(label)
 profiles.push({polygon,role,label,x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y,layer:'SEC_'+role+'_'+(labels.indexOf(label)+1)})
 }
 }
 const bands=[['Tampa / grelha',rim],...b.ports.map(q=>[(q.out?'Saída · ':'Entrada · ')+q.other,q.invert] as const),['Fundo interior',bottom+b.spec.wall],['Base',bottom],['Depósito útil',b.sump]] as const
 return {target:'Stormwater/'+n.spec.roof+'/'+b.id+'/'+axis+(centres.length>1?(i?'/base':'/top'):''),axis,origin:[b.x,b.y,z+mm(floor.elevation)],profiles,labels,normal:'x',system:b.id,exterior:'cima',thickness:size,frame:null,plate:undefined,trim:undefined,waterproofing:[],bands:bands.map(([material,mm])=>({material,mm,insulation:false})),overlaps:[]}
 }))
}
