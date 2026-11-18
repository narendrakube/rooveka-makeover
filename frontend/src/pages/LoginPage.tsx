import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { LockKey, EnvelopeSimple } from '@phosphor-icons/react'
import { useAuth } from '../context/AuthContext'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (!email.trim() || !password) {
      setError('Please enter your email and password.')
      return
    }
    setSubmitting(true)
    try {
      await login(email.trim().toLowerCase(), password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed. Please try again.')
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-accent">Welcome back</p>
        <h1 className="mt-3 text-4xl text-primary">Sign in</h1>
        <p className="mt-3 text-muted-ink">
          Sign in to track orders and unlock Rooveka rewards.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="card mt-8 p-6" noValidate>
        {error && (
          <div role="alert" className="mb-5 rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm font-medium text-danger">
            {error}
          </div>
        )}

        <label className="block">
          <span className="field-label">Email</span>
          <div className="relative">
            <EnvelopeSimple
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-ink"
              aria-hidden="true"
            />
            <input
              className="input !pl-11"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
            />
          </div>
        </label>

        <label className="mt-4 block">
          <span className="field-label">Password</span>
          <div className="relative">
            <LockKey
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-ink"
              aria-hidden="true"
            />
            <input
              className="input !pl-11"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="••••••••"
            />
          </div>
        </label>

        <button type="submit" disabled={submitting} className="btn-primary mt-6 w-full">
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>

        <p className="mt-5 text-center text-sm text-muted-ink">
          New to Rooveka?{' '}
          <Link to="/register" className="font-semibold text-accent hover:underline">
            Create an account
          </Link>
        </p>
      </form>
    </div>
  )
}
