export type School = {
  id: string
  name: string
  geometry?: string | null
  created_at?: string
}

const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:10000/api/v1'
// Static demo (docs/demo-deploy.md): GETs read pre-exported JSON, there is no backend to write to.
const dataUrl: string | undefined = import.meta.env.VITE_DATA_URL
export const isStatic = Boolean(dataUrl)

function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem('pedra_access_token')
  if (token) {
    return { 'Authorization': `Bearer ${token}` }
  }
  return {}
}

// ponytail: one helper instead of repeating try/parse per endpoint.
// FastAPI errors are JSON {detail: ...}; clear stale token on 401 so the
// UI does not stay stuck "authenticated" with an expired token.
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

// FastAPI `detail` is a string, or a validation array of {loc, msg} (422).
export function formatApiDetail(detail: unknown, fallback: string): string {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const msgs = detail.map((d) => {
      const field = Array.isArray(d?.loc) ? String(d.loc[d.loc.length - 1]) : ''
      return field && d?.msg ? `${field}: ${d.msg}` : d?.msg
    }).filter(Boolean)
    if (msgs.length) return msgs.join('; ')
  }
  return fallback
}

async function throwApiError(response: Response): Promise<never> {
  const body = await response.json().catch(() => null) as { detail?: unknown } | null
  if (response.status === 401) {
    localStorage.removeItem('pedra_access_token')
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pedra:unauthorized'))
    }
  }
  // 403 (non-admin write) keeps the token: the user is still logged in.
  throw new ApiError(formatApiDetail(body?.detail, response.statusText), response.status)
}

// One request path: optional auth header, shared error handling, JSON parse.
async function req<T>(path: string, init?: RequestInit, auth = false): Promise<T> {
  if (auth) init = { ...init, headers: { ...init?.headers, ...getAuthHeaders() } }
  // shortcut: static mode drops the query string; fine while the UI only fetches unfiltered lists.
  const url = dataUrl ? `${dataUrl}${path.split('?')[0].replace(/\/$/, '')}.json` : `${baseUrl}${path}`
  const response = await (init ? fetch(url, init) : fetch(url))
  if (!response.ok) await throwApiError(response)
  if (response.status === 204) return undefined as T
  return response.json()
}

const send = (method: string) => (body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})
const post = send('POST')

export const fetchMe = () =>
  req<{ username: string; email: string; is_admin: boolean }>('/auth/me', undefined, true)

export const fetchSchools = () => req<School[]>('/schools/')

export type Sector = {
  id: string
  school_id: string
  name: string
  school_name?: string
  geometry?: string | null
  created_at?: string
}

// Pose of the 3D model relative to its block centroid: metres (east, up, north), degrees (Euler XYZ), uniform scale.
export type BlockTransform = {
  translate: [number, number, number]
  rotate: [number, number, number]
  scale: number
}

export type Block = {
  id: string
  sector_id: string
  school_id: string
  name: string
  sector_name?: string
  school_name?: string
  geometry?: string | null
  model_path?: string | null
  h3_index?: string | null
  centroid_lat: number
  centroid_lng: number
  transform?: BlockTransform | null
  created_at?: string
}

export type Route = {
  id: string
  name: string
  grade?: string | null
  grade_ss?: string | null
  length?: number | null
  height?: number | null
  block_id: string
  geometry?: string | null
}

export function fetchSectors(schoolId?: string): Promise<Sector[]> {
  return req(`/sectors/?${new URLSearchParams(schoolId ? { school_id: schoolId } : {})}`)
}

export function fetchBlocks(sectorId?: string, schoolId?: string): Promise<Block[]> {
  const params = new URLSearchParams()
  if (sectorId) params.append('sector_id', sectorId)
  if (schoolId) params.append('school_id', schoolId)
  return req(`/blocks/?${params}`)
}

export const fetchBlockRoutes = (blockId: string) =>
  req<Route[]>(`/blocks/${encodeURIComponent(blockId)}/routes`)

export type RouteInput = {
  name?: string
  grade?: string | null
  grade_ss?: string | null
  length?: number | null
  height?: number | null
  positions?: { lat: number; lon: number; height: number }[]
}

export const createRoute = (blockId: string, payload: RouteInput) =>
  req<Route>(`/blocks/${encodeURIComponent(blockId)}/routes`, post(payload), true)
export const updateRoute = (routeId: string, payload: RouteInput) =>
  req<Route>(`/routes/${encodeURIComponent(routeId)}`, send('PATCH')(payload), true)
export const deleteRoute = (routeId: string) =>
  req<void>(`/routes/${encodeURIComponent(routeId)}`, { method: 'DELETE' }, true)

// The backend resolves the .glb filename (the browser cannot list a directory)
// and returns a root-relative static path; the loader needs an absolute URL.
export async function fetchBlockModelUrl(blockId: string): Promise<string> {
  const { url } = await req<{ url: string }>(`/blocks/${encodeURIComponent(blockId)}/model`)
  return dataUrl ? `${dataUrl}/${url}` : new URL(url, new URL(baseUrl, window.location.href).origin).href
}

export const login = (username: string, password: string) =>
  req<{ access_token: string; token_type: string }>('/auth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username, password }).toString(),
  })

export const register = (username: string, email: string, password: string) =>
  req<Record<string, unknown>>('/auth/register', post({ username, email, password }))

export type SyncResult = { imported: Record<string, number>; deleted: Record<string, number> }

export const importFromFilesystem = () =>
  req<SyncResult>('/sync/import', { method: 'POST' }, true)

export const updateBlockTransform = (blockId: string, transform: BlockTransform) =>
  req<Block>(`/blocks/${encodeURIComponent(blockId)}/transform`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(transform),
  }, true)
