import test from 'node:test'
import assert from 'node:assert/strict'
import { signInWithEmail } from './auth.js'

test('returns the user identity and session after successful login', async () => {
  const expectedSession = { access_token: 'mock-access-token' }

  const client = {
    auth: {
      signInWithPassword: async (credentials) => {
        assert.deepEqual(credentials, {
          email: 'jasper@example.com',
          password: 'test-password',
        })

        return {
          data: {
            user: { id: 'user-123', email: 'jasper@example.com' },
            session: expectedSession,
          },
          error: null,
        }
      },
    },
  }

  const result = await signInWithEmail(
    client,
    ' jasper@example.com ',
    'test-password',
  )

  assert.deepEqual(result.user, {
    id: 'user-123',
    email: 'jasper@example.com',
  })
  assert.equal(result.session, expectedSession)
})

test('returns a generic message for incorrect credentials', async () => {
  const client = {
    auth: {
      signInWithPassword: async () => ({
        data: { user: null, session: null },
        error: { status: 400, message: 'Invalid login credentials' },
      }),
    },
  }

  await assert.rejects(
    signInWithEmail(client, 'unknown@example.com', 'wrong-password'),
    { message: 'Email or password is incorrect. Please try again.' },
  )
})

test('handles authentication service errors without exposing their details', async () => {
  const client = {
    auth: {
      signInWithPassword: async () => ({
        data: null,
        error: { status: 503, message: 'Internal service details' },
      }),
    },
  }

  await assert.rejects(
    signInWithEmail(client, 'jasper@example.com', 'test-password'),
    { message: 'Login service is temporarily unavailable. Please try again.' },
  )
})

test('rejects a missing session in an otherwise successful response', async () => {
  const client = {
    auth: {
      signInWithPassword: async () => ({
        data: {
          user: { id: 'user-123', email: 'jasper@example.com' },
          session: null,
        },
        error: null,
      }),
    },
  }

  await assert.rejects(
    signInWithEmail(client, 'jasper@example.com', 'test-password'),
    { message: 'Sign-in could not be completed. Please try again.' },
  )
})
