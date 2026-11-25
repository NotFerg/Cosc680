
import { describe, it, expect, vi } from 'vitest'

import {
  createAuthState,
  initializeSession,
  subscribeToAuthChanges,
  startSessionManagement,
} from './session.js'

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

describe('initializeSession', () => {
  it('restores an existing valid session', async () => {
    const session = createMockSession()

    const getSessionMock = vi.fn().mockResolvedValue({
      data: { session },
      error: null,
    })

    const client = {
      auth: { getSession: getSessionMock },
    }

    const result = await initializeSession(client)

    expect(getSessionMock).toHaveBeenCalledTimes(1)
    expect(result).toEqual({
      status: 'authenticated',
      session,
      user: session.user,
    })
  })

  it('returns unauthenticated when no session exists', async () => {
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: null },
          error: null,
        }),
      },
    }

    const result = await initializeSession(client)

    expect(result).toEqual({
      status: 'unauthenticated',
      session: null,
      user: null,
    })
  })

  it('handles session recovery errors', async () => {
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: null },
          error: { message: 'Session recovery failed' },
        }),
      },
    }

    const result = await initializeSession(client)

    expect(result.status).toBe('unauthenticated')
    expect(result.session).toBeNull()
    expect(result.user).toBeNull()
  })

  it('handles unexpected exceptions', async () => {
    const client = {
      auth: {
        getSession: vi.fn().mockRejectedValue(
          new Error('Network error'),
        ),
      },
    }

    const result = await initializeSession(client)

    expect(result.status).toBe('unauthenticated')
    expect(result.session).toBeNull()
    expect(result.user).toBeNull()
  })

  it('handles an unavailable Supabase client', async () => {
    const result = await initializeSession(null)

    expect(result.status).toBe('unauthenticated')
    expect(result.session).toBeNull()
    expect(result.user).toBeNull()
  })

  it('rejects an expired session returned by the SDK', async () => {
    const session = createMockSession()
    session.expires_at = Math.floor(Date.now() / 1000) - 60

    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session },
          error: null,
        }),
      },
    }

    const result = await initializeSession(client)

    expect(result.status).toBe('unauthenticated')
    expect(result.session).toBeNull()
    expect(result.user).toBeNull()
  })
})

describe('subscribeToAuthChanges', () => {
  function createMockAuthClient() {
    let listener

    const unsubscribe = vi.fn()

    const onAuthStateChange = vi.fn((callback) => {
      listener = callback

      return {
        data: {
          subscription: { unsubscribe },
        },
      }
    })

    return {
      client: {
        auth: { onAuthStateChange },
      },
      emit(event, session) {
        listener?.(event, session)
      },
      unsubscribe,
    }
  }

  it('handles an initial session event', () => {
    const mock = createMockAuthClient()
    const onStateChange = vi.fn()
    const session = createMockSession()

    subscribeToAuthChanges(mock.client, onStateChange)

    mock.emit('INITIAL_SESSION', session)

    expect(onStateChange).toHaveBeenCalledWith({
      status: 'authenticated',
      session,
      user: session.user,
    })
  })

  it('updates authentication state after sign-in', () => {
    const mock = createMockAuthClient()
    const onStateChange = vi.fn()
    const session = createMockSession()

    subscribeToAuthChanges(mock.client, onStateChange)

    mock.emit('SIGNED_IN', session)

    expect(onStateChange).toHaveBeenCalledWith({
      status: 'authenticated',
      session,
      user: session.user,
    })
  })

  it('clears authentication state after sign-out', () => {
    const mock = createMockAuthClient()
    const onStateChange = vi.fn()

    subscribeToAuthChanges(mock.client, onStateChange)

    mock.emit('SIGNED_OUT', null)

    expect(onStateChange).toHaveBeenCalledWith({
      status: 'unauthenticated',
      session: null,
      user: null,
    })
  })

  it('updates the session after token refresh', () => {
    const mock = createMockAuthClient()
    const onStateChange = vi.fn()
    const session = createMockSession()

    subscribeToAuthChanges(mock.client, onStateChange)

    mock.emit('SIGNED_IN', session)

    const refreshedSession = {
      ...session,
      access_token: 'refreshed-access-token',
    }

    mock.emit('TOKEN_REFRESHED', refreshedSession)

    expect(onStateChange).toHaveBeenCalledTimes(2)

    expect(onStateChange).toHaveBeenLastCalledWith({
      status: 'authenticated',
      session: refreshedSession,
      user: refreshedSession.user,
    })
  })

  it('unsubscribes from authentication events', () => {
    const mock = createMockAuthClient()
    const onStateChange = vi.fn()

    const cleanup = subscribeToAuthChanges(
      mock.client,
      onStateChange,
    )

    cleanup()

    expect(mock.unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('handles an unavailable Supabase client', () => {
    const onStateChange = vi.fn()

    const cleanup = subscribeToAuthChanges(
      null,
      onStateChange,
    )

    expect(onStateChange).toHaveBeenCalledWith({
      status: 'unauthenticated',
      session: null,
      user: null,
    })

    expect(typeof cleanup).toBe('function')
    expect(() => cleanup()).not.toThrow()
  })

  it('handles subscription registration errors', () => {
    const onStateChange = vi.fn()

    const client = {
      auth: {
        onAuthStateChange: vi.fn(() => {
          throw new Error('Subscription failed')
        }),
      },
    }

    const cleanup = subscribeToAuthChanges(
      client,
      onStateChange,
    )

    expect(onStateChange).toHaveBeenCalledWith({
      status: 'unauthenticated',
      session: null,
      user: null,
    })

    expect(() => cleanup()).not.toThrow()
  })

  it('unsubscribes only once when cleanup is repeated', () => {
    const mock = createMockAuthClient()
    const onStateChange = vi.fn()

    const cleanup = subscribeToAuthChanges(
      mock.client,
      onStateChange,
    )

    cleanup()
    cleanup()

    expect(mock.unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('ignores authentication events after cleanup', () => {
    const mock = createMockAuthClient()
    const onStateChange = vi.fn()

    const cleanup = subscribeToAuthChanges(
      mock.client,
      onStateChange,
    )

    cleanup()

    mock.emit('SIGNED_IN', createMockSession())

    expect(onStateChange).not.toHaveBeenCalled()
  })

  it('clears the session on sign-out even if a session is supplied', () => {
    const mock = createMockAuthClient()
    const onStateChange = vi.fn()

    subscribeToAuthChanges(mock.client, onStateChange)

    mock.emit('SIGNED_OUT', createMockSession())

    expect(onStateChange).toHaveBeenCalledWith({
      status: 'unauthenticated',
      session: null,
      user: null,
    })
  })
})

describe('startSessionManagement', () => {
  function createControlledClient() {
    let resolveSession
    let listener

    const pendingSession = new Promise((resolve) => {
      resolveSession = resolve
    })

    const unsubscribe = vi.fn()

    const client = {
      auth: {
        getSession: vi.fn(() => pendingSession),

        onAuthStateChange: vi.fn((callback) => {
          listener = callback

          return {
            data: {
              subscription: { unsubscribe },
            },
          }
        }),
      },
    }

    return {
      client,
      unsubscribe,

      resolveSession(session) {
        resolveSession({
          data: { session },
          error: null,
        })
      },

      emit(event, session) {
        listener?.(event, session)
      },
    }
  }

  it('initializes authentication state when no event occurs', async () => {
    const mock = createControlledClient()
    const onStateChange = vi.fn()
    const session = createMockSession()

    const cleanup = startSessionManagement(
      mock.client,
      onStateChange,
    )

    mock.resolveSession(session)

    await vi.waitFor(() => {
      expect(onStateChange).toHaveBeenLastCalledWith({
        status: 'authenticated',
        session,
        user: session.user,
      })
    })

    cleanup()
  })

  it('does not restore an old session after sign-out', async () => {
    const mock = createControlledClient()
    const onStateChange = vi.fn()
    const oldSession = createMockSession()

    const cleanup = startSessionManagement(
      mock.client,
      onStateChange,
    )

    mock.emit('SIGNED_OUT', null)

    mock.resolveSession(oldSession)

    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(onStateChange).toHaveBeenCalledTimes(1)

    expect(onStateChange).toHaveBeenLastCalledWith({
      status: 'unauthenticated',
      session: null,
      user: null,
    })

    cleanup()
  })

  it('does not overwrite a new login with an old initialization result', async () => {
    const mock = createControlledClient()
    const onStateChange = vi.fn()
    const session = createMockSession()

    const cleanup = startSessionManagement(
      mock.client,
      onStateChange,
    )

    mock.emit('SIGNED_IN', session)

    mock.resolveSession(null)

    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(onStateChange).toHaveBeenCalledTimes(1)

    expect(onStateChange).toHaveBeenLastCalledWith({
      status: 'authenticated',
      session,
      user: session.user,
    })

    cleanup()
  })

  it('ignores initialization results after cleanup', async () => {
    const mock = createControlledClient()
    const onStateChange = vi.fn()

    const cleanup = startSessionManagement(
      mock.client,
      onStateChange,
    )

    cleanup()

    mock.resolveSession(createMockSession())

    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(onStateChange).not.toHaveBeenCalled()
    expect(mock.unsubscribe).toHaveBeenCalledTimes(1)
  })
})