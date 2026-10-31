import { useState } from 'react'
import { importFromFilesystem } from '../services/api'

export default function SyncPanel({ onClose }: { onClose: () => void }) {
  const [status, setStatus] = useState<string>('No sync performed yet.')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSync = async () => {
    setError(null)
    setStatus('Sync in progress...')
    setLoading(true)
    try {
      const result = await importFromFilesystem()
      setStatus(`Imported: ${JSON.stringify(result.imported)}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
      setStatus('Sync failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-panel">
      <div className="detail-panel-header">
        <h2>Import 3D Models / Metadata</h2>
        <button className="detail-panel-close" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <p>Checks the backend 3dmodels folder and creates schools/sectors/blocks in the database.</p>
      <button onClick={handleSync} disabled={loading}>
        {loading ? 'Syncing...' : 'Run Import'}
      </button>
      <p>{status}</p>
      {error && <div className="error">{error}</div>}
    </div>
  )
}
