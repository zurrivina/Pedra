import maplibregl from 'maplibre-gl'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type { Block, BlockTransform, Route } from '../services/api'
import { fetchBlockModelUrl } from '../services/api'

// WKT helpers

export function parseLineStringZ(wkt: string): [number, number, number][] {
  const match = wkt.match(/LINESTRINGZ\((.+)\)/)
  if (!match) return []
  return match[1].split(',').map(p => {
    const [lon, lat, alt] = p.trim().split(' ').map(Number)
    return [lon, lat, alt] as [number, number, number]
  })
}

export function gradeToColor(grade: string | null | undefined): number {
  if (!grade) return 0xffffff
  const num = parseInt(grade.replace(/\D/g, ''), 10)
  if (num <= 5) return 0x22c55e
  if (num <= 6) return 0xeab308
  if (num <= 7) return 0xf97316
  return 0xef4444
}

// Raise/lower the block if it floats or sinks on the terrain.
const ALT_OFFSET = 0.5

/**
 * A WKT vertex (lng, lat, alt) in the model's local frame: metres east (+x),
 * metres above the lowest route vertex (+y), metres north (-z).
 *
 * That is the frame render()'s T·S matrix expects, so placement happens once
 * per frame instead of being baked into the geometry (baking it and then
 * applying T·S again scales the model by ~2.4e-8 twice: it collapses to a point).
 */
export function toLocalPoint(
  [lng, lat, alt]: [number, number, number],
  origin: [number, number],
  minAlt: number,
): THREE.Vector3 {
  const originMerc = maplibregl.MercatorCoordinate.fromLngLat(origin)
  const merc = maplibregl.MercatorCoordinate.fromLngLat([lng, lat])
  const scale = originMerc.meterInMercatorCoordinateUnits()
  // mercator y grows southward, like glTF's +z: north lands on -z.
  return new THREE.Vector3(
    (merc.x - originMerc.x) / scale,
    alt - minAlt,
    (merc.y - originMerc.y) / scale,
  )
}

/**
 * Model pose in the scene frame (x=east, y=up, z=south): scale, then Euler XYZ
 * rotation (degrees), then translation (east, up, north) in metres. North
 * lands on -z. Null is the identity.
 */
export function transformToMatrix(t: BlockTransform | null | undefined): THREE.Matrix4 {
  if (!t) return new THREE.Matrix4()
  const [e, u, n] = t.translate
  const [rx, ry, rz] = t.rotate.map(THREE.MathUtils.degToRad)
  return new THREE.Matrix4().compose(
    new THREE.Vector3(e, u, -n),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ')),
    new THREE.Vector3(t.scale, t.scale, t.scale),
  )
}

// One loader for the app: meshopt (pure JS/inline wasm, no files to serve)
// decodes the model.opt.glb files from the asset pipeline in AGENTS.md.
// shortcut: no Draco/KTX2 decoders, add them (served locally) when a tile needs them.
const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

export type ModelRequest = { block: Block; routes: Route[] }

export type ModelLayer = {
  layer: maplibregl.CustomLayerInterface
  load(req: ModelRequest): Promise<void>
  clear(): void
  /** Live-preview a pose on the loaded model; routes are GPS-placed and never move. */
  setTransform(t: BlockTransform | null): void
}

export function createModelLayer(map: maplibregl.Map): ModelLayer {
  let renderer: THREE.WebGLRenderer | null = null
  let scene: THREE.Scene | null = null
  let camera: THREE.Camera | null = null
  // Set by load(): the block the current group sits on. render() needs it to
  // know where in the world to put the local scene.
  let sceneOrigin: maplibregl.LngLat | null = null
  let currentGroup: THREE.Group | null = null
  let modelGroup: THREE.Group | null = null
  // Inverse of the transform baked into the loaded .glb (backend/app/glb.py).
  let bakedInverse = new THREE.Matrix4()

  function clear(): void {
    if (currentGroup && scene) {
      currentGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          obj.geometry.dispose()
          const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
          materials.forEach((m) => {
            // Textures are not freed by material.dispose().
            Object.values(m).forEach((v) => {
              if (v instanceof THREE.Texture) v.dispose()
            })
            m.dispose()
          })
        }
      })
      scene.remove(currentGroup)
      currentGroup = null
      modelGroup = null
    }
    sceneOrigin = null
  }

  const customLayer: maplibregl.CustomLayerInterface = {
    id: '3d-model',
    type: 'custom',
    renderingMode: '3d',

    onAdd(map, gl) {
      camera = new THREE.Camera()
      scene = new THREE.Scene()
      // In threejs, y points up - we're rotating the scene such that its y points along maplibre's up.
      scene.rotateX(Math.PI / 2)
      // We now have a scene with (x=east, y=up, z=south): glTF's convention,
      // north on -z. Mirroring z here flips every model east-west.

      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      })
      renderer.autoClear = false
    },

    onRemove() {
      clear()
      renderer?.dispose()
      renderer = null
      scene = null
      camera = null
    },

    render(_gl, args) {
      // Nothing loaded yet: let the map idle instead of repainting forever.
      if (!renderer || !scene || !camera || !sceneOrigin) return

      // Queried every frame so the block stays glued to the terrain while DEM
      // tiles stream in — the basemap is the thing carrying the altitude.
      const originElevation = map.queryTerrainElevation(sceneOrigin) || 0
      const originMerc = maplibregl.MercatorCoordinate.fromLngLat(sceneOrigin, originElevation)
      const scale = originMerc.meterInMercatorCoordinateUnits()

      const m = new THREE.Matrix4().fromArray(args.defaultProjectionData.mainMatrix)
      const l = new THREE.Matrix4()
        .makeTranslation(originMerc.x, originMerc.y, originMerc.z)
        .scale(new THREE.Vector3(scale, -scale, scale))

      camera.projectionMatrix = m.multiply(l)
      renderer.resetState()
      renderer.render(scene, camera)
      // No triggerRepaint here: the map repaints on camera moves and DEM tile
      // loads, so the layer renders on demand instead of looping at 60 fps.
    },
  }

  async function load(req: ModelRequest): Promise<void> {
    clear()

    const { block, routes } = req
    const lng = block.centroid_lng
    const lat = block.centroid_lat
    if (lat == null || lng == null) {
      throw new Error('Block has no centroid')
    }

    const urlModel = await fetchBlockModelUrl(block.id)
    // The file changes on every saved transform: key the URL by it so no cache
    // hands back a .glb baked with an older one.
    const version = encodeURIComponent(JSON.stringify(block.transform ?? null))
    const gltf = await gltfLoader.loadAsync(`${urlModel}${urlModel.includes('?') ? '&' : '?'}v=${version}`)

    if (!scene || !renderer) return // layer removed while loading

    const group = new THREE.Group()

    // Local space: ground at y = 0, origin at the block centroid. The scene
    // root carries the axis swap; render() carries the world placement.
    const model = gltf.scene
    model.position.set(0, ALT_OFFSET, 0)
    model.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      mats.forEach((mat) => {
        mat.side = THREE.DoubleSide
      })
    })
    // Own group so a transform preview moves the model but not the routes. The
    // saved transform is already baked into the file, so it starts as identity.
    const mg = new THREE.Group()
    mg.matrixAutoUpdate = false
    bakedInverse = transformToMatrix(block.transform).invert()
    mg.add(model)
    group.add(mg)
    modelGroup = mg

    // Route lines, in the same local frame as the model.
    const routeAlts = routes.flatMap((r) =>
      r.geometry ? parseLineStringZ(r.geometry).map((p) => p[2]) : [],
    )
    const minRouteAlt = routeAlts.length ? Math.min(...routeAlts) : 0

    routes.forEach((r) => {
      if (!r.geometry) return
      const points = parseLineStringZ(r.geometry)
      if (points.length < 2) return
      const vectors = points.map((p) => toLocalPoint(p, [lng, lat], minRouteAlt))
      const geometry = new THREE.BufferGeometry().setFromPoints(vectors)
      const material = new THREE.LineBasicMaterial({ color: gradeToColor(r.grade) })
      group.add(new THREE.Line(geometry, material))
    })

    scene.add(group)
    currentGroup = group
    sceneOrigin = new maplibregl.LngLat(lng, lat)
    map.triggerRepaint()
  }

  function setTransform(t: BlockTransform | null): void {
    if (!modelGroup) return
    // Undo the baked pose, then apply t: the model shows t until the next load.
    modelGroup.matrix.multiplyMatrices(transformToMatrix(t), bakedInverse)
    modelGroup.matrixWorldNeedsUpdate = true
    map.triggerRepaint()
  }

  return {
    layer: customLayer,
    load,
    clear,
    setTransform,
  }
}
