import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError, createRoute, deleteRoute, fetchBlockRoutes, updateRoute, type Block, type Route, type RouteInput } from '../services/api'
import { parseLineStringZ } from '../map/modelLayer'

const FIELDS = ['name', 'grade', 'grade_ss', 'length', 'height'] as const
type FormValues = Record<(typeof FIELDS)[number], string>

// eslint-disable-next-line react-refresh/only-export-components -- pure helpers kept next to their only consumer
export const vertexCount = (wkt?: string | null) => (wkt ? parseLineStringZ(wkt).length : 0)

// eslint-disable-next-line react-refresh/only-export-components
export function routeErrorMessage(err: unknown): string {
  if (err instanceof ApiError && err.status === 409) return 'A problem with that name already exists in this block'
  return err instanceof Error ? err.message : 'Request failed'
}

// eslint-disable-next-line react-refresh/only-export-components
export function toRouteInput(v: FormValues): RouteInput {
  const num = (label: string, raw: string) => {
    if (raw.trim() === '') return null
    const n = Number(raw)
    if (!Number.isFinite(n)) throw new Error(`${label} must be a number`)
    return n
  }
  return {
    name: v.name.trim(),
    grade: v.grade.trim() || null,
    grade_ss: v.grade_ss.trim() || null,
    length: num('Length', v.length),
    height: num('Height', v.height),
  }
}

const LABELS: Record<keyof FormValues, string> = { name: 'Name', grade: 'Grade', grade_ss: 'Grade (SS)', length: 'Length', height: 'Height' }
const toForm = (r?: Route): FormValues =>
  Object.fromEntries(FIELDS.map((k) => [k, r?.[k] == null ? '' : String(r[k])])) as FormValues

// Inline content of an open block row in InfoPanel: its routes.
// Admins also get add / edit / delete; `onChanged` fires after each write so the 3D layer can reload.
export default function BlockPanel({ block, isAdmin = false, onChanged }: { block: Block; isAdmin?: boolean; onChanged?: (block: Block) => void }) {
  const [routes, setRoutes] = useState<Route[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Route | 'new' | null>(null)
  const [values, setValues] = useState<FormValues>(toForm())
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => fetchBlockRoutes(block.id), [block.id])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    load()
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
  }, [load])

  const open = (target: Route | 'new') => {
    setEditing(target)
    setValues(toForm(target === 'new' ? undefined : target))
    setFormError(null)
  }

  // Runs a write, then refreshes the list and notifies the owner of the 3D layer.
  const write = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setFormError(null)
    try {
      await action()
      setRoutes(await load())
      setEditing(null)
      onChanged?.(block)
    } catch (err) {
      setFormError(routeErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    // positions are never sent on edit: the drawing tool owns geometry.
    void write(async () => {
      const input = toRouteInput(values)
      await (editing === 'new' ? createRoute(block.id, input) : updateRoute((editing as Route).id, input))
    })
  }

  const remove = (route: Route) => {
    if (window.confirm(`Delete "${route.name}"?`)) void write(() => deleteRoute(route.id))
  }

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
              {isAdmin && (
                <>
                  <button onClick={() => open(route)} disabled={busy} aria-label={`Edit ${route.name}`}>Edit</button>
                  <button onClick={() => remove(route)} disabled={busy} aria-label={`Delete ${route.name}`}>Delete</button>
                </>
              )}
            </li>
          ))}
          {routes.length === 0 && <li className="detail-panel-empty">No routes</li>}
        </ul>
      )}
      {isAdmin && !loading && !editing && <button onClick={() => open('new')}>Add route</button>}
      {isAdmin && editing && (
        <form className="login-panel" onSubmit={submit}>
          {FIELDS.map((k) => (
            <div key={k}>
              <label>
                {LABELS[k]}
                <input required={k === 'name'} value={values[k]} disabled={busy} onChange={(e) => setValues({ ...values, [k]: e.target.value })} />
              </label>
            </div>
          ))}
          <div>Vertices: {editing === 'new' ? 0 : vertexCount(editing.geometry)}</div>
          <button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save'}</button>
          <button type="button" onClick={() => setEditing(null)} disabled={busy}>Cancel</button>
          {formError && <div className="error">{formError}</div>}
        </form>
      )}
    </div>
  )
}
