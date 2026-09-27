import { useParams, Link } from 'react-router-dom'
import { useEffect, useState, useRef } from 'react'
import { fetchBlockById, fetchBlockMetadata, Block } from '../services/api'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'

export default function BlockDetail() {
  const { blockId } = useParams<{ blockId: string }>()
  const [block, setBlock] = useState<Block | null>(null)
  const [metadata, setMetadata] = useState<Record<string, unknown> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const mapContainer = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)

  useEffect(() => {
    if (!blockId) return

    ;(async () => {
      try {
        const blockData = await fetchBlockById(decodeURIComponent(blockId))
        setBlock(blockData)
        try {
          const meta = await fetchBlockMetadata(decodeURIComponent(blockId))
          setMetadata(meta)
        } catch {
          // Metadata not available
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error')
      }
    })()
  }, [blockId])

  useEffect(() => {
    if (!block || !mapContainer.current || mapRef.current) return

    const center: [number, number] = block.centroid_lat && block.centroid_lng ? [block.centroid_lng, block.centroid_lat] : [0, 0]
    const zoom = block.centroid_lat && block.centroid_lng ? 13 : 2

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
      center,
      zoom,
    })

    if (block.centroid_lat && block.centroid_lng) {
      new maplibregl.Marker()
        .setLngLat([block.centroid_lng, block.centroid_lat])
        .setPopup(new maplibregl.Popup().setText(block.name))
        .addTo(map)
    }

    mapRef.current = map

    return () => { map.remove(); mapRef.current = null }
  }, [block])

  if (error) return <div className="error">{error}</div>
  if (!block) return <div>Loading block...</div>

  return (
    <div>
      <h2>{block.name}</h2>
      <p>ID: {block.id}</p>
      <p>Sector ID: {block.sector_id}</p>
      <p>School ID: {block.school_id}</p>
      <p>Model Path: {block.model_path ?? 'N/A'}</p>
      {block.model_path && (
        <p><Link to={`/blocks/${encodeURIComponent(block.id!)}/viewer`}>Ver en 3D</Link></p>
      )}
      <p>Created: {block.created_at ?? 'N/A'}</p>
      {metadata && (
        <div>
          <h3>Metadata</h3>
          <pre>{JSON.stringify(metadata, null, 2)}</pre>
        </div>
      )}
      <div ref={mapContainer} style={{ height: '400px', width: '100%' }} />
      <Link to="/blocks">← Back to blocks</Link>
    </div>
  )
}
