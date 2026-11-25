
// @vitest-environment jsdom

import { StrictMode } from 'react'
import { afterEach, describe, it, expect, vi } from 'vitest'
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
} from '@testing-library/react'

import { AuthProvider, useAuth } from './AuthProvider.jsx'

afterEach(cleanup)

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

function createMockClient(initialSession = null) {
  let listener

  const unsubscribe = vi.fn()

  const client = {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: initialSession },
        error: null,
      }),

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

    emit(event, session) {
      listener?.(event, session)
    },
  }
}

function AuthConsumer() {
  const { status, user } = useAuth()

  return (
    <div>
      <p data-testid="auth-status">{status}</p>
      <p data-testid="user-email">
        {user?.email ?? 'No user'}
      </p>
    </div>
  )
}

describe('AuthProvider', () => {
  it('starts in a loading state', async () => {
    const mock = createMockClient()

    render(
      <AuthProvider client={mock.client}>
        <AuthConsumer />
      </AuthProvider>,
    )

    expect(
      screen.getByTestId('auth-status').textContent,
    ).toBe('loading')

    await waitFor(() => {
      expect(
        screen.getByTestId('auth-status').textContent,
      ).toBe('unauthenticated')
    })
  })

  it('restores an existing authenticated session', async () => {
    const session = createMockSession()
    const mock = createMockClient(session)

    render(
      <AuthProvider client={mock.client}>
        <AuthConsumer />
      </AuthProvider>,
    )

    await waitFor(() => {
      expect(
        screen.getByTestId('auth-status').textContent,
      ).toBe('authenticated')
    })

    expect(
      screen.getByTestId('user-email').textContent,
    ).toBe('customer@example.com')
  })

  it('updates consumers after sign-in', async () => {
    const mock = createMockClient()

    render(
      <AuthProvider client={mock.client}>
        <AuthConsumer />
      </AuthProvider>,
    )

    await waitFor(() => {
      expect(
        screen.getByTestId('auth-status').textContent,
      ).toBe('unauthenticated')
    })

    act(() => {
      mock.emit('SIGNED_IN', createMockSession())
    })

    expect(
      screen.getByTestId('auth-status').textContent,
    ).toBe('authenticated')

    expect(
      screen.getByTestId('user-email').textContent,
    ).toBe('customer@example.com')
  })

  it('clears user information after sign-out', async () => {
    const mock = createMockClient(createMockSession())

    render(
      <AuthProvider client={mock.client}>
        <AuthConsumer />
      </AuthProvider>,
    )

    await waitFor(() => {
      expect(
        screen.getByTestId('auth-status').textContent,
      ).toBe('authenticated')
    })

    act(() => {
      mock.emit('SIGNED_OUT', null)
    })

    expect(
      screen.getByTestId('auth-status').textContent,
    ).toBe('unauthenticated')

    expect(
      screen.getByTestId('user-email').textContent,
    ).toBe('No user')
  })

  it('unsubscribes when the provider is unmounted', async () => {
    const mock = createMockClient()

    const { unmount } = render(
      <AuthProvider client={mock.client}>
        <AuthConsumer />
      </AuthProvider>,
    )

    await waitFor(() => {
      expect(
        screen.getByTestId('auth-status').textContent,
      ).toBe('unauthenticated')
    })

    unmount()

    expect(mock.unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('manages subscriptions correctly in StrictMode', async () => {
    const mock = createMockClient(createMockSession())

    const { unmount } = render(
      <StrictMode>
        <AuthProvider client={mock.client}>
          <AuthConsumer />
        </AuthProvider>
      </StrictMode>,
    )

    await waitFor(() => {
      expect(
        screen.getByTestId('auth-status').textContent,
      ).toBe('authenticated')
    })

    expect(
      mock.client.auth.onAuthStateChange,
    ).toHaveBeenCalledTimes(2)

    expect(mock.unsubscribe).toHaveBeenCalledTimes(1)

    unmount()

    expect(mock.unsubscribe).toHaveBeenCalledTimes(2)
  })

  it('updates authentication state in StrictMode', async () => {
    const mock = createMockClient()

    render(
      <StrictMode>
        <AuthProvider client={mock.client}>
          <AuthConsumer />
        </AuthProvider>
      </StrictMode>,
    )

    await waitFor(() => {
      expect(
        screen.getByTestId('auth-status').textContent,
      ).toBe('unauthenticated')
    })

    act(() => {
      mock.emit('SIGNED_IN', createMockSession())
    })

    expect(
      screen.getByTestId('auth-status').textContent,
    ).toBe('authenticated')

    act(() => {
      mock.emit('SIGNED_OUT', null)
    })

    expect(
      screen.getByTestId('auth-status').textContent,
    ).toBe('unauthenticated')
  })

  it('rejects useAuth outside an AuthProvider', () => {
    expect(() => {
      render(<AuthConsumer />)
    }).toThrow(
      'useAuth must be used within an AuthProvider',
    )
  })
})