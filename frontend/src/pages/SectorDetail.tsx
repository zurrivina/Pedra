import { useParams, Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { fetchSectorById, Sector } from '../services/api'
// ponytail: leaflet removed, map placeholder until three.js/maplibre integration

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

  return (
    <div>
      <h2>{sector.name}</h2>
      <p>ID: {sector.id}</p>
      <p>School ID: {sector.school_id}</p>
      <p>Created: {sector.created_at ?? 'N/A'}</p>
      <div style={{ height: '400px', width: '100%', background: '#eee', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        Map placeholder — 3D viewer coming soon
      </div>
      <Link to="/sectors">← Back to sectors</Link>
    </div>
  )
}