import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, act } from '@testing-library/react'
import { AuthProvider } from '../context/AuthContext'
import { useAuth } from '../hooks/useAuth'
import { login as mockLogin } from '../services/api'

vi.mock('../services/api', () => ({
  login: vi.fn(),
}))

const mockedLogin = vi.mocked(mockLogin)

// Probe component that displays authentication state
function AuthProbe() {
  const { isAuthenticated, token } = useAuth()
  return (
    <div>
      <span data-testid="is-authenticated">{String(isAuthenticated)}</span>
      <span data-testid="token">{token ?? 'null'}</span>
    </div>
  )
}

describe('Auth expiration via custom event', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedLogin.mockResolvedValue({ access_token: 'test-token', token_type: 'bearer' })
    localStorage.clear()
  })

  it('should demote to unauthenticated when pedra:unauthorized event is dispatched', async () => {
    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    )

    // Initial state - not authenticated
    expect(screen.getByTestId('is-authenticated').textContent).toBe('false')
    expect(screen.getByTestId('token').textContent).toBe('null')

    // Dispatch the custom event without login
    act(() => {
      window.dispatchEvent(new CustomEvent('pedra:unauthorized'))
    })

    // Should remain unauthenticated
    await waitFor(() => {
      expect(screen.getByTestId('is-authenticated').textContent).toBe('false')
    })
    expect(screen.getByTestId('token').textContent).toBe('null')
  })

  it('should demote to unauthenticated when pedra:unauthorized event is dispatched after login', async () => {
    let probeSignIn: ReturnType<typeof useAuth>['signIn']

    function LoginAndProbe() {
      const auth = useAuth()
      probeSignIn = auth.signIn
      return <AuthProbe />
    }

    render(
      <AuthProvider>
        <LoginAndProbe />
      </AuthProvider>
    )

    // Initial state - not authenticated
    expect(screen.getByTestId('is-authenticated').textContent).toBe('false')
    expect(screen.getByTestId('token').textContent).toBe('null')

    // Perform login
    await act(async () => {
      await probeSignIn!('testuser', 'testpass')
    })

    // Should be authenticated after login
    await waitFor(() => {
      expect(screen.getByTestId('is-authenticated').textContent).toBe('true')
    })
    expect(screen.getByTestId('token').textContent).toBe('test-token')

    // Dispatch the custom event
    act(() => {
      window.dispatchEvent(new CustomEvent('pedra:unauthorized'))
    })

    // Should be demoted to unauthenticated
    await waitFor(() => {
      expect(screen.getByTestId('is-authenticated').textContent).toBe('false')
    })
    expect(screen.getByTestId('token').textContent).toBe('null')
  })
})