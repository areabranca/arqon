import { readMapping, toArq, type Snapshot } from '../../packages/bridge/index'
import { createCompiler } from '../../sdk/runtime'
import { geometry } from './geometry'
import wasm from '../../arqon.wasm?url'
declare global {
  interface Window {
    sketchup: {
      ready(): void
      insert(data: string, keep: boolean): void
      save(source: string): void
    }
    prepareExport: (encoded: string) => Promise<void>
    prepare: (source: string) => Promise<void>
  }
}
const $ = (id: string) => document.getElementById(id)!
const button = $('insert') as HTMLButtonElement
const bytes = (s: string) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0))
window.prepare = async (encoded) => {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes(encoded))
    if (/^\s*import\s+"/m.test(text))
      throw Error('Assemble imported parts in Arqon Studio first. Choose one complete .arq file.')
    const compiler = await createCompiler(bytes(wasm.split(',')[1]!))
    const result = compiler(text)
    if (!result.success)
      throw Error(result.diagnostics.map((d) => 'Line ' + d.line + ' · ' + d.message).join('\n'))
    const data = geometry(result.model)
    const items = data.floors.flatMap((f) => f.items)
    const provenance = readMapping(text)
    for (const item of items) {
      const row = provenance.get(item.key)
      if (row)
        Object.assign(item.meta, {
          externalId: row.externalId,
          sourceApplication: row.application,
          sourceKey: row.key,
        })
    }
    if (!items.length) throw Error('No supported geometry in this project.')
    const payload = JSON.stringify(data)
    if (new TextEncoder().encode(payload).length > 16777216)
      throw Error('Geometry exceeds 16 MiB. Choose a smaller project.')
    $('title').textContent = data.building
    $('summary').textContent =
      data.floors.length +
      (data.floors.length === 1 ? ' storey · ' : ' storeys · ') +
      items.length +
      ' elements · ' +
      data.warnings.length +
      ' omissions'
    for (const floor of data.floors) {
      const row = document.createElement('div')
      row.className = 'row'
      const name = document.createElement('b'),
        desc = document.createElement('span')
      name.textContent = floor.name + ' · ' + floor.elevation + ' m'
      const counts = new Map<string, number>()
      for (const item of floor.items) counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1)
      desc.textContent = Array.from(counts, ([k, n]) => n + ' × ' + k).join(' · ')
      row.append(name, desc)
      $('floors').append(row)
    }
    preview(data)
    if (data.warnings.length) {
      $('report').hidden = false
      $('report').textContent = 'Not imported\n' + data.warnings.join('\n')
    }
    button.disabled = false
    button.onclick = () => {
      button.disabled = true
      button.textContent = 'Importing…'
      window.sketchup.insert(payload, Boolean(($('keep') as HTMLInputElement)?.checked))
    }
  } catch (e) {
    $('title').textContent = 'Unable to import'
    $('summary').textContent = 'The SketchUp model is unchanged.'
    $('report').hidden = false
    $('report').textContent = (e as Error).message
  }
}
window.prepareExport = async (encoded) => {
  $('mode').textContent = 'SketchUp · Offline export'
  $('action').textContent = 'Save to a new file'
  $('importInfo').hidden = true
  button.textContent = 'Save .arq…'
  button.disabled = true
  try {
    const input = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(bytes(encoded)),
    ) as Snapshot & { ignored: number }
    const { source, mapping } = toArq(input)
    $('exportInfo').hidden = false
    $('source').textContent = source
    const compiler = await createCompiler(bytes(wasm.split(',')[1]!))
    const result = compiler(source)
    if (!result.success)
      throw Error(result.diagnostics.map((d) => 'Line ' + d.line + ' · ' + d.message).join('\n'))
    const data = geometry(result.model)
    preview(data)
    $('title').textContent = input.building
    $('summary').textContent =
      'Validated · ' +
      mapping.length +
      ' classified · ' +
      data.floors.length +
      ' storey' +
      (data.floors.length === 1 ? '' : 's')
    if (input.ignored) {
      $('report').hidden = false
      $('report').textContent =
        'Excluded top-level objects: ' +
        input.ignored +
        '. Includes any unclassified geometry and imported snapshots.'
    }
    button.onclick = () => window.sketchup.save(source)
    button.disabled = false
  } catch (e) {
    $('title').textContent = 'Unable to export'
    $('summary').textContent = 'Correct the classification or geometry and try again.'
    $('report').hidden = false
    $('report').textContent = (e as Error).message
  }
}
window.sketchup.ready()

function preview(data: ReturnType<typeof geometry>) {
  const select = $('storey') as HTMLSelectElement
  const canvas = document.querySelector('canvas')!
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const floors = data.floors.filter((f) => f.items.length)
  floors.forEach((f, i) => select.add(new Option(f.name, String(i))))
  function draw() {
    if (!ctx) return
    const items = floors[select.selectedIndex]!.items
    const palette: Record<string, string> = {
      Slabs: '#cad6ce',
      Spaces: '#fffdf7',
      Footprints: '#fffdf7',
      Architecture: '#274846',
      Structure: '#b88850',
      Openings: '#22ad91',
    }
    const visible = items.filter((i) => i.tag in palette)
    const shapes = visible.length ? visible : items
    let x = Infinity,
      y = Infinity,
      u = -Infinity,
      v = -Infinity
    for (const item of shapes) {
      for (const ring of item.outline ? [item.outline] : item.parts.map((p) => p.vertices)) {
        for (const [a, b] of ring) {
          x = Math.min(x, a)
          y = Math.min(y, b)
          u = Math.max(u, a)
          v = Math.max(v, b)
        }
      }
    }
    const scale = Math.min(806 / (u - x), 242 / (v - y))
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, 840, 270)
    ctx.setTransform(scale, 0, 0, -scale, 420 - (scale * (x + u)) / 2, 135 + (scale * (y + v)) / 2)
    ctx.lineWidth = 1.4 / scale
    for (const tag of new Set([...Object.keys(palette), ...shapes.map((i) => i.tag)])) {
      for (const item of shapes.filter((i) => i.tag === tag)) {
        ctx.fillStyle = palette[tag] ?? '#486960'
        ctx.strokeStyle = item.outline ? '#759792' : ctx.fillStyle
        const polygon = (points: [number, number, ...number[]][]) => {
          ctx.beginPath()
          points.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)))
          ctx.closePath()
          ctx.fill()
          ctx.stroke()
        }
        if (item.outline) polygon(item.outline)
        for (const p of item.parts)
          for (const face of p.faces) polygon(face.map((i) => p.vertices[i]!))
      }
    }
  }
  select.onchange = draw
  $('preview').hidden = false
  draw()
}
