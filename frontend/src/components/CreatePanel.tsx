import { FormEvent, useState } from 'react'
import { createSchool, createSector, createBlock } from '../services/api'

type Field = { key: string; label: string; required?: boolean }
type Values = Record<string, string>

function CreatePanel({ noun, fields, submit, onClose }: {
  noun: string
  fields: Field[]
  submit: (values: Values) => Promise<unknown>
  onClose: () => void
}) {
  const [values, setValues] = useState<Values>({})
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const Noun = noun[0].toUpperCase() + noun.slice(1)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setSuccess(null)
    setLoading(true)

    try {
      await submit(values)
      setSuccess(`${Noun} created successfully.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to create ${noun}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-panel">
      <div className="detail-panel-header">
        <h2>Create {Noun}</h2>
        <button className="detail-panel-close" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <form onSubmit={handleSubmit}>
        {fields.map(({ key, label, required }) => (
          <div key={key}>
            <label>
              {label}
              <input
                required={required}
                value={values[key] ?? ''}
                onChange={(e) => setValues({ ...values, [key]: e.target.value })}
                disabled={loading}
              />
            </label>
          </div>
        ))}
        <button type="submit" disabled={loading}>
          {loading ? 'Creating...' : 'Create'}
        </button>
      </form>
      {success && <div className="success">{success}</div>}
      {error && <div className="error">{error}</div>}
    </div>
  )
}

type PanelProps = { onClose: () => void }

export function CreateSchoolPanel({ onClose }: PanelProps) {
  return (
    <CreatePanel
      noun="school"
      onClose={onClose}
      fields={[
        { key: 'id', label: 'ID', required: true },
        { key: 'name', label: 'Name', required: true },
      ]}
      submit={({ id = '', name = '' }) => createSchool({ id, name })}
    />
  )
}

export function CreateSectorPanel({ onClose }: PanelProps) {
  return (
    <CreatePanel
      noun="sector"
      onClose={onClose}
      fields={[
        { key: 'id', label: 'ID', required: true },
        { key: 'schoolId', label: 'School ID', required: true },
        { key: 'name', label: 'Name', required: true },
      ]}
      submit={({ id = '', schoolId = '', name = '' }) => createSector({ id, school_id: schoolId, name })}
    />
  )
}

export function CreateBlockPanel({ onClose }: PanelProps) {
  return (
    <CreatePanel
      noun="block"
      onClose={onClose}
      fields={[
        { key: 'id', label: 'ID', required: true },
        { key: 'sectorId', label: 'Sector ID', required: true },
        { key: 'schoolId', label: 'School ID', required: true },
        { key: 'name', label: 'Name', required: true },
        { key: 'lat', label: 'Lat' },
        { key: 'lng', label: 'Lng' },
        { key: 'modelPath', label: 'Model Path' },
      ]}
      submit={({ id = '', sectorId = '', schoolId = '', name = '', lat, lng, modelPath }) =>
        createBlock({
          id,
          sector_id: sectorId,
          school_id: schoolId,
          name,
          centroid_lat: lat ? Number(lat) : undefined,
          centroid_lng: lng ? Number(lng) : undefined,
          model_path: modelPath || undefined,
        })
      }
    />
  )
}
