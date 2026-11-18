import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')

    if (!name.trim()) return setError('Please enter your name.')
    if (!EMAIL_RE.test(email.trim())) return setError('Please enter a valid email address.')
    if (phone.trim() && !/^[6-9]\d{9}$/.test(phone.trim()))
      return setError('Please enter a valid 10-digit mobile number.')
    if (password.length < 6)
      return setError('Please choose a password of at least 6 characters.')

    setSubmitting(true)
    try {
      await register(name.trim(), email.trim().toLowerCase(), password, phone.trim() || undefined)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed. Please try again.')
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-accent">
          Join the batch
        </p>
        <h1 className="mt-3 text-4xl text-primary">Create account</h1>
        <p className="mt-3 text-muted-ink">
          One account for orders, tracking and pack-code rewards.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="card mt-8 p-6" noValidate>
        {error && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm font-medium text-danger"
          >
            {error}
          </div>
        )}

        <label className="block">
          <span className="field-label">Full name</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
          />
        </label>

        <label className="mt-4 block">
          <span className="field-label">Email</span>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </label>

        <label className="mt-4 block">
          <span className="field-label">Mobile number (optional)</span>
          <input
            className="input"
            type="tel"
            inputMode="numeric"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            autoComplete="tel"
          />
        </label>

        <label className="mt-4 block">
          <span className="field-label">Password</span>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="At least 6 characters"
          />
        </label>

        <button type="submit" disabled={submitting} className="btn-primary mt-6 w-full">
          {submitting ? 'Creating account…' : 'Create account'}
        </button>

        <p className="mt-5 text-center text-sm text-muted-ink">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-accent hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </div>
  )
}
