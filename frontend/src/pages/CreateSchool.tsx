import { FormEvent, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createSchool } from '../services/api'

export default function CreateSchool() {
  const [id, setId] = useState('')
  const [name, setName] = useState('')
  const [lat, setLat] = useState('')
  const [lng, setLng] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setSuccess(null)
    setLoading(true)

    try {
      await createSchool({ id, name, lat: lat ? Number(lat) : undefined, lng: lng ? Number(lng) : undefined })
      setSuccess('School created successfully.')
      setTimeout(() => navigate('/schools'), 1000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create school')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <h2>Create School</h2>
      <form onSubmit={handleSubmit}>
        <div>
          <label>
            ID
            <input required value={id} onChange={(e) => setId(e.target.value)} />
          </label>
        </div>
        <div>
          <label>
            Name
            <input required value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        </div>
        <div>
          <label>
            Lat
            <input value={lat} onChange={(e) => setLat(e.target.value)} />
          </label>
        </div>
        <div>
          <label>
            Lng
            <input value={lng} onChange={(e) => setLng(e.target.value)} />
          </label>
        </div>
        <button type="submit" disabled={loading}>
          {loading ? 'Creating...' : 'Create'}
        </button>
      </form>
      {success && <div className="success">{success}</div>}
      {error && <div className="error">{error}</div>}
    </div>
  )
}
