import { useState } from 'react'
import { importFromFilesystem } from '../services/api'

export default function Sync() {
  const [status, setStatus] = useState<string>('No sync performed yet.')
  const [error, setError] = useState<string | null>(null)

  const handleSync = async () => {
    setError(null)
    setStatus('Sync in progress...')
    try {
      const result = await importFromFilesystem()
      setStatus(`Imported: ${JSON.stringify(result.imported)}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
      setStatus('Sync failed.')
    }
  }

  return (
    <div>
      <h2>Import 3D Models / Metadata</h2>
      <p>Checks the backend 3dmodels folder and creates schools/sectors/blocks in the database.</p>
      <button onClick={handleSync}>Run Import</button>
      <p>{status}</p>
      {error && <div className="error">{error}</div>}
    </div>
  )
}
