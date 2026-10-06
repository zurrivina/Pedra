import { FormEvent, useState } from 'react'
import { createBlock } from '../services/api'

export default function CreateBlockPanel({ onClose }: { onClose: () => void }) {
  const [id, setId] = useState('')
  const [sectorId, setSectorId] = useState('')
  const [schoolId, setSchoolId] = useState('')
  const [name, setName] = useState('')
  const [lat, setLat] = useState('')
  const [lng, setLng] = useState('')
  const [modelPath, setModelPath] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setSuccess(null)
    setLoading(true)

    try {
      await createBlock({
        id,
        sector_id: sectorId,
        school_id: schoolId,
        name,
        centroid_lat: lat ? Number(lat) : undefined,
        centroid_lng: lng ? Number(lng) : undefined,
        model_path: modelPath || undefined,
      })
      setSuccess('Block created successfully.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create block')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-panel">
      <div className="detail-panel-header">
        <h2>Create Block</h2>
        <button className="detail-panel-close" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <form onSubmit={handleSubmit}>
        <div>
          <label>
            ID
            <input required value={id} onChange={(e) => setId(e.target.value)} disabled={loading} />
          </label>
        </div>
        <div>
          <label>
            Sector ID
            <input required value={sectorId} onChange={(e) => setSectorId(e.target.value)} disabled={loading} />
          </label>
        </div>
        <div>
          <label>
            School ID
            <input required value={schoolId} onChange={(e) => setSchoolId(e.target.value)} disabled={loading} />
          </label>
        </div>
        <div>
          <label>
            Name
            <input required value={name} onChange={(e) => setName(e.target.value)} disabled={loading} />
          </label>
        </div>
        <div>
          <label>
            Lat
            <input value={lat} onChange={(e) => setLat(e.target.value)} disabled={loading} />
          </label>
        </div>
        <div>
          <label>
            Lng
            <input value={lng} onChange={(e) => setLng(e.target.value)} disabled={loading} />
          </label>
        </div>
        <div>
          <label>
            Model Path
            <input value={modelPath} onChange={(e) => setModelPath(e.target.value)} disabled={loading} />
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
