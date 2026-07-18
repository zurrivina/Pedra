import { describe, it, expect, vi, beforeEach } from 'vitest'
import { login, fetchSchools, createSchool } from '../services/api'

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

    it('should throw error on login failure', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        statusText: 'Unauthorized',
      })

      await expect(login('user', 'wrong')).rejects.toThrow('Login failed')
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

      expect(global.fetch).toHaveBeenCalledWith(`${baseUrl}/schools`)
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
        `${baseUrl}/schools`,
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
})
