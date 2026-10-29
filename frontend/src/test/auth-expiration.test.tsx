import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, act, cleanup } from '@testing-library/react'
import { AuthProvider } from '../context/AuthContext'
import { useAuth } from '../hooks/useAuth'
import { fetchMe as mockFetchMe, login as mockLogin } from '../services/api'

vi.mock('../services/api', () => ({
  login: vi.fn(),
  fetchMe: vi.fn(),
}))

const mockedLogin = vi.mocked(mockLogin)
const mockedFetchMe = vi.mocked(mockFetchMe)

// Probe component that displays authentication state
function AuthProbe() {
  const { isAuthenticated, isAdmin, token } = useAuth()
  return (
    <div>
      <span data-testid="is-authenticated">{String(isAuthenticated)}</span>
      <span data-testid="is-admin">{String(isAdmin)}</span>
      <span data-testid="token">{token ?? 'null'}</span>
    </div>
  )
}

describe('Auth expiration via custom event', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedLogin.mockResolvedValue({ access_token: 'test-token', token_type: 'bearer' })
    mockedFetchMe.mockResolvedValue({ username: 'testuser', email: 'a@b.c', is_admin: true })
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

  it('exposes isAdmin from fetchMe on load, false for non-admins and on failure', async () => {
    localStorage.setItem('pedra_access_token', 't')
    const view = render(<AuthProvider><AuthProbe /></AuthProvider>)
    await waitFor(() => expect(screen.getByTestId('is-admin').textContent).toBe('true'))
    view.unmount()

    mockedFetchMe.mockResolvedValue({ username: 'u', email: 'a@b.c', is_admin: false })
    render(<AuthProvider><AuthProbe /></AuthProvider>)
    await waitFor(() => expect(mockedFetchMe).toHaveBeenCalledTimes(2))
    expect(screen.getByTestId('is-admin').textContent).toBe('false')
    cleanup()

    mockedFetchMe.mockRejectedValue(new Error('boom'))
    render(<AuthProvider><AuthProbe /></AuthProvider>)
    await waitFor(() => expect(mockedFetchMe).toHaveBeenCalledTimes(3))
    expect(screen.getByTestId('is-admin').textContent).toBe('false')
  })
})
