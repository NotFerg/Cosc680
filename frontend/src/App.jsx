
import { useState } from 'react'
import {
  AuthenticationError,
  signInWithEmail,
} from './services/authService.js'
import { supabase } from './lib/supabase.js'
import { useAuth } from './auth/AuthProvider.jsx'

export default function App() {
  const { status, user } = useAuth()

  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()

    if (isSubmitting || status !== 'unauthenticated') return

    const form = event.currentTarget
    const fields = new FormData(form)

    setMessage('')
    setIsSubmitting(true)

    try {
      await signInWithEmail(
        supabase,
        fields.get('email'),
        fields.get('password'),
      )

      form.reset()
    } catch (error) {
      const safeError = new AuthenticationError(
        error instanceof AuthenticationError
          ? error.code
          : 'UNEXPECTED_ERROR',
      )

      setMessage(safeError.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (status === 'loading') {
    return (
      <main>
        <h1>ChowChurch</h1>
        <p role="status">Checking your session…</p>
      </main>
    )
  }

  if (status === 'authenticated') {
    return (
      <main>
        <h1>Welcome to ChowChurch</h1>
        <p role="status">You are logged in.</p>
        <p>{user?.email}</p>
      </main>
    )
  }

  return (
    <main>
      <h1>Log in to ChowChurch</h1>

      <form onSubmit={handleSubmit}>
        <p>
          <label htmlFor="email">Email</label><br />
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            required
          />
        </p>

        <p>
          <label htmlFor="password">Password</label><br />
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </p>

        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Logging in…' : 'Log in'}
        </button>

        <p role="status">{message}</p>
      </form>
    </main>
  )
}