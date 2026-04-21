import { useParams, Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { fetchSchoolById, School } from '../services/api'
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

export default function SchoolDetail() {
  const { schoolId } = useParams<{ schoolId: string }>()
  const [school, setSchool] = useState<School | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!schoolId) return

    ;(async () => {
      try {
        const data = await fetchSchoolById(decodeURIComponent(schoolId))
        setSchool(data)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error')
      }
    })()
  }, [schoolId])

  if (error) return <div className="error">{error}</div>

  if (!school) return <div>Loading school...</div>

  const center: [number, number] = school.lat && school.lng ? [school.lat, school.lng] : [0, 0]
  const zoom = school.lat && school.lng ? 13 : 2

  return (
    <div>
      <h2>{school.name}</h2>
      <p>ID: {school.id}</p>
      <p>Created: {school.created_at ?? 'N/A'}</p>
      <div style={{ height: '400px', width: '100%' }}>
        <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          />
          {school.lat && school.lng && (
            <Marker position={[school.lat, school.lng]}>
              <Popup>{school.name}</Popup>
            </Marker>
          )}
        </MapContainer>
      </div>
      <Link to="/schools">← Back to schools</Link>
    </div>
  )
}
