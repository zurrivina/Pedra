export type School = {
  id: string
  name: string
  lat?: number | null
  lng?: number | null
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

export async function fetchSchools(): Promise<School[]> {
  const response = await fetch(`${baseUrl}/schools`)
  if (!response.ok) {
    throw new Error(`Failed to fetch schools: ${response.statusText}`)
  }
  return response.json()
}

export async function fetchSchoolById(id: string): Promise<School> {
  const response = await fetch(`${baseUrl}/schools/${encodeURIComponent(id)}`)
  if (!response.ok) {
    throw new Error(`Failed to fetch school: ${response.statusText}`)
  }
  return response.json()
}

export type Sector = {
  id: string
  school_id: string
  name: string
  lat?: number | null
  lng?: number | null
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
  lat?: number | null
  lng?: number | null
  geometry?: string | null
  model_path?: string | null
  h3_index?: string | null
  centroid_lat?: number | null
  centroid_lng?: number | null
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
  if (!response.ok) {
    throw new Error(`Failed to fetch sectors: ${response.statusText}`)
  }
  return response.json()
}

export async function fetchSectorById(id: string): Promise<Sector> {
  const response = await fetch(`${baseUrl}/sectors/${encodeURIComponent(id)}`)
  if (!response.ok) {
    throw new Error(`Failed to fetch sector: ${response.statusText}`)
  }
  return response.json()
}

export async function fetchBlocks(sectorId?: string, schoolId?: string): Promise<Block[]> {
  const params = new URLSearchParams()
  if (sectorId) params.append('sector_id', sectorId)
  if (schoolId) params.append('school_id', schoolId)
  const response = await fetch(`${baseUrl}/blocks/?${params}`)
  if (!response.ok) {
    throw new Error(`Failed to fetch blocks: ${response.statusText}`)
  }
  return response.json()
}

export async function fetchBlockById(id: string): Promise<Block> {
  const response = await fetch(`${baseUrl}/blocks/${encodeURIComponent(id)}`)
  if (!response.ok) {
    throw new Error(`Failed to fetch block: ${response.statusText}`)
  }
  return response.json()
}

export async function fetchBlockRoutes(blockId: string): Promise<Route[]> {
  const response = await fetch(`${baseUrl}/blocks/${encodeURIComponent(blockId)}/routes`)
  if (!response.ok) {
    throw new Error(`Failed to fetch block routes: ${response.statusText}`)
  }
  return response.json()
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

  if (!response.ok) {
    throw new Error(`Login failed: ${response.statusText}`)
  }
  return response.json()
}

export async function createSchool(payload: Partial<School>): Promise<School> {
  const response = await fetch(`${baseUrl}/schools`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    throw new Error(`Failed to create school: ${response.statusText}`)
  }
  return response.json()
}

export async function createSector(payload: Partial<Sector>): Promise<Sector> {
  const response = await fetch(`${baseUrl}/sectors`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    throw new Error(`Failed to create sector: ${response.statusText}`)
  }
  return response.json()
}

export async function createBlock(payload: Partial<Block>): Promise<Block> {
  const response = await fetch(`${baseUrl}/blocks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    throw new Error(`Failed to create block: ${response.statusText}`)
  }
  return response.json()
}

export async function register(username: string, email: string, password: string): Promise<Record<string, unknown>> {
  const response = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, email, password }),
  })
  if (!response.ok) {
    throw new Error(`Failed to register: ${response.statusText}`)
  }
  return response.json()
}

export async function fetchBlockMetadata(id: string): Promise<Record<string, unknown>> {
  const response = await fetch(`${baseUrl}/blocks/${encodeURIComponent(id)}/metadata`)
  if (!response.ok) {
    throw new Error(`Failed to fetch block metadata: ${response.statusText}`)
  }
  return response.json()
}

export async function importFromFilesystem(): Promise<{ imported: Record<string, number> }> {
  const response = await fetch(`${baseUrl}/sync/import`, { method: 'POST', headers: getAuthHeaders() })
  if (!response.ok) {
    throw new Error(`Failed to import filesystem entities: ${response.statusText}`)
  }
  return response.json()
}
