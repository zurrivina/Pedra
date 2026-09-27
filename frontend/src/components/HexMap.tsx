import { useEffect, useMemo, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { aggregateCells, cellToPolygon } from '../services/h3geo'

export type HexEntry = {
  id: string
  name: string
  h3Indices: (string | null | undefined)[]
}

type StyleKey = 'dark' | 'satellite' | 'pnoa'

const STYLE_LABEL: Record<StyleKey, string> = {
  dark: 'Dark',
  satellite: 'Satellite',
  pnoa: 'PNOA',
}

const RASTER_STYLE = (tiles: string[]): maplibregl.StyleSpecification => ({
  version: 8,
  sources: { base: { type: 'raster', tiles, tileSize: 256 } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#0b0f14' } },
    { id: 'base', type: 'raster', source: 'base' },
  ],
})

const TILES: Record<StyleKey, string[]> = {
  dark: ['https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'],
  satellite: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
  pnoa: ['https://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=orto&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg'],
}

const ENTRY_COLORS = ['#22d3ee', '#a78bfa', '#f472b6', '#34d399', '#fbbf24', '#f87171', '#60a5fa']

function buildFill(styleKey: StyleKey): maplibregl.StyleSpecification {
  return RASTER_STYLE(TILES[styleKey])
}

export default function HexMap({ entries, onSelect }: { entries: HexEntry[]; onSelect?: (id: string) => void }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [styleKey, setStyleKey] = useState<StyleKey>('dark')

  const features = useMemo<GeoJSON.Feature[]>(() => {
    const polygons: GeoJSON.Feature[] = []
    entries.forEach((entry, i) => {
      const cells = aggregateCells(entry.h3Indices)
      cells.forEach(cell => {
        polygons.push({
          type: 'Feature',
          properties: { id: entry.id, name: entry.name, color: ENTRY_COLORS[i % ENTRY_COLORS.length] },
          geometry: { type: 'Polygon', coordinates: [cellToPolygon(cell)] },
        })
      })
    })
    return polygons
  }, [entries])

  const applyFill = () => {
    const map = mapRef.current
    if (!map || features.length === 0) return
    if (!map.isStyleLoaded()) {
      map.once('idle', applyFill)
      return
    }
    if (map.getSource('hexes')) {
      map.removeLayer('hex-outline').removeLayer('hex-fill').removeSource('hexes')
    }
    map.addSource('hexes', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features },
    })
    map.addLayer({ id: 'hex-fill', type: 'fill', source: 'hexes', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.6 } })
    map.addLayer({ id: 'hex-outline', type: 'line', source: 'hexes', paint: { 'line-color': '#ffffff', 'line-width': 1 } })

    map.off('click', 'hex-fill', clickHandler)
    map.on('click', 'hex-fill', clickHandler)

    if (features.length > 0) {
      const coords: [number, number][] = []
      features.forEach(f => {
        const ring = (f.geometry as GeoJSON.Polygon).coordinates[0] as [number, number][]
        ring.forEach(p => coords.push(p))
      })
      if (coords.length) {
        map.fitBounds(coords.reduce<[[number, number], [number, number]]>(
          (b, p) => [[Math.min(b[0][0], p[0]), Math.min(b[0][1], p[1])], [Math.max(b[1][0], p[0]), Math.max(b[1][1], p[1])]],
          [[coords[0][0], coords[0][1]], [coords[0][0], coords[0][1]]],
        ), { padding: 60, maxZoom: 16 })
      }
    }
  }

  const clickHandler = (e: maplibregl.MapMouseEvent) => {
    const map = mapRef.current
    if (!map) return
    const feature = map.queryRenderedFeatures(e.point).find(f => f.source === 'hexes')
    const id = feature?.properties?.id as string | undefined
    if (id) onSelect?.(id)
  }

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildFill(styleKey),
      center: [-3.7, 40.4],
      zoom: 5,
    })
    map.addControl(new maplibregl.NavigationControl(), 'top-right')
    mapRef.current = map
    map.on('load', applyFill)
    return () => { map.remove(); mapRef.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.setStyle(buildFill(styleKey))
    map.once('idle', applyFill)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [styleKey])

  useEffect(() => {
    if (mapRef.current) applyFill()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [features])

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        {(Object.keys(STYLE_LABEL) as StyleKey[]).map(key => (
          <button key={key} onClick={() => setStyleKey(key)}
            style={{ padding: '4px 12px', cursor: 'pointer', fontWeight: styleKey === key ? 700 : 400 }}>
            {STYLE_LABEL[key]}
          </button>
        ))}
      </div>
      <div ref={containerRef} style={{ height: 400, width: '100%' }} />
    </div>
  )
}
