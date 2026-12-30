import clip, { type MultiPolygon } from 'polygon-clipping'
import type { bearings } from '../sdk/bearing.js'
import { swatches } from '../sdk/facade.js'
export type Bearing = ReturnType<typeof bearings>[number]
export const paint = (name: string) =>
  swatches[name.replace(/^ArqX*/, '') as keyof typeof swatches] ?? '#bfada0'
export const escapeText = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export const title = (b: Bearing) =>
  b.id + ' · ' + { base: 'Base', top: 'Topo', start: 'Início', end: 'Fim' }[b.face]
export const station = (b: Bearing, t: number) =>
  b.alongX ? b.extent.x + b.extent.width * t : b.extent.y + b.extent.depth * t
// Even-odd scan across each polygon, including inner rings.
export function intervals(shape: MultiPolygon, xAxis: boolean, at: number) {
  const result: [number, number][] = []
  for (const poly of shape) {
    const hits: number[] = []
    for (const ring of poly)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]!,
          b = ring[(i + 1) % ring.length]!,
          j = xAxis ? 0 : 1,
          k = xAxis ? 1 : 0
        if (a[j] > at !== b[j] > at) hits.push(a[k] + ((at - a[j]) * (b[k] - a[k])) / (b[j] - a[j]))
      }
    hits.sort((a, b) => a - b)
    for (let i = 1; i < hits.length; i += 2) result.push([hits[i - 1]!, hits[i]!])
  }
  return result
}
export function section(b: Bearing, t: number, scale: number) {
  const pos = station(b, t),
    factor = 1000 / scale,
    mid = b.alongX ? b.extent.y + b.extent.depth / 2 : b.extent.x + b.extent.width / 2
  const px = (v: number) => 90 + (v - mid) * factor,
    up = b.face === 'top' ? 1 : -1
  const cross = (s: MultiPolygon) => intervals(s, b.alongX, pos)
  let shapes = ''
  function block(shape: MultiPolygon, z: number, h: number, fill: string) {
    for (const [a, r] of cross(shape)) {
      shapes +=
        '<rect x="' +
        px(a) +
        '" y="' +
        (75 - (z + h) * factor) +
        '" width="' +
        (r - a) * factor +
        '" height="' +
        h * factor +
        '" fill="' +
        fill +
        '" stroke="#354642" stroke-width=".2"/>'
    }
  }
  for (const s of b.supports)
    block(
      s.outline,
      up === 1 ? s.offset : -s.offset - s.height,
      s.height,
      s.kind === 'slab' || s.kind === 'roof' ? '#d1d6d2' : '#91b2be',
    )
  for (const s of b.slices) {
    if (!cross(s.shape).length) continue
    const z = up === 1 ? -s.height : 0
    if (b.layers.length)
      for (const l of b.layers)
        block(clip.intersection(s.shape, l.shape), z, s.height, paint(l.material))
    else block(s.shape, z, s.height, '#c7ae8f')
  }
  const lengths = cross(b.direct.shape)
  for (const [a, r] of lengths)
    shapes += '<path d="M' + px(a) + ' 75 H' + px(r) + '" stroke="#008268" stroke-width="1.5"/>'
  const width = lengths.reduce((sum, [a, r]) => sum + r - a, 0)
  const size = (b.alongX ? b.extent.depth : b.extent.width) * factor
  const measure =
    size < 162
      ? '<path d="M' +
        (90 - size / 2) +
        ' 23v6m0 -3h' +
        size +
        'm0 -3v6" stroke="#213e39" stroke-width=".3"/><text x="90" y="24" text-anchor="middle">' +
        (size * scale).toFixed(1) +
        ' mm</text>'
      : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="180mm" height="150mm" viewBox="0 0 180 150" style="background:white;font:3.3px sans-serif;fill:#193933"><rect width="180" height="150" fill="white"/><text x="6" y="9" font-size="4.3" font-weight="bold">${escapeText(title(b).slice(0, 49))}</text><text x="174" y="9" text-anchor="end">1:${scale} · A–A</text><text x="6" y="16">${b.alongX ? 'X' : 'Y'} = ${pos.toFixed(3)} m · Z = ${b.z.toFixed(3)} m · ${b.system ?? b.kind} · Contacto direto ${(width * 1000).toFixed(1)} mm</text>${measure}<defs><clipPath id="frame"><rect x="5" y="31" width="170" height="88"/></clipPath></defs><g clip-path="url(#frame)">${shapes}</g><rect x="5" y="31" width="170" height="88" fill="none" stroke="#9eaaa5" stroke-width=".2"/><text x="6" y="126">Corte local dos volumes de contacto · Verde indica a interface · Limites recortados</text><text x="6" y="134">Arqon / Estudo geométrico · Imprimir a 100% · Confirmar a barra de 100 mm</text><path d="M6 140 h${100 / scale}" stroke="#193933" stroke-width="1.1"/><text x="174" y="142" text-anchor="end">RC.18.42</text></svg>`
}
