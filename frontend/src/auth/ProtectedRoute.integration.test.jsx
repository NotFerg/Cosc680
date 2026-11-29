// @vitest-environment jsdom

import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  act,
  cleanup,
  render,
  screen,
} from '@testing-library/react';

import {
  MemoryRouter,
  useLocation,
} from 'react-router';

import App from '../App.jsx';
import { AuthProvider } from './AuthProvider.jsx';

vi.mock('../lib/supabase.js', () => ({
  supabase: null,
}));

afterEach(cleanup);

function createSession(expiresAt = Math.floor(Date.now() / 1000) + 3600) {
  return {
    access_token: 'mock-access-token',
    expires_at: expiresAt,
    user: {
      id: 'user-123',
      email: 'customer@example.com',
    },
  };
}

function createMockClient(session = null) {
  let listener;

  const client = {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session },
        error: null,
      }),

      onAuthStateChange: vi.fn((callback) => {
        listener = callback;

        return {
          data: {
            subscription: {
              unsubscribe: vi.fn(),
            },
          },
        };
      }),
    },
  };

  return {
    client,

    emit(event, nextSession) {
      listener?.(event, nextSession);
    },
  };
}

function LocationObserver() {
  const location = useLocation();

  return (
    <p data-testid="current-path">
      {location.pathname}
    </p>
  );
}

function renderApplication(client, path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider client={client}>
        <App />
        <LocationObserver />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('Protected route integration', () => {
  it('allows unauthenticated users to access the public home page', async () => {
    const mock = createMockClient();

    renderApplication(mock.client, '/');

    expect(
      await screen.findByText('Find food trucks and explore their menus.'),
    ).toBeTruthy();

    expect(
      screen.getByTestId('current-path').textContent,
    ).toBe('/');

    expect(
      screen.queryByText('You are logged in.'),
    ).toBeNull();
  });

  it('redirects unauthenticated users from a protected URL to login', async () => {
    const mock = createMockClient();

    renderApplication(mock.client, '/account');

    expect(
      await screen.findByRole('heading', {
        name: 'Log in to ChowChurch',
      }),
    ).toBeTruthy();

    expect(
      screen.getByTestId('current-path').textContent,
    ).toBe('/login');

    expect(
      screen.queryByText('You are logged in.'),
    ).toBeNull();
  });

  it('allows authenticated users to access a protected URL', async () => {
    const mock = createMockClient(createSession());

    renderApplication(mock.client, '/account');

    expect(
      await screen.findByRole('heading', {
        name: 'Welcome to ChowChurch',
      }),
    ).toBeTruthy();

    expect(
      screen.getByText('customer@example.com'),
    ).toBeTruthy();

    expect(
      screen.getByTestId('current-path').textContent,
    ).toBe('/account');
  });

  it('does not display protected content while restoring the session', async () => {
    const mock = createMockClient();
    let resolveSession;

    mock.client.auth.getSession.mockImplementationOnce(
      () => new Promise((resolve) => {
        resolveSession = resolve;
      }),
    );

    renderApplication(mock.client, '/account');

    expect(
      screen.getByRole('status').textContent,
    ).toBe('Checking your session…');

    expect(
      screen.queryByText('Welcome to ChowChurch'),
    ).toBeNull();

    expect(
      screen.queryByText('Log in to ChowChurch'),
    ).toBeNull();

    expect(
      screen.getByTestId('current-path').textContent,
    ).toBe('/account');

    await act(async () => {
      resolveSession({
        data: { session: createSession() },
        error: null,
      });
    });

    expect(
      await screen.findByText('Welcome to ChowChurch'),
    ).toBeTruthy();
  });

  it('denies access when the existing session has expired', async () => {
    const expiredSession = createSession(
      Math.floor(Date.now() / 1000) - 60,
    );

    const mock = createMockClient(expiredSession);

    renderApplication(mock.client, '/account');

    expect(
      await screen.findByRole('heading', {
        name: 'Log in to ChowChurch',
      }),
    ).toBeTruthy();

    expect(
      screen.getByTestId('current-path').textContent,
    ).toBe('/login');

    expect(
      screen.queryByText('You are logged in.'),
    ).toBeNull();
  });

  it('redirects authenticated users from login to their account', async () => {
    const mock = createMockClient(createSession());

    renderApplication(mock.client, '/login');

    expect(
      await screen.findByRole('heading', {
        name: 'Welcome to ChowChurch',
      }),
    ).toBeTruthy();

    expect(
      screen.getByTestId('current-path').textContent,
    ).toBe('/account');
  });

  it('denies continued access after a signed-out authentication event', async () => {
    const mock = createMockClient(createSession());

    renderApplication(mock.client, '/account');

    await screen.findByText('Welcome to ChowChurch');

    await act(async () => {
      mock.emit('SIGNED_OUT', null);
    });

    expect(
      await screen.findByRole('heading', {
        name: 'Log in to ChowChurch',
      }),
    ).toBeTruthy();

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
});
