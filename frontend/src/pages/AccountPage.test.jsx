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
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import { MemoryRouter } from 'react-router';

import { AccountPage } from './AccountPage.jsx';
import { useAuth } from '../auth/AuthProvider.jsx';
import { supabase } from '../lib/supabase.js';
import {
  AuthenticationError,
  signOut,
} from '../services/authService.js';

vi.mock('../auth/AuthProvider.jsx', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../lib/supabase.js', () => ({
  supabase: {
    auth: {},
  },
}));

vi.mock('../services/authService.js', async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual,
    signOut: vi.fn(),
  };
});

beforeEach(() => {
  vi.resetAllMocks();

  vi.mocked(useAuth).mockReturnValue({
    status: 'authenticated',
    user: {
      id: 'user-123',
      email: 'customer@example.com',
    },
  });

  vi.mocked(signOut).mockResolvedValue(undefined);
});

afterEach(cleanup);

function renderAccountPage() {
  return render(
    <MemoryRouter>
      <AccountPage />
    </MemoryRouter>,
  );
}

function clickLogout() {
  fireEvent.click(
    screen.getByRole('button', { name: 'Log out' }),
  );
}

describe('AccountPage logout', () => {
  it('displays the logout action for an authenticated user', () => {
    renderAccountPage();

    expect(
      screen.getByRole('button', { name: 'Log out' }),
    ).toBeTruthy();
  });

  it('calls the authentication service when logout is clicked', async () => {
    renderAccountPage();

    clickLogout();

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(signOut).toHaveBeenCalledWith(supabase);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Log out' }).disabled,
      ).toBe(false);
    });
  });

  it('disables the logout button while sign-out is pending', async () => {
    let resolveLogout;

    vi.mocked(signOut).mockImplementationOnce(
      () => new Promise((resolve) => {
        resolveLogout = resolve;
      }),
    );

    renderAccountPage();

    clickLogout();

    const button = screen.getByRole('button', {
      name: 'Logging out…',
    });

    expect(button.disabled).toBe(true);

    await act(async () => {
      resolveLogout();
    });
  });

  it('prevents repeated logout submissions', async () => {
    let resolveLogout;

    vi.mocked(signOut).mockImplementationOnce(
      () => new Promise((resolve) => {
        resolveLogout = resolve;
      }),
    );

    renderAccountPage();

    clickLogout();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Logging out…',
      }),
    );

    expect(signOut).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveLogout();
    });
  });

  it('displays safe feedback when sign-out fails', async () => {
    vi.mocked(signOut).mockRejectedValueOnce(
      new AuthenticationError('SIGN_OUT_FAILED'),
    );

    renderAccountPage();

    clickLogout();

    expect(
      (await screen.findByRole('alert')).textContent,
    ).toBe(
      'Sign-out could not be completed. Please try again.',
    );
  });

  it('restores the logout button after a failed request', async () => {
    vi.mocked(signOut).mockRejectedValueOnce(
      new AuthenticationError('SIGN_OUT_FAILED'),
    );

    renderAccountPage();

    clickLogout();

    await screen.findByRole('alert');

    expect(
      screen.getByRole('button', { name: 'Log out' }).disabled,
    ).toBe(false);
  });

  it('does not expose internal sign-out error details', async () => {
    vi.mocked(signOut).mockRejectedValueOnce(
      new Error('Sensitive internal authentication details'),
    );

    renderAccountPage();

    clickLogout();

    expect(
      (await screen.findByRole('alert')).textContent,
    ).toBe(
      'Sign-out could not be completed. Please try again.',
    );

    expect(
      screen.queryByText(
        'Sensitive internal authentication details',
      ),
    ).toBeNull();

    expect(
      screen.getByText('You are logged in.'),
    ).toBeTruthy();
  });

  it('clears the previous error when logout is retried', async () => {
    vi.mocked(signOut).mockRejectedValueOnce(
      new AuthenticationError('SIGN_OUT_FAILED'),
    );

    renderAccountPage();

    clickLogout();

    await screen.findByRole('alert');

    let resolveLogout;

    vi.mocked(signOut).mockImplementationOnce(
      () => new Promise((resolve) => {
        resolveLogout = resolve;
      }),
    );

    clickLogout();

    expect(screen.queryByRole('alert')).toBeNull();

    expect(
      screen.getByRole('button', {
        name: 'Logging out…',
      }).disabled,
    ).toBe(true);

    expect(signOut).toHaveBeenCalledTimes(2);

    await act(async () => {
      resolveLogout();
    });
  });
});
