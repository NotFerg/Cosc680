
import { describe, it, expect, vi } from 'vitest'
import { signInWithEmail } from './authService.js'

describe('signInWithEmail', () => {
  it('returns the user identity and session after successful login', async () => {
    const expectedSession = {
      access_token: 'mock-access-token',
    }

    const signInMock = vi.fn().mockResolvedValue({
      data: {
        user: {
          id: 'user-123',
          email: 'jasper@example.com',
        },
        session: expectedSession,
      },
      error: null,
    })

    const client = {
      auth: {
        signInWithPassword: signInMock,
      },
    }

    const result = await signInWithEmail(
      client,
      ' jasper@example.com ',
      'test-password',
    )

    expect(signInMock).toHaveBeenCalledWith({
      email: 'jasper@example.com',
      password: 'test-password',
    })

    expect(result.user).toEqual({
      id: 'user-123',
      email: 'jasper@example.com',
    })

    expect(result.session).toBe(expectedSession)
  })

  it('returns a generic message for incorrect credentials', async () => {
    const client = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: { user: null, session: null },
          error: {
            status: 400,
            message: 'Invalid login credentials',
          },
        }),
      },
    }

    await expect(
      signInWithEmail(
        client,
        'unknown@example.com',
        'wrong-password',
      ),
    ).rejects.toThrow(
      'Email or password is incorrect. Please try again.',
    )
  })

  it('handles authentication service errors without exposing their details', async () => {
    const client = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: null,
          error: {
            status: 503,
            message: 'Internal service details',
          },
        }),
      },
    }

    await expect(
      signInWithEmail(
        client,
        'jasper@example.com',
        'test-password',
      ),
    ).rejects.toThrow(
      'Login service is temporarily unavailable. Please try again.',
    )
  })

  it('rejects a missing session in an otherwise successful response', async () => {
    const client = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: {
            user: {
              id: 'user-123',
              email: 'jasper@example.com',
            },
            session: null,
          },
          error: null,
        }),
      },
    }

    await expect(
      signInWithEmail(
        client,
        'jasper@example.com',
        'test-password',
      ),
    ).rejects.toThrow(
      'Sign-in could not be completed. Please try again.',
    )
  })
  it('handles network failures without exposing internal error details', async () => {
    const client = {
      auth: {
        signInWithPassword: vi.fn().mockRejectedValue(
          new Error('Network error'),
        ),
      },
    }

    await expect(
      signInWithEmail(
        client,
        'jasper@example.com',
        'test-password',
      ),
    ).rejects.toThrow(
      'Login service is temporarily unavailable. Please try again.',
    )
  })
})
