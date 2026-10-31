import { createContext, ReactNode, useEffect, useState } from 'react'
import { fetchMe, login as apiLogin } from '../services/api'

type AuthContextType = {
  token: string | null
  error: string | null
  isAuthenticated: boolean
  isAdmin: boolean
  username: string | null
  signIn: (username: string, password: string) => Promise<void>
  signOut: () => void
}

const STORAGE_KEY = 'pedra_access_token'

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null
    return localStorage.getItem(STORAGE_KEY)
  })
  const [error, setError] = useState<string | null>(null)
  const [me, setMe] = useState<{ username: string; is_admin: boolean } | null>(null)

  useEffect(() => {
    if (token) {
      localStorage.setItem(STORAGE_KEY, token)
    } else {
      localStorage.removeItem(STORAGE_KEY)
    }
  }, [token])

  // Load the current user (role) on login and on page load; failure means non-admin.
  useEffect(() => {
    if (!token) {
      setMe(null)
      return
    }
    let cancelled = false
    fetchMe().then(
      (u) => { if (!cancelled) setMe(u) },
      () => { if (!cancelled) setMe(null) },
    )
    return () => { cancelled = true }
  }, [token])

  // Listen for 401 demotion events from API calls
  useEffect(() => {
    const handleUnauthorized = () => {
      setToken(null)
      setError(null)
    }

    window.addEventListener('pedra:unauthorized', handleUnauthorized)
    return () => {
      window.removeEventListener('pedra:unauthorized', handleUnauthorized)
    }
  }, [])

  const signIn = async (username: string, password: string) => {
    try {
      const response = await apiLogin(username, password)
      setToken(response.access_token)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
      throw err
    }
  }

  const signOut = () => {
    setToken(null)
    setError(null)
  }

  const value: AuthContextType = {
    token,
    error,
    isAuthenticated: Boolean(token),
    isAdmin: me?.is_admin ?? false,
    username: me?.username ?? null,
    signIn,
    signOut,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export { AuthContext }
