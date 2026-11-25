
import { describe, it, expect } from 'vitest'
import { createAuthState } from './session.js'

function createMockSession() {
  return {
    access_token: 'mock-access-token',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: 'user-123',
      email: 'customer@example.com',
    },
  }
}

describe('createAuthState', () => {
  it('returns authenticated state for a valid session', () => {
    const session = createMockSession()

    const result = createAuthState(session)

    expect(result).toEqual({
      status: 'authenticated',
      session,
      user: session.user,
    })
  })

  it('returns unauthenticated state when no session exists', () => {
    const result = createAuthState(null)

    expect(result).toEqual({
      status: 'unauthenticated',
      session: null,
      user: null,
    })
  })

  it('rejects a session without a user identity', () => {
    const session = createMockSession()
    session.user = null

    const result = createAuthState(session)

    expect(result.status).toBe('unauthenticated')
    expect(result.session).toBeNull()
    expect(result.user).toBeNull()
  })

  it('rejects a session without an access token', () => {
    const session = createMockSession()
    session.access_token = null

    const result = createAuthState(session)

    expect(result.status).toBe('unauthenticated')
    expect(result.session).toBeNull()
    expect(result.user).toBeNull()
  })

  it('rejects an expired session', () => {
    const session = createMockSession()
    session.expires_at = Math.floor(Date.now() / 1000) - 60

    const result = createAuthState(session)

    expect(result.status).toBe('unauthenticated')
    expect(result.session).toBeNull()
    expect(result.user).toBeNull()
  })

  it('rejects a session at its exact expiration time', () => {
    const now = 1800000000
    const session = createMockSession()
    session.expires_at = now

    const result = createAuthState(session, now)

    expect(result.status).toBe('unauthenticated')
  })

  it('accepts a session one second before expiration', () => {
    const now = 1800000000
    const session = createMockSession()
    session.expires_at = now + 1

    const result = createAuthState(session, now)

    expect(result.status).toBe('authenticated')
  })

  it('rejects a session without an expiration timestamp', () => {
    const session = createMockSession()
    delete session.expires_at

    const result = createAuthState(session)

    expect(result.status).toBe('unauthenticated')
  })

  it('rejects an invalid expiration timestamp', () => {
    const session = createMockSession()
    session.expires_at = 'invalid-timestamp'

    const result = createAuthState(session)

    expect(result.status).toBe('unauthenticated')
  })

  it('rejects a session when the user has no ID', () => {
    const session = createMockSession()
    delete session.user.id

    const result = createAuthState(session)

    expect(result.status).toBe('unauthenticated')
  })
})
