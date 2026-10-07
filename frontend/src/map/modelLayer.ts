import maplibregl from 'maplibre-gl'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type { Block, Route } from '../services/api'
import { parseLineStringZ, gradeToColor } from '../services/wkt'

export function blockGlbUrl(block: Block): string | null {
  return block.model_path
    ? `${new URL('/static/3dmodels/', import.meta.env.VITE_API_URL || 'http://localhost:10000').href}${block.model_path}/tiles/0/0/0/0.glb`
    : null
}

export type ModelRequest = { block: Block; routes: Route[] }

export type ModelLayer = {
  layer: maplibregl.CustomLayerInterface
  load(req: ModelRequest): Promise<void>
  clear(): void
}

export function createModelLayer(map: maplibregl.Map): ModelLayer {
  let renderer: THREE.WebGLRenderer | null = null
  let scene: THREE.Scene | null = null
  let camera: THREE.Camera | null = null
  let currentGroup: THREE.Group | null = null
  let disposed = false

  const customLayer: maplibregl.CustomLayerInterface = {
    id: '3d-model',
    type: 'custom',
    renderingMode: '3d',
    onAdd(map, gl) {
      scene = new THREE.Scene()
      camera = new THREE.Camera()

      const light = new THREE.DirectionalLight(0xffffff, 1)
      light.position.set(0, -70, 100).normalize()
      scene.add(light)
      const light2 = new THREE.DirectionalLight(0xffffff, 1)
      light2.position.set(0, 70, 100).normalize()
      scene.add(light2)

      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      })
      renderer.autoClear = false
    },
    onRemove(map, gl) {
      void map
      void gl
      if (currentGroup) {
        currentGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
            obj.geometry.dispose()
            const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
            materials.forEach((m) => m.dispose())
          }
        })
        scene?.remove(currentGroup)
        currentGroup = null
      }
      renderer?.dispose()
      renderer = null
      scene = null
      camera = null
      disposed = true
    },
    render(_gl, args) {
      if (!renderer || !scene || !camera) return
      camera.projectionMatrix = new THREE.Matrix4().fromArray(args.defaultProjectionData.mainMatrix)
      renderer.resetState()
      renderer.render(scene, camera)
      map.triggerRepaint()
    },
  }

  async function load(req: ModelRequest): Promise<void> {
    clear()

    const { block, routes } = req
    const lat = block.centroid_lat
    const lng = block.centroid_lng

    if (lat == null || lng == null) {
      throw new Error('Block has no centroid')
    }

    const url = blockGlbUrl(block)
    if (!url) {
      throw new Error('Block has no model_path')
    }

    const loader = new GLTFLoader()
    loader.setDRACOLoader(new DRACOLoader())
    // The .glb carries KTX2/Basis textures; decoder + transcoder ship with three
    loader.setKTX2Loader(new KTX2Loader().detectSupport(renderer!))
    // Required for GLBs using EXT_meshopt_compression
    loader.setMeshoptDecoder(MeshoptDecoder)

    const gltf = await loader.loadAsync(url)

    if (disposed || !scene) return

    const group = new THREE.Group()

    // Compute route base altitude (lowest vertex across all routes) before placing model
    const routeAlts = routes.flatMap((r) =>
      r.geometry ? parseLineStringZ(r.geometry).map((p) => p[2]) : [],
    )
    const minRouteAlt = routeAlts.length ? Math.min(...routeAlts) : 0

    // Terrain-anchored placement math
    const elevation = map.queryTerrainElevation([lng, lat]) ?? 0
    const mercator = maplibregl.MercatorCoordinate.fromLngLat([lng, lat], elevation)
    const scale = mercator.meterInMercatorCoordinateUnits()

    const matrix = new THREE.Matrix4()
      .makeTranslation(mercator.x, mercator.y, mercator.z)
      .scale(new THREE.Vector3(scale, -scale, scale))
      // This pipeline's GLBs carry a root Rx(-90°) (Z-up->Y-up); without
      // the extra Rx(180°) the model lands 14m underground, hidden by
      // the basemap. Net result matches MapLibre's official T·S·Rx(90°).
      .multiply(new THREE.Matrix4().makeRotationX(Math.PI))

    gltf.scene.applyMatrix4(matrix)

    // The placement matrix mirrors (det < 0), which inverts winding;
    // without DoubleSide the front faces get culled and the mesh looks
    // full of holes.
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      mats.forEach((m) => {
        m.side = THREE.DoubleSide
      })
    })

    group.add(gltf.scene)

    // Route lines
    routes.forEach((r) => {
      if (!r.geometry) return
      const points = parseLineStringZ(r.geometry)
      if (points.length < 2) return
      // Route vertices in absolute mercator units, matching the GLB placement.
      // Absolute GPS heights (~87 m AMSL) would float everything near the horizon,
      // so routes are drawn relative to the lowest route point on the terrain-anchored model.
      const vectors = points.map(([lon, lat, alt]) => {
        const m = maplibregl.MercatorCoordinate.fromLngLat([lon, lat], elevation + alt - minRouteAlt)
        return new THREE.Vector3(m.x, m.y, m.z)
      })
      const geometry = new THREE.BufferGeometry().setFromPoints(vectors)
      const material = new THREE.LineBasicMaterial({ color: gradeToColor(r.grade) })
      group.add(new THREE.Line(geometry, material))
    })

    scene.add(group)
    currentGroup = group
    map.triggerRepaint()
  }

  function clear(): void {
    if (currentGroup && scene) {
      currentGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          obj.geometry.dispose()
          const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
          materials.forEach((m) => m.dispose())
        }
      })
      scene.remove(currentGroup)
      currentGroup = null
    }
  }

  return {
    layer: customLayer,
    load,
    clear,
  }
}