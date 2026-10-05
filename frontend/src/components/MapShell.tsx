import { useEffect, useRef, useState, useCallback } from 'react'
import maplibregl, { GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { fetchSchools, fetchSectors, fetchBlocks, type School, type Sector, type Block, importFromFilesystem } from '../services/api'
import { layerForZoom, ZOOM_BANDS, derivePositions, OSM_STYLE } from '../map/mapData'
import { useAuth } from '../hooks/useAuth'
import LoginPanel from './LoginPanel'

type ActivePanel = 'login' | 'create-school' | 'create-sector' | 'create-block' | 'sync' | null

export default function MapShell() {
  const { isAuthenticated, signOut } = useAuth()
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [schools, setSchools] = useState<School[]>([])
  const [sectors, setSectors] = useState<Sector[]>([])
  const [blocks, setBlocks] = useState<Block[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isMapLoaded, setIsMapLoaded] = useState(false)
  const [activePanel, setActivePanel] = useState<ActivePanel>(null)
  const [syncLoading, setSyncLoading] = useState(false)
  const [syncMessage, setSyncMessage] = useState<string | null>(null)

  const dataRef = useRef<{ schools: School[]; sectors: Sector[]; blocks: Block[] }>({
    schools: [],
    sectors: [],
    blocks: [],
  })
  const hasFittedRef = useRef(false)
  const mountedRef = useRef(true)

  // Effect A: keep dataRef in sync with state (declare FIRST)
  useEffect(() => {
    dataRef.current = { schools, sectors, blocks }
  }, [schools, sectors, blocks])

  const fetchData = useCallback(async () => {
    setLoadError(null)
    try {
      const [schoolsData, sectorsData, blocksData] = await Promise.all([
        fetchSchools(),
        fetchSectors(),
        fetchBlocks(),
      ])
      if (mountedRef.current) {
        setSchools(schoolsData)
        setSectors(sectorsData)
        setBlocks(blocksData)
      }
    } catch (err) {
      if (mountedRef.current) {
        setLoadError(err instanceof Error ? err.message : 'Failed to load data')
      }
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    fetchData()
    return () => {
      mountedRef.current = false
    }
  }, [fetchData])

  const retry = useCallback(() => {
    fetchData()
  }, [fetchData])

  const handleSync = async () => {
    setSyncLoading(true)
    setSyncMessage(null)
    try {
      const result = await importFromFilesystem()
      setSyncMessage(`Imported: ${JSON.stringify(result.imported)}`)
      fetchData()
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : 'Sync failed')
    } finally {
      setSyncLoading(false)
    }
  }

  const initializeLayers = useCallback((map: maplibregl.Map) => {
    // Add sources
    map.addSource('src-schools', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    map.addSource('src-sectors', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    map.addSource('src-blocks', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })

    // School layers
    map.addLayer({
      id: 'layer-schools-circle',
      type: 'circle',
      source: 'src-schools',
      paint: {
        'circle-radius': 8,
        'circle-color': '#3b82f6',
        'circle-stroke-width': 2,
        'circle-stroke-color': '#ffffff',
      },
      layout: { visibility: 'none' },
    })
    map.addLayer({
      id: 'layer-schools-label',
      type: 'symbol',
      source: 'src-schools',
      layout: {
        'text-field': ['get', 'name'],
        'text-size': 12,
        'text-offset': [0, 1.5],
        'text-anchor': 'top',
        visibility: 'none',
      },
      paint: {
        'text-color': '#1f2937',
        'text-halo-color': '#ffffff',
        'text-halo-width': 1,
      },
    })

    // Sector layers
    map.addLayer({
      id: 'layer-sectors-circle',
      type: 'circle',
      source: 'src-sectors',
      paint: {
        'circle-radius': 8,
        'circle-color': '#22c55e',
        'circle-stroke-width': 2,
        'circle-stroke-color': '#ffffff',
      },
      layout: { visibility: 'none' },
    })
    map.addLayer({
      id: 'layer-sectors-label',
      type: 'symbol',
      source: 'src-sectors',
      layout: {
        'text-field': ['get', 'name'],
        'text-size': 12,
        'text-offset': [0, 1.5],
        'text-anchor': 'top',
        visibility: 'none',
      },
      paint: {
        'text-color': '#1f2937',
        'text-halo-color': '#ffffff',
        'text-halo-width': 1,
      },
    })

    // Block layers
    map.addLayer({
      id: 'layer-blocks-circle',
      type: 'circle',
      source: 'src-blocks',
      paint: {
        'circle-radius': 6,
        'circle-color': '#f59e0b',
        'circle-stroke-width': 2,
        'circle-stroke-color': '#ffffff',
      },
      layout: { visibility: 'none' },
    })
    map.addLayer({
      id: 'layer-blocks-label',
      type: 'symbol',
      source: 'src-blocks',
      layout: {
        'text-field': ['get', 'name'],
        'text-size': 11,
        'text-offset': [0, 1.2],
        'text-anchor': 'top',
        visibility: 'none',
      },
      paint: {
        'text-color': '#1f2937',
        'text-halo-color': '#ffffff',
        'text-halo-width': 1,
      },
    })

    // Click handlers
    map.on('click', 'layer-schools-circle', (e) => {
      const feature = e.features?.[0]
      if (feature?.properties?.id) {
        const positions = derivePositions(dataRef.current.blocks)
        const pos = positions.schools.get(feature.properties.id as string)
        if (pos) {
          map.flyTo({
            center: [pos.lng, pos.lat],
            zoom: ZOOM_BANDS.schoolsMax + 1,
          })
        }
      }
    })

    map.on('click', 'layer-sectors-circle', (e) => {
      const feature = e.features?.[0]
      if (feature?.properties?.id) {
        const positions = derivePositions(dataRef.current.blocks)
        const pos = positions.sectors.get(feature.properties.id as string)
        if (pos) {
          map.flyTo({
            center: [pos.lng, pos.lat],
            zoom: ZOOM_BANDS.sectorsMax + 1,
          })
        }
      }
    })

    map.on('click', 'layer-blocks-circle', () => {
      // No-op placeholder — task 5 wires block navigation
    })

    // Change cursor on hover
    map.on('mouseenter', 'layer-schools-circle', () => {
      map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', 'layer-schools-circle', () => {
      map.getCanvas().style.cursor = ''
    })
    map.on('mouseenter', 'layer-sectors-circle', () => {
      map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', 'layer-sectors-circle', () => {
      map.getCanvas().style.cursor = ''
    })
    map.on('mouseenter', 'layer-blocks-circle', () => {
      map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', 'layer-blocks-circle', () => {
      map.getCanvas().style.cursor = ''
    })
  }, [])

  const updateLayerData = useCallback((map: maplibregl.Map) => {
    const { schools: currentSchools, sectors: currentSectors, blocks: currentBlocks } = dataRef.current
    const positions = derivePositions(currentBlocks)

    // Build GeoJSON for schools
    const schoolFeatures = currentSchools
      .map((school) => {
        const pos = positions.schools.get(school.id)
        if (!pos) return null
        return {
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [pos.lng, pos.lat] },
          properties: { id: school.id, name: school.name },
        }
      })
      .filter((f): f is NonNullable<typeof f> => f !== null)

    // Build GeoJSON for sectors
    const sectorFeatures = currentSectors
      .map((sector) => {
        const pos = positions.sectors.get(sector.id)
        if (!pos) return null
        return {
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [pos.lng, pos.lat] },
          properties: { id: sector.id, name: sector.name },
        }
      })
      .filter((f): f is NonNullable<typeof f> => f !== null)

    // Build GeoJSON for blocks
    const blockFeatures = currentBlocks
      .filter((block) => block.centroid_lat != null && block.centroid_lng != null)
      .map((block) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [block.centroid_lng!, block.centroid_lat!] },
        properties: { id: block.id, name: block.name },
      }))

    ;(map.getSource('src-schools') as GeoJSONSource)?.setData({ type: 'FeatureCollection', features: schoolFeatures })
    ;(map.getSource('src-sectors') as GeoJSONSource)?.setData({ type: 'FeatureCollection', features: sectorFeatures })
    ;(map.getSource('src-blocks') as GeoJSONSource)?.setData({ type: 'FeatureCollection', features: blockFeatures })

    // Fit bounds on first load if we have positioned blocks
    if (!hasFittedRef.current && blockFeatures.length > 0) {
      const coords = blockFeatures.map((f) => f.geometry.coordinates)
      const minLng = Math.min(...coords.map((c) => c[0]))
      const maxLng = Math.max(...coords.map((c) => c[0]))
      const minLat = Math.min(...coords.map((c) => c[1]))
      const maxLat = Math.max(...coords.map((c) => c[1]))
      const bounds = new maplibregl.LngLatBounds(
        [minLng, minLat],
        [maxLng, maxLat]
      )
      map.fitBounds(bounds, { padding: 50, duration: 0 })
      hasFittedRef.current = true
    }
  }, [])

  const updateLayerVisibilities = useCallback((map: maplibregl.Map) => {
    const zoom = map.getZoom()
    const band = layerForZoom(zoom)

    const visibilities: Record<string, 'visible' | 'none'> = {
      'layer-schools-circle': band === 'schools' ? 'visible' : 'none',
      'layer-schools-label': band === 'schools' ? 'visible' : 'none',
      'layer-sectors-circle': band === 'sectors' ? 'visible' : 'none',
      'layer-sectors-label': band === 'sectors' ? 'visible' : 'none',
      'layer-blocks-circle': band === 'blocks' ? 'visible' : 'none',
      'layer-blocks-label': band === 'blocks' ? 'visible' : 'none',
    }

    for (const [layerId, visibility] of Object.entries(visibilities)) {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visibility)
      }
    }
  }, [])

  // Initialize map (deps [])
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: OSM_STYLE,
      center: [-3.7, 40.4],
      zoom: 5,
    })

    mapRef.current = map

    map.on('load', () => {
      setIsMapLoaded(true)
      initializeLayers(map)
      updateLayerData(map)
      updateLayerVisibilities(map)
    })

    map.on('zoomend', () => {
      updateLayerVisibilities(map)
    })

    return () => {
      map.remove()
      mapRef.current = null
      setIsMapLoaded(false)
    }
  }, [initializeLayers, updateLayerData, updateLayerVisibilities])

  // Data-push effect (declare LAST)
  useEffect(() => {
    if (mapRef.current && isMapLoaded) {
      updateLayerData(mapRef.current)
      updateLayerVisibilities(mapRef.current)
    }
  }, [schools, sectors, blocks, isMapLoaded, updateLayerData, updateLayerVisibilities])

  const isEmpty = schools.length === 0 && sectors.length === 0 && blocks.length === 0 && !loadError

  return (
    <div className="map-shell">
      <div ref={mapContainerRef} className="map-container" />
      {loadError && (
        <div className="error-banner">
          <span>Failed to load map data: {loadError}</span>
          <button onClick={retry}>Retry</button>
        </div>
      )}
      {isEmpty && !loadError && (
        <div className="empty-state">
          <span>No data — import from 3dmodels/</span>
          {isAuthenticated && (
            <button className="sync-button" onClick={handleSync} disabled={syncLoading}>
              {syncLoading ? 'Syncing...' : 'Sync'}
            </button>
          )}
          {syncMessage && <div className="sync-message">{syncMessage}</div>}
        </div>
      )}

      {/* Anonymous: login button on right edge */}
      {!isAuthenticated && (
        <button className="login-button" onClick={() => setActivePanel('login')}>
          Login
        </button>
      )}

      {/* Authenticated: admin top bar */}
      {isAuthenticated && (
        <div className="admin-bar">
          <button onClick={() => setActivePanel('create-school')}>Create school</button>
          <button onClick={() => setActivePanel('create-sector')}>Create sector</button>
          <button onClick={() => setActivePanel('create-block')}>Create block</button>
          <button onClick={() => setActivePanel('sync')}>Sync</button>
          <button className="logout-button" onClick={signOut}>Logout</button>
        </div>
      )}

      {/* Overlay panel */}
      {activePanel === 'login' && (
        <div className="overlay-panel">
          <LoginPanel onClose={() => setActivePanel(null)} />
        </div>
      )}
    </div>
  )
}