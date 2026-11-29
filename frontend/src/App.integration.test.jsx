import { MemoryRouter } from 'react-router';
// @vitest-environment jsdom

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'

import { AuthRetryableFetchError } from '@supabase/supabase-js'

import App from './App.jsx'
import { AuthProvider, useAuth } from './auth/AuthProvider.jsx'
import { supabase } from './lib/supabase.js'

vi.mock('./lib/supabase.js', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(),
      signInWithPassword: vi.fn(),
    },
  },
}))

beforeEach(() => {
  vi.resetAllMocks()

  supabase.auth.getSession.mockResolvedValue({
    data: { session: null },
    error: null,
  })

  supabase.auth.onAuthStateChange.mockReturnValue({
    data: {
      subscription: {
        unsubscribe: vi.fn(),
      },
    },
  })
})

afterEach(cleanup)

function AuthStateObserver() {
  const { status, user, session } = useAuth()

  return (
    <div>
      <p data-testid="auth-status">{status}</p>
      <p data-testid="has-user">{String(Boolean(user))}</p>
      <p data-testid="has-session">{String(Boolean(session))}</p>
    </div>
  )
}

async function renderLogin() {
  render(
    <MemoryRouter initialEntries={['/login']}>
      <AuthProvider client={supabase}>
        <App />
        <AuthStateObserver />
      </AuthProvider>
    </MemoryRouter>,
  );

  await screen.findByRole('heading', {
    name: 'Log in to ChowChurch',
  });
}

function submitLogin() {
  fireEvent.change(screen.getByLabelText('Email'), {
    target: { value: 'customer@example.com' },
  })

  fireEvent.change(screen.getByLabelText('Password'), {
    target: { value: 'test-password' },
  })

  fireEvent.click(
    screen.getByRole('button', { name: 'Log in' }),
  )
}

describe('Authentication error integration', () => {
  it.each([
    [
      {
        status: 400,
        code: 'invalid_credentials',
        message: 'Invalid password',
      },
      'Email or password is incorrect. Please try again.',
    ],
    [
      {
        status: 400,
        code: 'user_not_found',
        message: 'User does not exist',
      },
      'Email or password is incorrect. Please try again.',
    ],
    [
      new AuthRetryableFetchError('Failed to fetch', 0),
      'Login service is temporarily unavailable. Please try again.',
    ],
    [
      {
        status: 400,
        code: 'unexpected_failure',
        message: 'Internal authentication details',
      },
      'Sign-in could not be completed. Please try again.',
    ],
  ])('handles SDK error %o safely', async (error, message) => {
    supabase.auth.signInWithPassword.mockResolvedValue({
      data: {
        user: null,
        session: null,
      },
      error,
    })

    await renderLogin()

    submitLogin()

    await waitFor(() => {
      expect(screen.getByRole('status').textContent)
        .toBe(message)
    })

    expect(
      supabase.auth.signInWithPassword,
    ).toHaveBeenCalledWith({
      email: 'customer@example.com',
      password: 'test-password',
    })

    expect(screen.queryByText(error.message)).toBeNull()

    expect(screen.getByTestId('auth-status').textContent)
      .toBe('unauthenticated')

    expect(screen.getByTestId('has-user').textContent)
      .toBe('false')

    expect(screen.getByTestId('has-session').textContent)
      .toBe('false')

    expect(
      screen.getByRole('button', { name: 'Log in' }).disabled,
    ).toBe(false)
  })
})
