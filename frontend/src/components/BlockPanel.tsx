import { useEffect, useState } from 'react'
import { fetchBlockRoutes, type Block, type Route } from '../services/api'

// Inline content of an open block row in InfoPanel: its routes.
export default function BlockPanel({ block }: { block: Block }) {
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
    <div className="info-block">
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
