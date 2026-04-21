import { describe, it, expect, vi, beforeEach } from 'vitest'
import { api } from '../services/api'

// Mock fetch globally
global.fetch = vi.fn()

describe('API Service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('login', () => {
    it('should login successfully', async () => {
      const mockResponse = { access_token: 'token123', token_type: 'bearer' }
      ;(global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      })

      const result = await api.login('user', 'pass')

      expect(global.fetch).toHaveBeenCalledWith('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'user', password: 'pass' }),
      })
      expect(result).toEqual(mockResponse)
    })

    it('should throw error on login failure', async () => {
      ;(global.fetch as any).mockResolvedValueOnce({
        ok: false,
        status: 401,
      })

      await expect(api.login('user', 'wrong')).rejects.toThrow('Login failed')
    })
  })

  describe('getSchools', () => {
    it('should fetch schools', async () => {
      const mockSchools = [{ id: 1, name: 'School 1' }]
      ;(global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockSchools),
      })

      const result = await api.getSchools()

      expect(global.fetch).toHaveBeenCalledWith('/api/schools/', {
        headers: { Authorization: 'Bearer null' },
      })
      expect(result).toEqual(mockSchools)
    })
  })

  // Add more tests for other API functions...
})