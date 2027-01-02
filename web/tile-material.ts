import * as T from 'three'
import type { TilePattern } from '../sdk/tile-layout.js'
import { tileAngle } from '../sdk/tile-angle.js'

type Projection =
  | { kind: 'floor'; x: number; y: number }
  | { kind: 'wall'; base: number; width: number; reverse: boolean }
  | { kind: 'local' }

/**
 * Map the grid onto the actual finish mesh. Openings, room boundaries and
 * section planes already clip this mesh. Never map joints onto slab edges.
 * The local projection receives dimensions already rotated by arrangeTiles.
 */
export function tileGrid(
  mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>,
  size: [number, number],
  pattern: TilePattern | undefined,
  frame: Projection,
) {
  const { xMm = 0, yMm = 0, jointMm = 0, rotation = 0 } = pattern ?? {}
  const { swap, cos, sin } = tileAngle(rotation)
  const [w, h] = swap && frame.kind !== 'local' ? [size[1], size[0]] : size
  if (Math.min(w, h) <= jointMm) return
  const positions = mesh.geometry.getAttribute('position')
  const normals = mesh.geometry.getAttribute('normal')
  const uv = new T.BufferAttribute(new Float32Array(positions.count * 3), 3)
  const v = new T.Vector3()
  mesh.updateMatrix()
  for (let i = 0; i < positions.count; i++) {
    v.fromBufferAttribute(positions, i)
    if (frame.kind === 'floor') {
      v.applyMatrix4(mesh.matrix)
      const x = v.x - frame.x,
        y = -v.z - frame.y
      v.fromBufferAttribute(normals, i).transformDirection(mesh.matrix)
      uv.setXYZ(i, x, y, v.y > 0.99 ? 1 : 0)
    } else if (frame.kind === 'wall') {
      uv.setXYZ(
        i,
        frame.reverse ? frame.width - v.x : v.x,
        v.y - frame.base,
        Math.abs(normals.getZ(i)) > 0.99 ? 1 : 0,
      )
    } else uv.setXYZ(i, v.x, v.y, 1)
  }
  mesh.geometry.setAttribute('tileCoord', uv)
  const mat = mesh.material
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.tilePitch = { value: new T.Vector2(w + jointMm, h + jointMm) }
    shader.uniforms.tileStart = { value: new T.Vector2(xMm, yMm) }
    shader.uniforms.tileDirection = { value: new T.Vector2(cos, sin) }
    shader.uniforms.tileJoint = { value: jointMm }
    shader.vertexShader =
      'attribute vec3 tileCoord; varying vec3 vTile;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        'vTile=tileCoord;\n#include <project_vertex>',
      )
    shader.fragmentShader =
      `
      varying vec3 vTile;
      uniform vec2 tilePitch;
      uniform vec2 tileStart;
      uniform vec2 tileDirection;
      uniform float tileJoint;
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 offset=vTile.xy*1000.0-tileStart;
      vec2 tilePoint=vec2(dot(offset,tileDirection),dot(offset,vec2(-tileDirection.y,tileDirection.x)));
      vec2 period=mod(tilePoint+0.5*tileJoint,tilePitch);
      vec2 dist=min(period,tilePitch-period);
      vec2 pixel=max(fwidth(tilePoint),vec2(0.0001));
      // Hairlines keep subpixel joints legible. Suppress aliasing when far away.
      vec2 edge=clamp((max(vec2(0.5*tileJoint),pixel*0.52)-dist)/pixel+0.5,0.0,1.0);
      edge*=1.0-smoothstep(vec2(0.12),vec2(0.32),pixel/tilePitch);
      outgoingLight=mix(outgoingLight,vec3(0.053,0.081,0.091),max(edge.x,edge.y)*vTile.z);
      #include <opaque_fragment>
    `,
      )
  }
  mat.customProgramCacheKey = () => 'arqon-tile-grid'
}
