import { describe, it, expect, vi, beforeEach } from 'vitest'
import { login, fetchSchools, createSchool, fetchBlockModelUrl, fetchMe } from '../services/api'

const mockFetch = vi.fn()
global.fetch = mockFetch

const baseUrl = 'http://localhost:10000/api/v1'

describe('API Service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('login', () => {
    it('should login successfully', async () => {
      const mockResponse = { access_token: 'token123', token_type: 'bearer' }
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      })

      const result = await login('user', 'pass')

      expect(global.fetch).toHaveBeenCalledWith(
        `${baseUrl}/auth/token`,
        expect.objectContaining({ method: 'POST' })
      )
      expect(result).toEqual(mockResponse)
    })

    it('should throw the JSON detail on failure', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        statusText: 'Unauthorized',
        json: () => Promise.resolve({ detail: 'Bad credentials' }),
      })

      await expect(login('user', 'wrong')).rejects.toThrow('Bad credentials')
    })

    it('should fall back to statusText when the body is not JSON', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        statusText: 'Internal Server Error',
        json: () => Promise.reject(new Error('not json')),
      })

      await expect(login('user', 'pass')).rejects.toThrow('Internal Server Error')
    })

    it('should clear the stored token on 401 before throwing', async () => {
      localStorage.setItem('pedra_access_token', 'expired-token')
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: () => Promise.resolve({ detail: 'Token expired' }),
      })

      await expect(fetchSchools()).rejects.toThrow('Token expired')
      expect(localStorage.getItem('pedra_access_token')).toBeNull()
    })
  })

  describe('fetchSchools', () => {
    it('should fetch schools', async () => {
      const mockSchools = [{ id: '1', name: 'School 1' }]
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockSchools),
      })

      const result = await fetchSchools()

      expect(global.fetch).toHaveBeenCalledWith(`${baseUrl}/schools/`)
      expect(result).toEqual(mockSchools)
    })
  })

  describe('createSchool', () => {
    it('should send auth header when token exists', async () => {
      localStorage.setItem('pedra_access_token', 'test-token')
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ id: '1', name: 'New School' }),
      })

      await createSchool({ name: 'New School' })

      expect(global.fetch).toHaveBeenCalledWith(
        `${baseUrl}/schools/`,
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer test-token',
          }),
        })
      )
      localStorage.removeItem('pedra_access_token')
    })
  })

  describe('fetchBlockModelUrl', () => {
    it('should resolve the static path against the API origin', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ url: '/static/3dmodels/school/sector/block/model.glb' }),
      })

      const result = await fetchBlockModelUrl('blk-1')

      expect(global.fetch).toHaveBeenCalledWith(`${baseUrl}/blocks/blk-1/model`)
      expect(result).toBe('http://localhost:10000/static/3dmodels/school/sector/block/model.glb')
    })

    it('should throw the backend detail when the block has no model', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: 'Not Found',
        json: () => Promise.resolve({ detail: 'Block has no 3D model' }),
      })

      await expect(fetchBlockModelUrl('blk-1')).rejects.toThrow('Block has no 3D model')
    })
  })

  it('fetchMe calls /auth/me with the bearer token; 403 keeps the token', async () => {
    localStorage.setItem('pedra_access_token', 'tok')
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ username: 'u', email: 'e', is_admin: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    expect((await fetchMe()).is_admin).toBe(true)
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toMatch(/\/auth\/me$/)
    expect(init.headers.Authorization).toBe('Bearer tok')

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Admin privileges required' }), { status: 403 }))
    await expect(createSchool({ name: 'x' } as never)).rejects.toThrow('Admin privileges required')
    expect(localStorage.getItem('pedra_access_token')).toBe('tok')
    vi.unstubAllGlobals()
  })
})

describe('static demo mode (VITE_DATA_URL)', () => {
  it('maps GETs to exported JSON files and models under the data root', async () => {
    vi.stubEnv('VITE_DATA_URL', '/data')
    vi.resetModules()
    const api = await import('../services/api')
    const ok = (body: unknown) => ({ ok: true, json: () => Promise.resolve(body) })
    mockFetch.mockResolvedValueOnce(ok([])).mockResolvedValueOnce(ok([])).mockResolvedValueOnce(ok({ url: '3dmodels/s/x/b/model.opt.glb' }))

    await api.fetchSectors()
    await api.fetchBlockRoutes('b1')
    const model = await api.fetchBlockModelUrl('b1')

    expect(mockFetch.mock.calls.map((c) => c[0])).toEqual(['/data/sectors.json', '/data/blocks/b1/routes.json', '/data/blocks/b1/model.json'])
    expect(model).toBe('/data/3dmodels/s/x/b/model.opt.glb')
    expect(api.isStatic).toBe(true)
    vi.unstubAllEnvs()
  })
})
