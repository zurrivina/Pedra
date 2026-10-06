import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchBlockRoutes, type Block, type Route } from '../services/api'

export default function BlockPanel({ block, onClose }: { block: Block; onClose: () => void }) {
  const [routes, setRoutes] = useState<Route[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    fetchBlockRoutes(block.id)
      .then((data) => {
        if (!cancelled) setRoutes(data)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load routes')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [block.id])

  return (
    <div className="detail-panel">
      <div className="detail-panel-header">
        <h3>{block.name}</h3>
        <button className="detail-panel-close" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <div className="detail-panel-meta">Sector: {block.sector_name ?? block.sector_id}</div>
      <div className="detail-panel-meta">School: {block.school_name ?? block.school_id}</div>

      {block.model_path && (
        <div className="detail-panel-3d-link">
          <Link to={'/blocks/' + encodeURIComponent(block.id) + '/viewer'}>View in 3D</Link>
        </div>
      )}

      {loading ? (
        <div className="detail-panel-loading">Loading routes…</div>
      ) : error ? (
        <div className="detail-panel-error">{error}</div>
      ) : (
        <ul className="detail-panel-list">
          {routes.map((route) => (
            <li key={route.id}>
              <span>{route.name}</span>
              {route.grade && <span className="route-grade">{route.grade}</span>}
            </li>
          ))}
          {routes.length === 0 && <li className="detail-panel-empty">No routes</li>}
        </ul>
      )}
    </div>
  )
}
