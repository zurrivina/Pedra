import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchSectors, Sector } from '../services/api'

export default function SectorList() {
  const [sectors, setSectors] = useState<Sector[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    (async () => {
      try {
        const data = await fetchSectors()
        setSectors(data)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error')
      }
    })()
  }, [])

  if (error) return <div className="error">{error}</div>

  return (
    <div>
      <h1>Sectors</h1>
      <ul>
        {sectors.map(sector => (
          <li key={sector.id}>
            <Link to={`/sectors/${sector.id}`}>{sector.name}</Link> (School: {sector.school_id})
          </li>
        ))}
      </ul>
      <Link to="/schools">← Back to schools</Link>
    </div>
  )
}