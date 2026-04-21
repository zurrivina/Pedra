import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { fetchSchools, School } from '../services/api'

export default function SchoolList() {
  const [schools, setSchools] = useState<School[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    (async () => {
      try {
        const data = await fetchSchools()
        setSchools(data)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error')
      }
    })()
  }, [])

  return (
    <div>
      <h2>Schools</h2>
      {error && <div className="error">{error}</div>}
      {schools.length === 0 ? (
        <p>No schools loaded yet.</p>
      ) : (
        <ul>
          {schools.map((school) => (
            <li key={school.id}>
              <Link to={`/schools/${encodeURIComponent(school.id)}`}>
                <strong>{school.name}</strong>
              </Link>{' '}
              (id: {school.id})
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
