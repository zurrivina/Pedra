import { useParams, Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { fetchBlockById, fetchBlockMetadata, Block } from '../services/api'
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

export default function BlockDetail() {
  const { blockId } = useParams<{ blockId: string }>()
  const [block, setBlock] = useState<Block | null>(null)
  const [metadata, setMetadata] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!blockId) return

    ;(async () => {
      try {
        const blockData = await fetchBlockById(decodeURIComponent(blockId))
        setBlock(blockData)
        try {
          const meta = await fetchBlockMetadata(decodeURIComponent(blockId))
          setMetadata(meta)
        } catch (metaErr) {
          // Metadata not available, that's ok
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error')
      }
    })()
  }, [blockId])

  if (error) return <div className="error">{error}</div>

  if (!block) return <div>Loading block...</div>

  const center: [number, number] = block.lat && block.lng ? [block.lat, block.lng] : [0, 0]
  const zoom = block.lat && block.lng ? 13 : 2

  return (
    <div>
      <h2>{block.name}</h2>
      <p>ID: {block.id}</p>
      <p>Sector ID: {block.sector_id}</p>
      <p>School ID: {block.school_id}</p>
      <p>Model Path: {block.model_path ?? 'N/A'}</p>
      <p>Created: {block.created_at ?? 'N/A'}</p>
      {metadata && (
        <div>
          <h3>Metadata</h3>
          <pre>{JSON.stringify(metadata, null, 2)}</pre>
        </div>
      )}
      <div style={{ height: '400px', width: '100%' }}>
        <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          />
          {block.lat && block.lng && (
            <Marker position={[block.lat, block.lng]}>
              <Popup>{block.name}</Popup>
            </Marker>
          )}
        </MapContainer>
      </div>
      <Link to="/blocks">← Back to blocks</Link>
    </div>
  )
}