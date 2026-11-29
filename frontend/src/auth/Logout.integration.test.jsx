// @vitest-environment jsdom

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';

import {
  MemoryRouter,
  useLocation,
  useNavigate,
} from 'react-router';

import App from '../App.jsx';
import { AuthProvider, useAuth } from './AuthProvider.jsx';
import { supabase } from '../lib/supabase.js';

vi.mock('../lib/supabase.js', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(),
      signOut: vi.fn(),
    },
  },
}));

let authListener;

function createSession() {
  return {
    access_token: 'mock-access-token',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: 'user-123',
      email: 'customer@example.com',
    },
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  authListener = undefined;

  supabase.auth.getSession.mockResolvedValue({
    data: {
      session: createSession(),
    },
    error: null,
  });

  supabase.auth.onAuthStateChange.mockImplementation(
    (callback) => {
      authListener = callback;

      return {
        data: {
          subscription: {
            unsubscribe: vi.fn(),
          },
        },
      };
    },
  );

  supabase.auth.signOut.mockImplementation(async () => {
    supabase.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });

    authListener?.('SIGNED_OUT', null);

    return {
      error: null,
    };
  });
});

afterEach(cleanup);

function AuthStateObserver() {
  const { status, user, session } = useAuth();

  return (
    <div>
      <p data-testid="auth-status">{status}</p>
      <p data-testid="has-user">
        {String(Boolean(user))}
      </p>
      <p data-testid="has-session">
        {String(Boolean(session))}
      </p>
    </div>
  );
}

function RouteObserver() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <div>
      <p data-testid="current-path">
        {location.pathname}
      </p>

      <button
        type="button"
        onClick={() => navigate('/account')}
      >
        Visit protected route
      </button>
    </div>
  );
}

async function renderAuthenticatedApp() {
  render(
    <MemoryRouter initialEntries={['/account']}>
      <AuthProvider client={supabase}>
        <App />
        <AuthStateObserver />
        <RouteObserver />
      </AuthProvider>
    </MemoryRouter>,
  );

  await screen.findByRole('heading', {
    name: 'Welcome to ChowChurch',
  });
}

function clickLogout() {
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Log out',
    }),
  );
}

async function waitForLoginPage() {
  return screen.findByRole('heading', {
    name: 'Log in to ChowChurch',
  });
}

describe('Logout integration', () => {
  it('clears authentication state after successful logout', async () => {
    await renderAuthenticatedApp();

    expect(
      screen.getByTestId('auth-status').textContent,
    ).toBe('authenticated');

    expect(
      screen.getByTestId('has-user').textContent,
    ).toBe('true');

    expect(
      screen.getByTestId('has-session').textContent,
    ).toBe('true');

    clickLogout();

    await waitForLoginPage();

    expect(supabase.auth.signOut).toHaveBeenCalledTimes(1);

    expect(supabase.auth.signOut).toHaveBeenCalledWith({
      scope: 'local',
    });

    expect(
      screen.getByTestId('auth-status').textContent,
    ).toBe('unauthenticated');

    expect(
      screen.getByTestId('has-user').textContent,
    ).toBe('false');

    expect(
      screen.getByTestId('has-session').textContent,
    ).toBe('false');
  });

  it('redirects the user to login after successful logout', async () => {
    await renderAuthenticatedApp();

    clickLogout();

    await waitForLoginPage();

    expect(
      screen.getByTestId('current-path').textContent,
    ).toBe('/login');

    expect(
      screen.queryByText('Welcome to ChowChurch'),
    ).toBeNull();

    expect(
      screen.queryByText('customer@example.com'),
    ).toBeNull();
  });

  it('prevents access to protected content after logout', async () => {
    await renderAuthenticatedApp();

    clickLogout();

    await waitForLoginPage();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Visit protected route',
      }),
    );

    await waitForLoginPage();

    expect(
      screen.getByTestId('current-path').textContent,
    ).toBe('/login');

    expect(
      screen.getByTestId('auth-status').textContent,
    ).toBe('unauthenticated');

    expect(
      screen.queryByText('Welcome to ChowChurch'),
    ).toBeNull();

    expect(
      screen.queryByText('customer@example.com'),
    ).toBeNull();
  });

  it('preserves an active session when sign-out fails without clearing it', async () => {
    supabase.auth.signOut.mockResolvedValueOnce({
      error: {
        status: 503,
        message: 'Internal sign-out service error',
      },
    });

    await renderAuthenticatedApp();

    clickLogout();

    expect(
      (await screen.findByRole('alert')).textContent,
    ).toBe(
      'Sign-out could not be completed. Please try again.',
    );

    expect(
      screen.getByTestId('auth-status').textContent,
    ).toBe('authenticated');

    expect(
      screen.getByTestId('has-user').textContent,
    ).toBe('true');

    expect(
      screen.getByTestId('has-session').textContent,
    ).toBe('true');

    expect(
      screen.getByTestId('current-path').textContent,
    ).toBe('/account');

    expect(
      screen.queryByText('Internal sign-out service error'),
    ).toBeNull();

    expect(
      screen.queryByText('Log in to ChowChurch'),
    ).toBeNull();
  });

  it('handles SDK exceptions without falsely reporting successful logout', async () => {
    supabase.auth.signOut.mockRejectedValueOnce(
      new Error('Sensitive internal network details'),
    );

    await renderAuthenticatedApp();

    clickLogout();

    expect(
      (await screen.findByRole('alert')).textContent,
    ).toBe(
      'Sign-out could not be completed. Please try again.',
    );

    expect(
      screen.getByTestId('auth-status').textContent,
    ).toBe('authenticated');

    expect(
      screen.getByTestId('current-path').textContent,
    ).toBe('/account');

    expect(
      screen.queryByText('Sensitive internal network details'),
    ).toBeNull();

    expect(
      screen.getByRole('button', {
        name: 'Log out',
      }).disabled,
    ).toBe(false);
  });

  it('allows successful logout after an initial failure', async () => {
    supabase.auth.signOut.mockResolvedValueOnce({
      error: {
        status: 503,
        message: 'Temporary service failure',
      },
    });

    await renderAuthenticatedApp();

    clickLogout();

    await screen.findByRole('alert');

    expect(
      screen.getByTestId('auth-status').textContent,
    ).toBe('authenticated');

    clickLogout();

    await waitForLoginPage();

    expect(supabase.auth.signOut).toHaveBeenCalledTimes(2);

    expect(
      screen.getByTestId('auth-status').textContent,
    ).toBe('unauthenticated');

    expect(
      screen.getByTestId('has-user').textContent,
    ).toBe('false');

    expect(
      screen.getByTestId('has-session').textContent,
    ).toBe('false');

    expect(
      screen.getByTestId('current-path').textContent,
    ).toBe('/login');

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('denies protected access when remote sign-out fails but the local session is cleared', async () => {
    supabase.auth.signOut.mockImplementationOnce(async () => {
      supabase.auth.getSession.mockResolvedValue({
        data: { session: null },
        error: null,
      });

      authListener?.('SIGNED_OUT', null);

      return {
        error: {
          status: 503,
          message: 'Remote sign-out failed',
        },
      };
    });

    await renderAuthenticatedApp();

    clickLogout();

    await waitForLoginPage();

    expect(supabase.auth.signOut).toHaveBeenCalledTimes(1);

    expect(
      screen.getByTestId('auth-status').textContent,
    ).toBe('unauthenticated');

    expect(
      screen.getByTestId('has-user').textContent,
    ).toBe('false');

    expect(
      screen.getByTestId('has-session').textContent,
    ).toBe('false');

    expect(
      screen.getByTestId('current-path').textContent,
    ).toBe('/login');

    expect(
      screen.queryByText('Welcome to ChowChurch'),
    ).toBeNull();

    expect(
      screen.queryByText('customer@example.com'),
    ).toBeNull();

    expect(
      screen.queryByText('Remote sign-out failed'),
    ).toBeNull();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Visit protected route',
      }),
    );

    await waitForLoginPage();

    expect(
      screen.getByTestId('current-path').textContent,
    ).toBe('/login');

    expect(
      screen.queryByText('Welcome to ChowChurch'),
    ).toBeNull();
  });
});
