import { useParams, Link } from 'react-router-dom'
import { useEffect, useState, useRef } from 'react'
import { fetchBlockById, fetchBlockRoutes, Block, Route } from '../services/api'
import { parseLineStringZ, gradeToColor } from '../services/wkt'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'

export default function BlockViewer() {
  const { blockId } = useParams<{ blockId: string }>()
  const [block, setBlock] = useState<Block | null>(null)
  const [routes, setRoutes] = useState<Route[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const mapContainer = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)

  useEffect(() => {
    if (!blockId) return
    const id = decodeURIComponent(blockId)
    ;(async () => {
      try {
        const [blockData, routesData] = await Promise.all([
          fetchBlockById(id),
          fetchBlockRoutes(id),
        ])
        setBlock(blockData)
        setRoutes(routesData)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error')
      } finally {
        setLoading(false)
      }
    })()
  }, [blockId])

  const hasLocation =
    block != null && block.centroid_lat != null && block.centroid_lng != null

  useEffect(() => {
    if (!block || !mapContainer.current || mapRef.current) return
    if (block.centroid_lat == null || block.centroid_lng == null) return

    const lat = block.centroid_lat
    const lng = block.centroid_lng

    // The API carries no model altitude and the basemap is a flat sea-level
    // plane, so absolute GPS heights (≈87m AMSL) would float everything near
    // the horizon and break zooming. Anchor the model at ground and draw the
    // routes relative to the lowest route point so both share the same plane.
    const routeAlts = routes.flatMap(r =>
      r.geometry ? parseLineStringZ(r.geometry).map(p => p[2]) : [])
    const baseAlt = routeAlts.length ? Math.min(...routeAlts) : 0

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
      center: [lng, lat],
      zoom: 17,
      pitch: 60,
      bearing: 0,
      canvasContextAttributes: { antialias: true },
    })

    // ponytail: store layer state in closure — CustomLayerInterface doesn't allow extra props
    let renderer: THREE.WebGLRenderer | null = null
    let scene: THREE.Scene | null = null
    let camera: THREE.Camera | null = null
    let disposed = false

    const customLayer: maplibregl.CustomLayerInterface = {
      id: '3d-model',
      type: 'custom',
      renderingMode: '3d',
      onAdd(map) {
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
          context: map.getCanvas().getContext('webgl2')!,
          antialias: true,
        })
        renderer.autoClear = false

        if (!block.model_path) return

        // Static files live at the server origin, NOT under /api/v1
        const tileBaseUrl = new URL('/static/3dmodels/', import.meta.env.VITE_API_URL || 'http://localhost:10000').href
        const loader = new GLTFLoader()
        loader.setDRACOLoader(new DRACOLoader())
        // The .glb carries KTX2/Basis textures; decoder + transcoder ship with three
        loader.setKTX2Loader(new KTX2Loader().detectSupport(renderer))
        loader.load(
          `${tileBaseUrl}${block.model_path}/tiles/0/0/0/0.glb`,
          (gltf) => {
            if (disposed || !scene) return
            const modelAsMercator = maplibregl.MercatorCoordinate.fromLngLat([lng, lat], 0)
            const modelScale = modelAsMercator.meterInMercatorCoordinateUnits()
            gltf.scene.applyMatrix4(
              new THREE.Matrix4()
                .makeTranslation(modelAsMercator.x, modelAsMercator.y, modelAsMercator.z)
                .scale(new THREE.Vector3(modelScale, -modelScale, modelScale))
                // This pipeline's GLBs carry a root Rx(-90°) (Z-up->Y-up); without
                // the extra Rx(180°) the model lands 14m underground, hidden by
                // the basemap. Net result matches MapLibre's official T·S·Rx(90°).
                .multiply(new THREE.Matrix4().makeRotationX(Math.PI))
            )
            // The placement matrix mirrors (det < 0), which inverts winding;
            // without DoubleSide the front faces get culled and the mesh looks
            // full of holes.
            gltf.scene.traverse((o) => {
              const mesh = o as THREE.Mesh
              if (!mesh.isMesh) return
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
              mats.forEach((m) => { m.side = THREE.DoubleSide })
            })
            scene.add(gltf.scene)
          },
          undefined,
          (err) => console.error('Failed to load .glb:', err)
        )

        routes.forEach(r => {
          if (!r.geometry || !scene) return
          const points = parseLineStringZ(r.geometry)
          if (points.length < 2) return
          // Route vertices in absolute mercator units, matching the GLB placement
          const vectors = points.map(([lon, lat, alt]) => {
            const m = maplibregl.MercatorCoordinate.fromLngLat([lon, lat], alt - baseAlt)
            return new THREE.Vector3(m.x, m.y, m.z)
          })
          const geometry = new THREE.BufferGeometry().setFromPoints(vectors)
          const material = new THREE.LineBasicMaterial({ color: gradeToColor(r.grade) })
          scene.add(new THREE.Line(geometry, material))
        })
      },
      render(_gl, args) {
        if (!renderer || !scene || !camera) return
        camera.projectionMatrix = new THREE.Matrix4().fromArray(args.defaultProjectionData.mainMatrix)
        renderer.resetState()
        renderer.render(scene, camera)
      },
    }

    // addLayer must wait for the style to load — MapLibre throws otherwise
    map.on('load', () => {
      if (disposed) return
      map.addLayer(customLayer)
    })
    mapRef.current = map

    return () => {
      disposed = true
      map.remove()
      mapRef.current = null
      scene?.traverse(obj => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          obj.geometry.dispose()
          const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
          materials.forEach(m => m.dispose())
        }
      })
      renderer?.dispose()
    }
  }, [block, routes])

  if (error) return <div className="error">{error}</div>
  if (loading) return <div>Loading viewer...</div>
  if (!block) return <div>Block not found</div>

  return (
    <div>
      <h2>3D Viewer: {block.name}</h2>
      <Link to={`/blocks/${encodeURIComponent(block.id!)}`}>← Back to block</Link>
      {hasLocation ? (
        <div ref={mapContainer} style={{ height: 'calc(100vh - 120px)', width: '100%' }} />
      ) : (
        <div>This block has no location data</div>
      )}
    </div>
  )
}
