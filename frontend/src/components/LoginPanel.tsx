import { FormEvent, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { register } from '../services/api'

type Mode = 'login' | 'register'

export default function LoginPanel({ onClose }: { onClose: () => void }) {
  const { signIn, error: authError } = useAuth()
  const [mode, setMode] = useState<Mode>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleLoginSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setLoading(true)
    setError(null)
    setMessage(null)

    try {
      await signIn(username, password)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  const handleRegisterSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setLoading(true)
    setError(null)
    setMessage(null)

    try {
      await register(username, email, password)
      setMessage('Registration successful, please login.')
      setMode('login')
      setUsername('')
      setEmail('')
      setPassword('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  const toggleMode = () => {
    setMode(mode === 'login' ? 'register' : 'login')
    setError(null)
    setMessage(null)
    setUsername('')
    setEmail('')
    setPassword('')
  }

  const currentError = authError ?? error

  if (mode === 'login') {
    return (
      <div className="login-panel">
        <h2>Login</h2>
        <form onSubmit={handleLoginSubmit}>
          <div>
            <label>
              Username
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={loading}
              />
            </label>
          </div>
          <div>
            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
              />
            </label>
          </div>
          <button type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
        {message && <div className="success">{message}</div>}
        {currentError && <div className="error">{currentError}</div>}
        <button type="button" className="mode-toggle" onClick={toggleMode}>
          Register
        </button>
      </div>
    )
  }

  return (
    <div className="login-panel">
      <h2>Register</h2>
      <form onSubmit={handleRegisterSubmit}>
        <div>
          <label>
            Username
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={loading}
            />
          </label>
        </div>
        <div>
          <label>
            Email
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
            />
          </label>
        </div>
        <div>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
            />
          </label>
        </div>
        <button type="submit" disabled={loading}>
          {loading ? 'Registering...' : 'Register'}
        </button>
      </form>
      {message && <div className="success">{message}</div>}
      {currentError && <div className="error">{currentError}</div>}
      <button type="button" className="mode-toggle" onClick={toggleMode}>
        Back to login
      </button>
    </div>
  )
}