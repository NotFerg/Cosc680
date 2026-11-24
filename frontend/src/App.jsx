import { useState } from 'react'
import { signInWithEmail } from './lib/auth.js'
import { supabase } from './lib/supabase.js'

export default function App() {
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (isSubmitting) return

    const form = event.currentTarget
    const fields = new FormData(form)
    setMessage('')
    setIsSubmitting(true)

    try {
      await signInWithEmail(supabase, fields.get('email'), fields.get('password'))
      form.reset()
      setMessage('You are logged in.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main>
      <h1>Log in to ChowChurch</h1>

      <form onSubmit={handleSubmit}>
        <p>
          <label htmlFor="email">Email</label><br />
          <input id="email" name="email" type="email" autoComplete="username" required />
        </p>

        <p>
          <label htmlFor="password">Password</label><br />
          <input id="password" name="password" type="password" autoComplete="current-password" required />
        </p>

        <button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Logging in…' : 'Log in'}</button>
        <p role="status">{message}</p>
      </form>
    </main>
  )
}