import * as T from 'three'
import type { stormwater } from '../sdk/stormwater.js'
import type { Study } from './catchment-view.js'
import { roofMeshes } from './catchment-view.js'
export function stormMeshes(
  n: ReturnType<typeof stormwater>[number],
  c: Study,
  study: boolean,
  checks?: { from: string; status: string }[],
) {
  const result: ReturnType<typeof roofMeshes> = []
  if (study) {
    for (const obj of roofMeshes(c, false)) {
      obj.material.transparent = true
      obj.material.opacity = 0.2
      obj.material.depthWrite = false
      result.push(obj)
    }
  }
  const bad = new Set(n.issues.map((i) => i.at))
  for (const p of [...n.pipes, ...n.components]) {
    const g = new T.BufferGeometry()
    const { faces, vertices } = p.mesh
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        faces.flatMap((face) =>
          face.flatMap((i) => {
            const [x, y, z] = vertices[i]!
            return [x, z, -y]
          }),
        ),
        3,
      ),
    )
    g.computeVertexNormals()
    const status =
      checks && 'from' in p
        ? (checks.find((q) => q.from === p.from)?.status ?? 'missing')
        : undefined
    const color = status
      ? status === 'over' || status === 'invalid'
        ? 0xd83821
        : status === 'missing'
          ? 0xef9f20
          : status === 'within'
            ? 0x128980
            : 0x96a3b0
      : 'from' in p
        ? bad.has(p.from) || bad.has(p.to)
          ? 0xcf3726
          : p.installation?.findings.some(
                (v) => v.code !== 'wallCrossing' && v.code !== 'slabCrossing',
              )
            ? 0xc24630
            : p.emergency
              ? 0xe38b20
              : p.installation?.mode === 'embedded'
                ? 0x774fb0
                : p.installation?.mode === 'shaft'
                  ? 0x007e72
                  : p.installation?.mode === 'buried'
                    ? 0x826447
                    : p.areaM2
                      ? 0x1477ac
                      : 0x708796
        : bad.has(p.id)
          ? 0xcf3726
          : p.kind === 'gully'
            ? 0x008878
            : p.kind === 'trap'
              ? 0x965827
              : p.kind === 'outfall'
                ? 0x128363
                : p.kind === 'overflow'
                  ? 0xe38b20
                  : 0x344c61
    result.push(
      new T.Mesh(
        g,
        new T.MeshStandardMaterial({ color: study ? color : 0x476575, side: T.DoubleSide }),
      ),
    )
    result.at(-1)!.userData.routeKey='from' in p?'pipe/'+(p.installation?.id??p.from+'_'+p.to):'node/'+p.id
  }
  if (study)
    for (const {
      id,
      kind,
      point: [x, y, z],
    } of n.nodes) {
      if (!bad.has(id) && kind !== 'inlet' && kind !== 'bend') continue
      const dot = new T.Mesh(
        new T.SphereGeometry(bad.has(id) ? 0.19 : kind === 'bend' ? 0.085 : 0.125),
        new T.MeshStandardMaterial({
          color: bad.has(id) ? 0xd5301e : kind === 'bend' ? 0x355266 : 0x126b99,
        }),
      )
      dot.position.set(x / 1000, z / 1000, -y / 1000)
      dot.userData.routeKey='node/'+id
      result.push(dot)
    }
  return result
}
