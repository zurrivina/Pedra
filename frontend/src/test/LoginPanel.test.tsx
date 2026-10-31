import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { AuthProvider } from '../context/AuthContext'
import { useAuth } from '../hooks/useAuth'
import LoginPanel from '../components/LoginPanel'
import { register as mockRegister } from '../services/api'

vi.mock('../services/api', () => ({
  register: vi.fn(),
}))

vi.mock('../hooks/useAuth', () => ({
  useAuth: vi.fn(),
}))

const mockedRegister = vi.mocked(mockRegister)
const mockedUseAuth = vi.mocked(useAuth)

describe('LoginPanel Component', () => {
  const mockOnClose = vi.fn()
  const mockSignInFn = vi.fn()
  const mockSignOutFn = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    mockedRegister.mockResolvedValue({})
    mockedUseAuth.mockReturnValue({
      signIn: mockSignInFn,
      signOut: mockSignOutFn,
      error: null,
      isAuthenticated: false,
      isAdmin: false,
      username: null,
      token: null,
    })
  })

  it('should render login form by default', () => {
    render(
      <AuthProvider>
        <LoginPanel onClose={mockOnClose} />
      </AuthProvider>
    )

    expect(screen.getByLabelText(/username/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument()
    expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument()
  })

  it('should call signIn on login form submit', async () => {
    render(
      <AuthProvider>
        <LoginPanel onClose={mockOnClose} />
      </AuthProvider>
    )

    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'testuser' } })
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'testpass' } })
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }))

    await waitFor(() => {
      expect(mockSignInFn).toHaveBeenCalledWith('testuser', 'testpass')
    })
  })

  it('should call onClose on successful login', async () => {
    mockSignInFn.mockResolvedValueOnce(undefined)

    render(
      <AuthProvider>
        <LoginPanel onClose={mockOnClose} />
      </AuthProvider>
    )

    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'testuser' } })
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'testpass' } })
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }))

    await waitFor(() => {
      expect(mockOnClose).toHaveBeenCalled()
    })
  })

  it('should show register form when toggle is clicked', () => {
    render(
      <AuthProvider>
        <LoginPanel onClose={mockOnClose} />
      </AuthProvider>
    )

    expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /register/i }))

    expect(screen.getByLabelText(/email/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/username/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /register/i })).toBeInTheDocument()
  })

  it('should call register on register form submit', async () => {
    render(
      <AuthProvider>
        <LoginPanel onClose={mockOnClose} />
      </AuthProvider>
    )

    fireEvent.click(screen.getByRole('button', { name: /register/i }))

    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'newuser' } })
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'new@example.com' } })
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'newpass' } })
    fireEvent.click(screen.getByRole('button', { name: /register/i }))

    await waitFor(() => {
      expect(mockedRegister).toHaveBeenCalledWith('newuser', 'new@example.com', 'newpass')
    })
  })

  it('should show success message and switch back to login mode after successful registration', async () => {
    mockedRegister.mockResolvedValueOnce({})

    render(
      <AuthProvider>
        <LoginPanel onClose={mockOnClose} />
      </AuthProvider>
    )

    fireEvent.click(screen.getByRole('button', { name: /register/i }))

    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'newuser' } })
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'new@example.com' } })
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'newpass' } })
    fireEvent.click(screen.getByRole('button', { name: /register/i }))

    await waitFor(() => {
      expect(screen.getByText(/registration successful/i)).toBeInTheDocument()
    })

    // Should switch back to login mode
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument()
      expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument()
    })
  })

  it('should show error inline on login failure', async () => {
    mockSignInFn.mockRejectedValueOnce(new Error('Invalid credentials'))

    render(
      <AuthProvider>
        <LoginPanel onClose={mockOnClose} />
      </AuthProvider>
    )

    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'testuser' } })
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'wrongpass' } })
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }))

    await waitFor(() => {
      expect(screen.getByText(/invalid credentials/i)).toBeInTheDocument()
    })
  })

  it('should show error inline on register failure', async () => {
    mockedRegister.mockRejectedValueOnce(new Error('Username already exists'))

    render(
      <AuthProvider>
        <LoginPanel onClose={mockOnClose} />
      </AuthProvider>
    )

    fireEvent.click(screen.getByRole('button', { name: /register/i }))

    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'existing' } })
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'existing@example.com' } })
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'pass' } })
    fireEvent.click(screen.getByRole('button', { name: /register/i }))

    await waitFor(() => {
      expect(screen.getByText(/username already exists/i)).toBeInTheDocument()
    })
  })
})