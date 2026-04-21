import { useParams, Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { fetchSectorById, Sector } from '../services/api'
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

export default function SectorDetail() {
  const { sectorId } = useParams<{ sectorId: string }>()
  const [sector, setSector] = useState<Sector | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!sectorId) return

    ;(async () => {
      try {
        const data = await fetchSectorById(decodeURIComponent(sectorId))
        setSector(data)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error')
      }
    })()
  }, [sectorId])

  if (error) return <div className="error">{error}</div>

  if (!sector) return <div>Loading sector...</div>

  const center: [number, number] = sector.lat && sector.lng ? [sector.lat, sector.lng] : [0, 0]
  const zoom = sector.lat && sector.lng ? 13 : 2

  return (
    <div>
      <h2>{sector.name}</h2>
      <p>ID: {sector.id}</p>
      <p>School ID: {sector.school_id}</p>
      <p>Created: {sector.created_at ?? 'N/A'}</p>
      <div style={{ height: '400px', width: '100%' }}>
        <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          />
          {sector.lat && sector.lng && (
            <Marker position={[sector.lat, sector.lng]}>
              <Popup>{sector.name}</Popup>
            </Marker>
          )}
        </MapContainer>
      </div>
      <Link to="/sectors">← Back to sectors</Link>
    </div>
  )
}