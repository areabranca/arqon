import { useEffect, useRef, useState } from 'react'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Scan } from 'lucide-react'
import * as T from 'three'
import { t } from '../web/locale'
import type { Floor, Material, Room } from '../sdk/model'
import type { TileLayout, TilePatterns } from '../sdk/tile-layout'
import { buildTileRoom, disposeTileRoom } from './tile-scene'

type Props = {
  materials: Material[]
  floor: Floor
  room: Room
  layouts: TileLayout[]
  changes: TilePatterns
  active: string
  select: (id: string) => void
}

function preview(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 1000)
  const controls = new OrbitControls(camera, canvas)
  controls.maxPolarAngle = Math.PI / 2 - 0.025
  controls.minPolarAngle = 0.06
  controls.maxZoom = 32
  controls.minZoom = 0.3
  const sky = new T.HemisphereLight(0xffffff, 0xacc4d6, 2.1)
  const sun = new T.DirectionalLight(0xfffaf3, 1.56)
  sun.position.set(4, 7, 5)
  const fill = new T.DirectionalLight(0xffffff, 0.8)
  fill.position.set(-5, 3, -4)
  scene.add(sky, sun, fill)
  let group = new T.Group()
  let key = '',
    radius = 1
  const projection = new T.Vector2()
  let props: Props
  const center = new T.Vector3(),
    eye = new T.Vector3()
  function render() {
    renderer.render(scene, camera)
  }
  function size() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    const extent = Math.max(projection.y, (projection.x * h) / w) * 0.555
    camera.left = (-extent * w) / h
    camera.right = -camera.left
    camera.top = extent
    camera.bottom = -extent
    camera.updateProjectionMatrix()
    render()
  }
  function fit() {
    camera.zoom = 1
    controls.target.copy(center)
    camera.position.copy(center).addScaledVector(eye, radius * 4)
    camera.far = Math.max(1000, 10 * radius)
    controls.update()
    size()
  }
  function show(next: Props) {
    props = next
    const { floor, room, layouts, changes, active } = next
    const model = buildTileRoom(floor, room, layouts, changes, active, next.materials)
    scene.remove(group)
    disposeTileRoom(group)
    group = model
    scene.add(group)
    if (key !== active) {
      key = active
      const bounds = new T.Box3().setFromObject(group)
      bounds.getCenter(center)
      radius = bounds.getSize(new T.Vector3()).length() * 0.5
      let selected: T.Mesh | undefined
      group.traverse((o) => {
        if (o instanceof T.Mesh && o.userData.tileKey === active) selected = o
      })
      if (selected && Math.abs(selected.getWorldDirection(eye).y) < 0.7) {
        // Prefer a view that also shows the adjoining wall and its openings.
        const up = new T.Vector3(0, 1, 0)
        const sides = [0.57, -0.57, 0.8, -0.8].map((angle) => {
          const direction = eye.clone().applyAxisAngle(up, angle)
          let score = 2 * direction.dot(eye)
          group.children.forEach((wall) => {
            if (wall === selected?.parent || !wall.userData.hasOpening) return
            score += Math.max(0, direction.dot(wall.getWorldDirection(new T.Vector3())))
          })
          return { direction, score }
        })
        eye.copy(sides.sort((a, b) => b.score - a.score)[0]!.direction)
        eye.y = 0.47
      } else eye.set(0.55, 1.16, 1)
      eye.normalize()
      // Fit the projected room, including the high corners of angled walls.
      const right = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), eye).normalize()
      const up = new T.Vector3().crossVectors(eye, right)
      const extents = new T.Box2()
      const point = new T.Vector3(),
        uv = new T.Vector2()
      group.traverse((o) => {
        if (!(o instanceof T.Mesh)) return
        const pos = o.geometry.getAttribute('position')
        for (let i = 0; i < pos.count; i++) {
          point.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).sub(center)
          extents.expandByPoint(uv.set(point.dot(right), point.dot(up)))
        }
      })
      extents.getSize(projection)
      extents.getCenter(uv)
      center.addScaledVector(right, uv.x).addScaledVector(up, uv.y)
      fit()
    } else render()
  }
  const pointer = new T.Vector2()
  function start(e: PointerEvent) {
    pointer.set(e.clientX, e.clientY)
  }
  function pick(e: MouseEvent) {
    if (pointer.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 4) return
    const rect = canvas.getBoundingClientRect()
    const ray = new T.Raycaster()
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      camera,
    )
    const id = ray.intersectObject(group, true)[0]?.object.userData.tileKey
    if (id) props.select(id)
  }
  canvas.addEventListener('pointerdown', start)
  canvas.addEventListener('click', pick)
  controls.addEventListener('change', render)
  const observer = new ResizeObserver(size)
  observer.observe(canvas)
  return {
    fit,
    show,
    dispose() {
      observer.disconnect()
      canvas.removeEventListener('pointerdown', start)
      canvas.removeEventListener('click', pick)
      controls.removeEventListener('change', render)
      controls.dispose()
      disposeTileRoom(group)
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}

export function TileRoom(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<ReturnType<typeof preview> | null>(null)
  const [unavailable, fail] = useState(false)
  useEffect(() => {
    try {
      view.current = preview(canvas.current!)
    } catch {
      fail(true)
    }
    return () => {
      view.current?.dispose()
      view.current = null
    }
  }, [])
  useEffect(() => {
    try {
      view.current?.show(props)
    } catch {
      fail(true)
    }
  }, [props])
  return (
    <div className="tile-room">
      <canvas
        ref={canvas}
        aria-label={t('3D room with tile joints', 'Compartimento 3D com juntas')}
      />
      {unavailable ? (
        <p role="alert">
          {t(
            '3D unavailable. Inspect the 2D layout.',
            'Vista 3D indisponível. Consulte a paginação em 2D.',
          )}
        </p>
      ) : (
        <button
          aria-label={t('Fit room', 'Enquadrar compartimento')}
          onClick={() => view.current?.fit()}
        >
          <Scan />
        </button>
      )}
    </div>
  )
}
