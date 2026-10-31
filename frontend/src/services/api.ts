export type School = {
  id: string
  name: string
  geometry?: string | null
  created_at?: string
}

const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:10000/api/v1'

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
async function throwApiError(response: Response): Promise<never> {
  const body = await response.json().catch(() => null) as { detail?: string } | null
  if (response.status === 401) {
    localStorage.removeItem('pedra_access_token')
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pedra:unauthorized'))
    }
  }
  // 403 (non-admin write) keeps the token: the user is still logged in.
  throw new Error(body?.detail ?? response.statusText)
}

export async function fetchMe(): Promise<{ username: string; email: string; is_admin: boolean }> {
  const response = await fetch(`${baseUrl}/auth/me`, { headers: getAuthHeaders() })
  if (!response.ok) await throwApiError(response)
  return response.json()
}

export async function fetchSchools(): Promise<School[]> {
  const response = await fetch(`${baseUrl}/schools/`)
  if (!response.ok) await throwApiError(response)
  return response.json()
}

export type Sector = {
  id: string
  school_id: string
  name: string
  school_name?: string
  geometry?: string | null
  created_at?: string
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

export async function fetchSectors(schoolId?: string): Promise<Sector[]> {
  const params = new URLSearchParams()
  if (schoolId) params.append('school_id', schoolId)
  const response = await fetch(`${baseUrl}/sectors/?${params}`)
  if (!response.ok) await throwApiError(response)
  return response.json()
}

export async function fetchBlocks(sectorId?: string, schoolId?: string): Promise<Block[]> {
  const params = new URLSearchParams()
  if (sectorId) params.append('sector_id', sectorId)
  if (schoolId) params.append('school_id', schoolId)
  const response = await fetch(`${baseUrl}/blocks/?${params}`)
  if (!response.ok) await throwApiError(response)
  return response.json()
}

export async function fetchBlockById(id: string): Promise<Block> {
  const response = await fetch(`${baseUrl}/blocks/${encodeURIComponent(id)}`)
  if (!response.ok) await throwApiError(response)
  return response.json()
}

export async function fetchBlockRoutes(blockId: string): Promise<Route[]> {
  const response = await fetch(`${baseUrl}/blocks/${encodeURIComponent(blockId)}/routes`)
  if (!response.ok) await throwApiError(response)
  return response.json()
}

// The backend resolves the .glb filename (the browser cannot list a directory)
// and returns a root-relative static path; the loader needs an absolute URL.
export async function fetchBlockModelUrl(blockId: string): Promise<string> {
  const response = await fetch(`${baseUrl}/blocks/${encodeURIComponent(blockId)}/model`)
  if (!response.ok) await throwApiError(response)
  const { url } = await response.json() as { url: string }
  return new URL(url, new URL(baseUrl).origin).href
}

export async function login(username: string, password: string): Promise<{ access_token: string; token_type: string }> {
  const body = new URLSearchParams()
  body.append('username', username)
  body.append('password', password)

  const response = await fetch(`${baseUrl}/auth/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  })

  if (!response.ok) await throwApiError(response)
  return response.json()
}

export async function createSchool(payload: Partial<School>): Promise<School> {
  const response = await fetch(`${baseUrl}/schools/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(payload),
  })
  if (!response.ok) await throwApiError(response)
  return response.json()
}

export async function createSector(payload: Partial<Sector>): Promise<Sector> {
  const response = await fetch(`${baseUrl}/sectors/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(payload),
  })
  if (!response.ok) await throwApiError(response)
  return response.json()
}

export async function createBlock(payload: Partial<Block>): Promise<Block> {
  const response = await fetch(`${baseUrl}/blocks/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(payload),
  })
  if (!response.ok) await throwApiError(response)
  return response.json()
}

export async function register(username: string, email: string, password: string): Promise<Record<string, unknown>> {
  const response = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, email, password }),
  })
  if (!response.ok) await throwApiError(response)
  return response.json()
}

export async function importFromFilesystem(): Promise<{ imported: Record<string, number> }> {
  const response = await fetch(`${baseUrl}/sync/import`, { method: 'POST', headers: getAuthHeaders() })
  if (!response.ok) await throwApiError(response)
  return response.json()
}
