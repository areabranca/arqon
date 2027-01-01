import * as W from 'web-ifc'
import type { ReferenceGroup } from '../web/view.js'
import type { IFCWallCandidate } from '../sdk/selective.js'
import type { ReferenceSnapshot } from '../sdk/reference.js'
import type { AnalysisLink } from '../sdk/engineering.js'

export interface Imported extends ReferenceSnapshot {
  productNames: Record<string,string>
  analysis: AnalysisLink[]
  unlinkedMembers: number
  groups: ReferenceGroup[]
  catalog: IFCWallCandidate[]
  profileIds?:string[]
  unsupportedReasons?: Record<string, string>
  skipped: number
  fallback: number
}
async function hash(data: Uint8Array<ArrayBuffer>) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}
type Shape = { xyz: number[]; indices: number[]; lo: number[]; hi: number[]; volume: number }
type Product = Shape & { id: string; kind: string; level: number; express: number }
const guid = /^[0-3][a-zA-Z0-9_$]{21}$/
function candidate(
  w: Product,
  voids: number[],
  holes: Map<number, Shape>,
  fills: Map<number, number>,
  products: Map<number, Product>,
  elevation: number,
): IFCWallCandidate | string {
  const { lo, hi } = w
  const axis = hi[0]! - lo[0]! >= hi[2]! - lo[2]! ? 0 : 2,
    across = 2 - axis
  const thickness = hi[across]! - lo[across]!,
    height = hi[1]! - lo[1]!,
    length = hi[axis]! - lo[axis]!
  if (thickness < 10 || thickness > 1000 || length <= thickness || height < 1)
    return 'Wall dimensions outside supported range'
  const mid = Math.round((hi[across]! + lo[across]!) / 2)
  const point = (n: number) => (axis === 0 ? [n, -mid] : [mid, -n])
  const cuts: IFCWallCandidate['cuts'] = []
  let area = length * height
  for (const hole of voids) {
    const c = holes.get(hole),
      f = products.get(fills.get(hole) ?? -1)
    if (!c || !f || f.level !== w.level || !['Door', 'Window'].includes(f.kind))
      return 'Missing or unsupported opening fill'
    const sill = c.lo[1]! - lo[1]!,
      width = c.hi[axis]! - c.lo[axis]!,
      h = c.hi[1]! - c.lo[1]!,
      offset = c.lo[axis]! - lo[axis]!
    if (
      sill < 0 ||
      width <= 0 ||
      h <= 0 ||
      h + sill > height ||
      (f.kind === 'Door' && sill !== 0) ||
      Math.min(offset, length - offset - width) < thickness / 2 ||
      c.lo[across]! > lo[across]! ||
      c.hi[across]! < hi[across]!
    )
      return 'Opening outside supported host limits'
    if (cuts.some((o) => o.offset + o.width > offset && o.offset < offset + width))
      return 'Overlapping opening cuts'
    area -= width * h
    cuts.push({
      guid: f.id,
      kind: f.kind.toLowerCase(),
      offset,
      width,
      height: h,
      sill,
      drift: Math.max(
        ...[axis, 1].flatMap((i) => [Math.abs(f.lo[i]! - c.lo[i]!), Math.abs(f.hi[i]! - c.hi[i]!)]),
      ),
    })
  }
  const volume = (area * thickness) / 1e9
  if (volume <= 0 || Math.abs(volume - w.volume) > 1e-6)
    return 'Solid volume differs from rectangular wall less cuts'
  return {
    guid: w.id,
    level: w.level,
    start: point(lo[axis]!),
    end: point(hi[axis]!),
    thickness,
    height,
    base: lo[1]! - elevation,
    volume,
    cuts,
  }
}

export async function readIFC(bytes: Uint8Array<ArrayBuffer>, wasm?: string): Promise<Imported> {
  const header = new TextDecoder().decode(bytes.subarray(0, 65536))
  if (
    !header.includes('ISO-10303-21;') ||
    !header.includes('FILE_SCHEMA') ||
    !new TextDecoder().decode(bytes.slice(-4096)).includes('END-ISO-10303-21;')
  )
    throw Error('Expected a complete IFC STEP file')
  const digest = await hash(bytes)
  const api = new W.IfcAPI()
  await api.Init(wasm ? () => wasm : undefined, true)
  const m = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: false, MEMORY_LIMIT: 512 * 1024 * 1024 })
  if (m < 0) throw Error('Cannot open this IFC schema')
  try {
    const schema = api.GetModelSchema(m)
    const line = (id: number) => api.GetLine(m, id)
    const ids = (type: number) => {
      const v = api.GetLineIDsWithType(m, type)
      return Array.from({ length: v.size() }, (_, i) => v.get(i))
    }
    const units = ids(W.IFCUNITASSIGNMENT)[0]
    if (!units) throw Error('Missing IFC units')
    const unit = line(units)
      ?.Units?.map((h: { value: number }) => line(h.value))
      .find((u: { UnitType: { value: string } }) => u.UnitType.value === 'LENGTHUNIT')
    const scale = ({ MILLI: 1, CENTI: 10, DECI: 100, NONE: 1000 } as Record<string, number>)[
      unit?.Prefix?.value ?? 'NONE'
    ]
    if (!scale || unit?.Name?.value !== 'METRE') throw Error('Expected metric IFC units')
    const levels = ids(W.IFCBUILDINGSTOREY)
      .map((express) => {
        const l = line(express)
        let z = 0,
          placement = l.ObjectPlacement?.value
        const seen = new Set()
        while (placement) {
          if (seen.has(placement) || seen.size > 64) throw Error('Invalid storey placement')
          seen.add(placement)
          const p = line(placement),
            axis = line(p.RelativePlacement.value)
          z += Number(line(axis.Location.value).Coordinates[2]?.value ?? 0)
          placement = p.PlacementRelTo?.value
        }
        const elevationMm = Math.round(
          scale * (l.ObjectPlacement ? z : Number(l.Elevation?.value ?? 0)),
        )
        return {
          express,
          id: String(l.GlobalId.value),
          name: String(l.Name?.value ?? 'Storey'),
          elevationMm,
        }
      })
      .sort((a, b) => a.elevationMm - b.elevationMm)
    if (new Set(levels.map((l) => l.id)).size !== levels.length)
      throw Error('Duplicate storey GlobalId')
    if (
      !levels.length ||
      levels.length > 128 ||
      levels.some(
        (l, i) =>
          !guid.test(l.id) ||
          !Number.isSafeInteger(l.elevationMm) ||
          levels[i - 1]?.elevationMm === l.elevationMm,
      )
    )
      throw Error('Expected 1–128 storeys with distinct elevations')
    const parents = new Map<number, number>(),
      voids = new Map<number, number[]>(),
      fills = new Map<number, number>()
    for (const type of [W.IFCRELAGGREGATES, W.IFCRELCONTAINEDINSPATIALSTRUCTURE]) {
      for (const id of ids(type)) {
        const rel = line(id)
        for (const e of rel.RelatedElements ?? rel.RelatedObjects ?? [])
          parents.set(e.value, (rel.RelatingStructure ?? rel.RelatingObject).value)
      }
    }
    for (const id of ids(W.IFCRELVOIDSELEMENT)) {
      const rel = line(id),
        host = rel.RelatingBuildingElement.value,
        hole = rel.RelatedOpeningElement.value
      if (!voids.has(host)) voids.set(host, [])
      voids.get(host)!.push(hole)
      parents.set(hole, host)
    }
    for (const id of ids(W.IFCRELFILLSELEMENT)) {
      const rel = line(id),
        hole = rel.RelatingOpeningElement.value,
        fill = rel.RelatedBuildingElement.value
      fills.set(hole, fills.has(hole) ? -1 : fill)
      if (!parents.has(fill)) parents.set(fill, hole)
    }
    let remaining = 4000000
    function shape(id: number, preserveThickness = false): Shape | null {
      const mesh = api.GetFlatMesh(m, id)
      const xyz: number[] = [],
        indices: number[] = [],
        lo = [Infinity, Infinity, Infinity],
        hi = [-Infinity, -Infinity, -Infinity]
      try {
        for (let k = 0; k < mesh.geometries.size(); k++) {
          const part = mesh.geometries.get(k),
            matrix = part.flatTransformation,
            g = api.GetGeometry(m, part.geometryExpressID)
          try {
            const vertices = api.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize()),
              faces = api.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize())
            remaining -= vertices.length / 6 + faces.length / 3
            if (remaining < 0) throw Error('Geometry limit exceeded. Use a smaller IFC selection.')
            const offset = xyz.length / 3
            for (let i = 0; i < vertices.length; i += 6)
              for (let j = 0; j < 3; j++) {
                const n =
                  1000 *
                  (matrix[j]! * vertices[i]! +
                    matrix[j + 4]! * vertices[i + 1]! +
                    matrix[j + 8]! * vertices[i + 2]! +
                    matrix[j + 12]!)
                if (!Number.isSafeInteger(Math.round(n))) throw Error('Invalid IFC geometry')
                xyz.push(n)
                lo[j] = Math.min(lo[j]!, n)
                hi[j] = Math.max(hi[j]!, n)
              }
            for (const face of faces) indices.push(offset + face)
          } finally {
            g.delete?.()
          }
        }
      } finally {
        mesh.delete?.()
      }
      if (!indices.length) return null
      // Two half-mm faces can encode an odd whole-mm thickness around an
      // integer axis. Snap both together before measuring the triangulation.
      const across = hi[0]! - lo[0]! >= hi[2]! - lo[2]! ? 2 : 0
      const half = (n: number) => Math.abs(n - Math.floor(n) - 0.5) < 0.001
      const paired =
        preserveThickness &&
        half(lo[across]!) &&
        half(hi[across]!) &&
        Math.round(hi[across]! - lo[across]!) % 2 === 1
      lo.fill(Infinity)
      hi.fill(-Infinity)
      for (let i = 0; i < xyz.length; i++) {
        const j = i % 3,
          raw = xyz[i]!
        const n = paired && j === across && half(raw) ? Math.floor(raw) + 0.5 : Math.round(raw)
        xyz[i] = n
        lo[j] = Math.min(lo[j]!, n)
        hi[j] = Math.max(hi[j]!, n)
      }
      let v = 0
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i]! * 3,
          b = indices[i + 1]! * 3,
          c = indices[i + 2]! * 3
        for (let j = 0; j < 3; j++) {
          const k = (j + 1) % 3,
            l = (j + 2) % 3
          v +=
            (xyz[a + j]! - lo[j]!) *
            ((xyz[b + k]! - lo[k]!) * (xyz[c + l]! - lo[l]!) -
              (xyz[b + l]! - lo[l]!) * (xyz[c + k]! - lo[k]!))
        }
      }
      return { xyz, indices, lo, hi, volume: Math.abs(v) / 6e9 }
    }
    const productNames: Record<string,string> = {}
    const products = new Map<number, Product>(),
      seen = new Set(levels.map((l) => l.id))
    let skipped = 0,
      fallback = 0
    const names = [
      'Wall',
      'WallStandardCase',
      'Slab',
      'Door',
      'Window',
      'Stair',
      'StairFlight',
      'Beam',
      'Column',
      'ColumnStandardCase',
      'BeamStandardCase',
      'SlabStandardCase',
      'MemberStandardCase',
      'Pile',
      'Railing',
      'Member',
      'FlowSegment',
      'PipeSegment',
      'DuctSegment',
      'BuildingElementPart',
      'Roof',
      'Covering',
      'CurtainWall',
      'Plate',
      'BuildingElementProxy',
      'Footing',
      'FurnishingElement',
      'Furniture',
      'Space',
    ]
    for (const name of names) {
      const kind = name
        .replace(/StandardCase$/, '')
        .replace('StairFlight', 'Stair')
        .replace(/^(Pipe|Duct)Segment$/, 'FlowSegment')
      const code = api.GetTypeCodeFromName('IFC' + name.toUpperCase())
      if (!code) continue
      for (const express of ids(code)) {
        const entity = line(express)
        const id = String(entity?.GlobalId?.value)
        if (!guid.test(id) || seen.has(id)) throw Error('Invalid or duplicate IFC product GlobalId')
        seen.add(id)
        if (products.size >= 20000) throw Error('Maximum 20,000 reference products')
        const s = shape(express, kind === 'Wall')
        if (!s) {
          skipped++
          continue
        }
        let parent = parents.get(express),
          level = -1
        for (let i = 0; parent && i < 64; i++) {
          level = levels.findIndex((l) => l.express === parent)
          if (level >= 0) break
          parent = parents.get(parent)
        }
        if (level < 0) {
          fallback++
          const z = (kind === 'Slab' ? s.hi[1]! : s.lo[1]!) + 150
          level = 0
          for (const [i, l] of levels.entries()) if (l.elevationMm <= z) level = i
        }
        const label = String(entity.Name?.value ?? entity.Tag?.value ?? '').replace(/[\u0000-\u001f\u2028\u2029]/g, ' ').trim().slice(0,160)
        if(label) productNames[id]=label
        products.set(express, { ...s, id, kind, express, level })
      }
    }
    if (!products.size) throw Error('No supported IFC geometry')
    // Keep authored analytical relationships. Spatial proximity and names never create links.
    const members = new Map<number, string>()
    const models = new Map<number, string>()
    for (const type of [W.IFCSTRUCTURALCURVEMEMBER, W.IFCSTRUCTURALCURVEMEMBERVARYING,
      W.IFCSTRUCTURALSURFACEMEMBER, W.IFCSTRUCTURALSURFACEMEMBERVARYING, W.IFCSTRUCTURALANALYSISMODEL]) {
      for (const key of ids(type)) {
        const id = String(line(key)?.GlobalId?.value)
        if (!guid.test(id) || seen.has(id)) throw Error('Invalid or duplicate analytical GlobalId')
        seen.add(id)
        if (type === W.IFCSTRUCTURALANALYSISMODEL) models.set(key, id)
        else members.set(key, id)
      }
    }
    const membership = new Map<number, Set<string>>()
    for (const key of ids(W.IFCRELASSIGNSTOGROUP)) {
      const rel = line(key), model = models.get(rel.RelatingGroup?.value)
      if (!model) continue
      for (const item of rel.RelatedObjects ?? []) {
        if (!members.has(item.value)) continue
        if (!membership.has(item.value)) membership.set(item.value, new Set())
        membership.get(item.value)!.add(model)
      }
    }
    const analysis: AnalysisLink[] = []
    const linked = new Set<number>(), pairs = new Set<string>()
    function connect(physical:number, analytical:number) {
      const product = products.get(physical), member = members.get(analytical)
      if (!product || !member || pairs.has(product.id + member)) return
      pairs.add(product.id + member)
      linked.add(analytical)
      if (analysis.length >= 50000) throw Error('Too many analytical links')
      analysis.push({globalId:product.id,member,models:[...(membership.get(analytical) ?? [])]})
    }
    if (members.size) {
      for (const key of ids(W.IFCRELASSIGNSTOPRODUCT)) {
        const rel = line(key)
        for (const item of rel.RelatedObjects ?? []) {
          connect(rel.RelatingProduct?.value,item.value)
          connect(item.value,rel.RelatingProduct?.value)
        }
      }
      for (const key of ids(W.IFCRELCONNECTSSTRUCTURALELEMENT)) {
        const rel = line(key)
        connect(rel.RelatingElement?.value,rel.RelatedStructuralMember?.value)
      }
    }
    const groups = new Map<string, ReferenceGroup>(),
      catalog: IFCWallCandidate[] = [],
      records: Imported['products'] = []
    const profileIds:string[]=[]
    const unsupportedReasons: Record<string, string> = {}
    const spacesOnly = Array.from(products.values()).every((p) => p.kind === 'Space')
    for (const p of products.values()) {
      const { level, kind, id, xyz, indices } = p
      if (kind === 'Space' && !spacesOnly) continue
      const storey = levels[level]!
      const holes = new Map<number, Shape>()
      if (kind === 'Wall') {
        for (const h of voids.get(p.express) ?? []) {
          const s = shape(h, true)
          if (s) holes.set(h, s)
        }
        const w = candidate(
          p,
          voids.get(p.express) ?? [],
          holes,
          fills,
          products,
          storey.elevationMm,
        )
        if(w==='Solid volume differs from rectangular wall less cuts'&&!voids.get(p.express)?.length)profileIds.push(p.id)
        if (typeof w === 'string') unsupportedReasons[p.id] = w
        else catalog.push(w)
      }
      const signature = await hash(
        new TextEncoder().encode(
          JSON.stringify([
            xyz,
            indices,
            storey.elevationMm,
            (voids.get(p.express) ?? []).map((h) => products.get(fills.get(h) ?? -1)?.id),
          ]),
        ),
      )
      records.push({ id, kind, storey: storey.id, signature })
      const key = level + kind
      if (!groups.has(key))
        groups.set(key, { level, kind, ids: [], ends: [], xyz: [], indices: [] })
      const group = groups.get(key)!,
        offset = group.xyz.length / 3
      for (let i = 0; i < xyz.length; i++)
        group.xyz.push(xyz[i]! - (i % 3 === 1 ? storey.elevationMm : 0))
      for (const index of indices) group.indices.push(index + offset)
      group.ends.push(group.indices.length)
      group.ids.push(id)
    }
    return {
      digest,
      productNames,
      analysis,
      unlinkedMembers: members.size - linked.size,
      schema,
      levels,
      groups: [...groups.values()],
      catalog,
      profileIds,unsupportedReasons,
      products: records,
      skipped,
      fallback,
    }
  } finally {
    api.CloseModel(m)
  }
}
