// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { useAuth } from './AuthProvider.jsx';
import { ProtectedRoute } from './ProtectedRoute.jsx';

vi.mock('./AuthProvider.jsx', () => ({
  useAuth: vi.fn(),
}));

function renderProtectedRoute() {
  return render(
    <MemoryRouter initialEntries={['/account']}>
      <Routes>
        <Route path="/login" element={<h1>Login Page</h1>} />

        <Route element={<ProtectedRoute />}>
          <Route path="/account" element={<h1>Account Page</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('displays a loading message while checking the session', () => {
    vi.mocked(useAuth).mockReturnValue({
      status: 'loading',
    });

    renderProtectedRoute();

    expect(screen.getByRole('status').textContent).toBe(
      'Checking your session…',
    );
    expect(screen.queryByText('Account Page')).toBeNull();
    expect(screen.queryByText('Login Page')).toBeNull();
  });

  it('redirects unauthenticated users to the login page', async () => {
    vi.mocked(useAuth).mockReturnValue({
      status: 'unauthenticated',
    });

    renderProtectedRoute();

    expect(await screen.findByText('Login Page')).toBeTruthy();
    expect(screen.queryByText('Account Page')).toBeNull();
  });

  it('renders protected content for authenticated users', () => {
    vi.mocked(useAuth).mockReturnValue({
      status: 'authenticated',
    });

    renderProtectedRoute();

    expect(screen.getByText('Account Page')).toBeTruthy();
    expect(screen.queryByText('Login Page')).toBeNull();
  });

  it('denies access when the authentication status is unknown', async () => {
    vi.mocked(useAuth).mockReturnValue({
      status: 'unknown',
    });

    renderProtectedRoute();

    expect(await screen.findByText('Login Page')).toBeTruthy();
    expect(screen.queryByText('Account Page')).toBeNull();
  });

  it('denies access when the authentication status is undefined', async () => {
    vi.mocked(useAuth).mockReturnValue({
      status: undefined,
    });

    renderProtectedRoute();

    expect(await screen.findByText('Login Page')).toBeTruthy();
    expect(screen.queryByText('Account Page')).toBeNull();
  });
});
