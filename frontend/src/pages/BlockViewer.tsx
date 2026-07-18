import { useParams, Link } from 'react-router-dom'
import { useEffect, useState, useRef } from 'react'
import { fetchBlockById, fetchBlockRoutes, Block, Route } from '../services/api'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

function parseLineStringZ(wkt: string): [number, number, number][] {
  const match = wkt.match(/LINESTRINGZ\((.+)\)/)
  if (!match) return []
  return match[1].split(',').map(p => {
    const [lon, lat, alt] = p.trim().split(' ').map(Number)
    return [lon, lat, alt] as [number, number, number]
  })
}

function gradeToColor(grade: string | null | undefined): number {
  if (!grade) return 0xffffff
  const num = parseInt(grade.replace(/\D/g, ''), 10)
  if (num <= 5) return 0x22c55e
  if (num <= 6) return 0xeab308
  if (num <= 7) return 0xf97316
  return 0xef4444
}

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

  useEffect(() => {
    if (!block || !mapContainer.current || mapRef.current) return

    const lng = block.lng ?? 0
    const lat = block.lat ?? 0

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

        if (!block.model_path) return

        const tileBaseUrl = `${import.meta.env.VITE_API_URL || 'http://localhost:10000'}/static/3dmodels/`
        const loader = new GLTFLoader()
        loader.load(
          `${tileBaseUrl}${block.model_path}/tiles/0/0/0/0.glb`,
          (gltf) => {
            const modelAsMercator = maplibregl.MercatorCoordinate.fromLngLat([lng, lat], 0)
            const modelScale = modelAsMercator.meterInMercatorCoordinateUnits()
            gltf.scene.applyMatrix4(
              new THREE.Matrix4()
                .makeTranslation(modelAsMercator.x, modelAsMercator.y, modelAsMercator.z)
                .scale(new THREE.Vector3(modelScale, -modelScale, modelScale))
            )
            scene!.add(gltf.scene)
          },
          undefined,
          (err) => console.error('Failed to load .glb:', err)
        )

        const originMercator = maplibregl.MercatorCoordinate.fromLngLat([lng, lat], 0)

        routes.forEach(r => {
          if (!r.geometry || !scene) return
          const points = parseLineStringZ(r.geometry)
          if (points.length < 2) return
          const vectors = points.map(([lon, lat, alt]) => {
            const m = maplibregl.MercatorCoordinate.fromLngLat([lon, lat], alt)
            return new THREE.Vector3(
              m.x - originMercator.x,
              m.z,
              -(m.y - originMercator.y)
            )
          })
          const geometry = new THREE.BufferGeometry().setFromPoints(vectors)
          const material = new THREE.LineBasicMaterial({ color: gradeToColor(r.grade), linewidth: 2 })
          scene.add(new THREE.Line(geometry, material))
        })

        renderer = new THREE.WebGLRenderer({
          canvas: map.getCanvas(),
          context: map.getCanvas().getContext('webgl2')!,
          antialias: true,
        })
        renderer.autoClear = false
      },
      render(_gl, args) {
        if (!renderer || !scene || !camera) return
        camera.projectionMatrix = new THREE.Matrix4().fromArray(args.defaultProjectionData.mainMatrix)
        renderer.resetState()
        renderer.render(scene, camera)
      },
    }

    map.addLayer(customLayer)
    mapRef.current = map

    return () => { map.remove(); mapRef.current = null }
  }, [block, routes])

  if (error) return <div className="error">{error}</div>
  if (loading) return <div>Loading viewer...</div>
  if (!block) return <div>Block not found</div>

  return (
    <div>
      <h2>3D Viewer: {block.name}</h2>
      <Link to={`/blocks/${encodeURIComponent(block.id!)}`}>← Back to block</Link>
      <div ref={mapContainer} style={{ height: 'calc(100vh - 120px)', width: '100%' }} />
    </div>
  )
}
