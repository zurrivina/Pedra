import { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import maplibregl, { GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { fetchSchools, fetchSectors, fetchBlocks, fetchBlockRoutes, type School, type Sector, type Block, importFromFilesystem } from '../services/api'
import { resForZoom, resBand, groupCells, cellsToGeoJSON, menuFor, TERRAIN_STYLE, minZoomForBand, type ResBand, type MapCell, type EntityRef, type Names } from '../map/mapData'
import type { Selected } from '../map/browse'
import { createModelLayer } from '../map/modelLayer'
import { latLngToCell } from 'h3-js'
import { useAuth } from '../hooks/useAuth'
import LoginPanel from './LoginPanel'
import CreateSchoolPanel from './CreateSchoolPanel'
import CreateSectorPanel from './CreateSectorPanel'
import CreateBlockPanel from './CreateBlockPanel'
import SyncPanel from './SyncPanel'
import HexelMenu from './HexelMenu'
import InfoPanel from './InfoPanel'

type ActivePanel = 'login' | 'create-school' | 'create-sector' | 'create-block' | 'sync' | null

const HIT_PX = 24
// Close enough to inspect a block's textured model (maxZoom is 24).
const BLOCK_ZOOM = 21

export default function MapShell() {
  const { isAuthenticated, isAdmin, username, signOut } = useAuth()
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const modelLayerRef = useRef<ReturnType<typeof createModelLayer> | null>(null)
  const [schools, setSchools] = useState<School[]>([])
  const [sectors, setSectors] = useState<Sector[]>([])
  const [blocks, setBlocks] = useState<Block[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isMapLoaded, setIsMapLoaded] = useState(false)
  const [activePanel, setActivePanel] = useState<ActivePanel>(null)
  const [syncLoading, setSyncLoading] = useState(false)
  const [syncMessage, setSyncMessage] = useState<string | null>(null)

  const [selected, setSelected] = useState<Selected>(null)

  const [menu, setMenu] = useState<{ x: number; y: number; cell: MapCell } | null>(null)
  const [loadedBlock, setLoadedBlock] = useState<Block | null>(null)
  const [modelError, setModelError] = useState<string | null>(null)

  const resRef = useRef<number | null>(null)
  const dataRef = useRef<{ schools: School[]; sectors: Sector[]; blocks: Block[] }>({
    schools: [],
    sectors: [],
    blocks: [],
  })
  const namesRef = useRef<Names>({ sectors: {}, schools: {} })
  const hasFittedRef = useRef(false)
  const mountedRef = useRef(true)
  const prevPanelRef = useRef<ActivePanel>(null)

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

  const names = useMemo<Names>(() => ({
    sectors: Object.fromEntries(sectors.map((s) => [s.id, s.name])),
    schools: Object.fromEntries(schools.map((s) => [s.id, s.name])),
  }), [sectors, schools])

  useEffect(() => {
    namesRef.current = names
  }, [names])

  useEffect(() => {
    dataRef.current = { schools, sectors, blocks }
  }, [schools, sectors, blocks])

  useEffect(() => {
    if (!isAuthenticated) setActivePanel(null)
  }, [isAuthenticated])

  useEffect(() => {
    const prev = prevPanelRef.current
    prevPanelRef.current = activePanel
    if (prev !== null && prev !== 'login' && activePanel === null) fetchData()
  }, [activePanel, fetchData])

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

  const rebuildHexelLayer = useCallback((map: maplibregl.Map, res: number) => {
    const cells = groupCells(dataRef.current.blocks, res, namesRef.current)
    const source = map.getSource('hexel-source') as GeoJSONSource | undefined
    if (source) {
      source.setData(cellsToGeoJSON(cells))
    }
  }, [])

  const initializeLayers = useCallback((map: maplibregl.Map) => {
    map.addSource('hexel-source', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })

    map.addLayer({
      id: 'hexel-fill',
      type: 'fill',
      source: 'hexel-source',
      paint: {
        'fill-color': ['match', ['get', 'kind'], 'block', '#f59e0b', 'sector', '#22c55e', '#3b82f6'],
        'fill-opacity': 0.15,
      },
    })

    map.addLayer({
      id: 'hexel-line',
      type: 'line',
      source: 'hexel-source',
      paint: {
        'line-color': ['match', ['get', 'kind'], 'block', '#f59e0b', 'sector', '#22c55e', '#3b82f6'],
        'line-width': 1.5,
      },
    })

    map.addLayer({
      id: 'hexel-label',
      type: 'symbol',
      source: 'hexel-source',
      layout: {
        'text-field': ['get', 'label'],
        'text-size': 11,
        'text-anchor': 'center',
      },
      paint: {
        'text-color': '#1f2937',
        'text-halo-color': '#ffffff',
        'text-halo-width': 1,
      },
    })

    const modelLayer = createModelLayer(map)
    modelLayerRef.current = modelLayer
    map.addLayer(modelLayer.layer)
    map.triggerRepaint()
  }, [])

  const handleMapLoad = useCallback((map: maplibregl.Map) => {
    setIsMapLoaded(true)
    initializeLayers(map)

    const res = resForZoom(map.getZoom(), map.getCenter().lat)
    resRef.current = res
    rebuildHexelLayer(map, res)

    const { blocks: currentBlocks } = dataRef.current
    const blockFeatures = currentBlocks
      .filter((block) => block.centroid_lat != null && block.centroid_lng != null)
      .map((block) => [block.centroid_lng!, block.centroid_lat!])

    if (!hasFittedRef.current && blockFeatures.length > 0) {
      const coords = blockFeatures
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleZoomMove = useCallback((map: maplibregl.Map) => {
    const res = resForZoom(map.getZoom(), map.getCenter().lat)
    if (res !== resRef.current) {
      resRef.current = res
      rebuildHexelLayer(map, res)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleClick = useCallback((e: maplibregl.MapMouseEvent) => {
    if (!mapRef.current) return
    const map = mapRef.current

    const res = resRef.current ?? 15
    const cellH3 = latLngToCell(e.lngLat.lat, e.lngLat.lng, res)
    const cells = groupCells(dataRef.current.blocks, res, namesRef.current)
    const cell = cells.find((c) => c.h3 === cellH3)

    if (cell && cell.entities.length > 0) {
      setMenu({ x: e.point.x, y: e.point.y, cell })
      return
    }

    if (resBand(res) === 'blocks') {
      const blocksWithCentroid = dataRef.current.blocks.filter(
        (b) => b.centroid_lat != null && b.centroid_lng != null
      )
      let nearest: { block: Block; dist: number } | null = null
      for (const block of blocksWithCentroid) {
        const p = map.project([block.centroid_lng!, block.centroid_lat!])
        const dist = Math.hypot(p.x - e.point.x, p.y - e.point.y)
        if (!nearest || dist < nearest.dist) {
          nearest = { block, dist }
        }
      }
      if (nearest && nearest.dist <= HIT_PX) {
        const matchCell = cells.find((c) =>
          c.entities.some((ent) => ent.kind === 'block' && ent.id === nearest!.block.id)
        )
        if (matchCell) {
          setMenu({ x: e.point.x, y: e.point.y, cell: matchCell })
          return
        }
      }
    }
    setMenu(null)
  }, [])

  const handleMoveStart = useCallback(() => {
    setMenu(null)
  }, [])

  // Fit the given points, but never below the zoom where the next band's hexels show.
  const flyToPoints = useCallback((points: [number, number][], nextBand: ResBand) => {
    const map = mapRef.current
    if (!map || points.length === 0) return
    const bounds = points.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(points[0], points[0]))
    // Points are centroids and hexels extend past them, so keep a 20% canvas margin per side.
    const { clientWidth: w, clientHeight: h } = map.getContainer()
    const camera = map.cameraForBounds(bounds, {
      padding: { top: h * 0.2, bottom: h * 0.2, left: w * 0.2, right: w * 0.2 },
    })
    const center = bounds.getCenter()
    const minZ = minZoomForBand(nextBand, center.lat)
    const spread = bounds.getEast() !== bounds.getWest() || bounds.getNorth() !== bounds.getSouth()
    map.flyTo({ center, zoom: Math.max(spread && camera?.zoom != null ? camera.zoom : 0, minZ) })
  }, [])

  const onZoomTo = useCallback((entity: EntityRef) => {
    const owned = dataRef.current.blocks.filter((b) =>
      b.centroid_lat != null && b.centroid_lng != null &&
      (entity.kind === 'block' ? b.id === entity.id : entity.kind === 'sector' ? b.sector_id === entity.id : b.school_id === entity.id))
    const points = owned.map((b) => [b.centroid_lng!, b.centroid_lat!] as [number, number])
    flyToPoints(points.length ? points : [[entity.lng, entity.lat]], entity.kind === 'school' ? 'sectors' : 'blocks')
    setMenu(null)
  }, [flyToPoints])

  const onLoadModel = useCallback(async (block: Block) => {
    setModelError(null)
    try {
      const routes = await fetchBlockRoutes(block.id)
      await modelLayerRef.current?.load({ block, routes })
      setLoadedBlock(block)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load model'
      setModelError(msg)
      setLoadedBlock(null)
    }
  }, [])

  const onDetail = useCallback((block: Block) => {
    setSelected({ kind: 'block', block })
    setMenu(null)
  }, [])

  const onCloseMenu = useCallback(() => {
    setMenu(null)
  }, [])

  const handleUnloadModel = useCallback(() => {
    modelLayerRef.current?.clear()
    setLoadedBlock(null)
    setModelError(null)
  }, [])

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: TERRAIN_STYLE,
      center: [-8.9, 43.32],
      zoom: 13,
      pitch: 30,
      maxPitch: 90,
      // MapLibre's hard cap; the default 22 stops short of the textured model.
      maxZoom: 24,
    })

    mapRef.current = map

    map.addControl(
      new maplibregl.NavigationControl({
        visualizePitch: true,
        showZoom: true,
        showCompass: true
      }),
    )
    map.addControl(
        new maplibregl.TerrainControl({
            source: 'terrainSource',
            exaggeration: 1
        })
    );

    // Named handlers so we can unregister the exact same functions
    const onLoad = () => handleMapLoad(map)
    const onZoomEnd = () => handleZoomMove(map)
    const onMoveEnd = () => handleZoomMove(map)
    const onClick = (e: maplibregl.MapMouseEvent) => handleClick(e)
    const onMoveStart = () => handleMoveStart()

    map.on('load', onLoad)
    map.on('zoomend', onZoomEnd)
    map.on('moveend', onMoveEnd)
    map.on('click', onClick)
    map.on('movestart', onMoveStart)

    return () => {
      map.off('load', onLoad)
      map.off('zoomend', onZoomEnd)
      map.off('moveend', onMoveEnd)
      map.off('click', onClick)
      map.off('movestart', onMoveStart)
      modelLayerRef.current?.clear()
      map.remove()
      mapRef.current = null
      setIsMapLoaded(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (mapRef.current && isMapLoaded) {
      const res = resForZoom(mapRef.current.getZoom(), mapRef.current.getCenter().lat)
      resRef.current = res
      rebuildHexelLayer(mapRef.current, res)
    }
  }, [schools, sectors, blocks, isMapLoaded, rebuildHexelLayer])

  const isEmpty = schools.length === 0 && sectors.length === 0 && blocks.length === 0 && !loadError

  const centroidsOf = (list: Block[]) =>
    list
      .filter((b) => b.centroid_lat != null && b.centroid_lng != null)
      .map((b) => [b.centroid_lng!, b.centroid_lat!] as [number, number])

  const handlePickSchool = useCallback((school: School) => {
    flyToPoints(centroidsOf(blocks.filter((b) => b.school_id === school.id)), 'sectors')
    setSelected({ kind: 'school', school })
  }, [blocks, flyToPoints])

  const handlePickSector = useCallback((sector: Sector) => {
    flyToPoints(centroidsOf(blocks.filter((b) => b.sector_id === sector.id)), 'blocks')
    setSelected({ kind: 'sector', sector })
  }, [blocks, flyToPoints])

  const handlePickBlock = useCallback((block: Block) => {
    if (mapRef.current && block.centroid_lng != null && block.centroid_lat != null) {
      mapRef.current.flyTo({ center: [block.centroid_lng, block.centroid_lat], zoom: BLOCK_ZOOM })
    }
    setSelected({ kind: 'block', block })
  }, [])

  // Back to the school list: zoom out until school hexels show again (one zoom below the sectors band).
  const handleBrowseRoot = useCallback(() => {
    const map = mapRef.current
    if (map) {
      const maxZ = minZoomForBand('sectors', map.getCenter().lat) - 1
      if (map.getZoom() > maxZ) map.flyTo({ zoom: maxZ })
    }
    setSelected(null)
  }, [])

  const handleBrowseBlock = useCallback((block: Block) => {
    handlePickBlock(block)
    if (block.model_path) onLoadModel(block)
  }, [handlePickBlock, onLoadModel])

  // Folding an open block row in the Info panel (going up a level) also unloads its model.
  const leavingBlock = <A extends unknown[]>(fn: (...args: A) => void) => (...args: A) => {
    if (selected?.kind === 'block') handleUnloadModel()
    fn(...args)
  }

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
          {isAdmin && (
            <button className="sync-button" onClick={handleSync} disabled={syncLoading}>
              {syncLoading ? 'Syncing...' : 'Sync'}
            </button>
          )}
          {syncMessage && <div className="sync-message">{syncMessage}</div>}
        </div>
      )}

      {!isAuthenticated && (
        <button className="login-button" onClick={() => setActivePanel('login')}>
          Login
        </button>
      )}

      {isAuthenticated && (
        <div className="admin-bar">
          {isAdmin ? (
            <>
              <button onClick={() => setActivePanel('create-school')}>Create school</button>
              <button onClick={() => setActivePanel('create-sector')}>Create sector</button>
              <button onClick={() => setActivePanel('create-block')}>Create block</button>
              <button onClick={() => setActivePanel('sync')}>Sync</button>
            </>
          ) : (
            username && <span>{username}</span>
          )}
          <button className="logout-button" onClick={signOut}>Logout</button>
        </div>
      )}

      {activePanel === 'login' && (
        <div className="overlay-panel">
          <LoginPanel onClose={() => setActivePanel(null)} />
        </div>
      )}
      {activePanel === 'create-school' && (
        <div className="overlay-panel">
          <CreateSchoolPanel onClose={() => setActivePanel(null)} />
        </div>
      )}
      {activePanel === 'create-sector' && (
        <div className="overlay-panel">
          <CreateSectorPanel onClose={() => setActivePanel(null)} />
        </div>
      )}
      {activePanel === 'create-block' && (
        <div className="overlay-panel">
          <CreateBlockPanel onClose={() => setActivePanel(null)} />
        </div>
      )}
      {activePanel === 'sync' && (
        <div className="overlay-panel">
          <SyncPanel onClose={() => setActivePanel(null)} />
        </div>
      )}

      <InfoPanel
        schools={schools}
        sectors={sectors}
        blocks={blocks}
        selected={selected}
        onPickSchool={leavingBlock(handlePickSchool)}
        onPickSector={leavingBlock(handlePickSector)}
        onPickBlock={handleBrowseBlock}
        onClear={leavingBlock(handleBrowseRoot)}
      />

      {menu && (
        <HexelMenu
          menu={menuFor(menu.cell, dataRef.current.blocks)}
          x={menu.x}
          y={menu.y}
          onZoomTo={onZoomTo}
          onLoadModel={onLoadModel}
          onDetail={onDetail}
          onClose={onCloseMenu}
        />
      )}

      {loadedBlock && (
        <div className="model-chip">
          <span>{loadedBlock.name}</span>
          <button onClick={handleUnloadModel} aria-label="Descargar modelo">✕</button>
        </div>
      )}

      {modelError && <div className="model-error">{modelError}</div>}
    </div>
  )
}