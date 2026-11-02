import { FormEvent, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { register } from '../services/api'

type Mode = 'login' | 'register'

export default function LoginPanel({ onClose }: { onClose: () => void }) {
  const { signIn } = useAuth()
  const [mode, setMode] = useState<Mode>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const isLogin = mode === 'login'

  const reset = () => {
    setUsername('')
    setEmail('')
    setPassword('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setLoading(true)
    setError(null)
    setMessage(null)

    try {
      if (isLogin) {
        await signIn(username, password)
        onClose()
      } else {
        await register(username, email, password)
        setMessage('Registration successful, please login.')
        setMode('login')
        reset()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : isLogin ? 'Login failed' : 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  const toggleMode = () => {
    setMode(isLogin ? 'register' : 'login')
    setError(null)
    setMessage(null)
    reset()
  }

  return (
    <div className="login-panel">
      <h2>{isLogin ? 'Login' : 'Register'}</h2>
      <form onSubmit={handleSubmit}>
        <div>
          <label>
            Username
            <input value={username} onChange={(e) => setUsername(e.target.value)} disabled={loading} />
          </label>
        </div>
        {!isLogin && (
          <div>
            <label>
              Email
              <input value={email} onChange={(e) => setEmail(e.target.value)} disabled={loading} />
            </label>
          </div>
        )}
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
          {loading ? (isLogin ? 'Signing in...' : 'Registering...') : isLogin ? 'Sign in' : 'Register'}
        </button>
      </form>
      {message && <div className="success">{message}</div>}
      {error && <div className="error">{error}</div>}
      <button type="button" className="mode-toggle" onClick={toggleMode}>
        {isLogin ? 'Register' : 'Back to login'}
      </button>
    </div>
  )
}
