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
  updateProfile,
} from '../services/authService.js';
import {
  fetchOrderHistory,
  OrderHistoryError,
} from '../services/orderService.js';

vi.mock('../services/orderService.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchOrderHistory: vi.fn(),
}));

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
    updateProfile: vi.fn(),
  };
});

beforeEach(() => {
  vi.resetAllMocks();

  vi.mocked(useAuth).mockReturnValue({
    status: 'authenticated',
    user: {
      id: 'user-123',
      email: 'customer@example.com',
      user_metadata: { display_name: 'Mary Smith', phone: '021 123 4567' },
    },
    session: { access_token: 'token-abc' },
  });

  vi.mocked(signOut).mockResolvedValue(undefined);
  vi.mocked(fetchOrderHistory).mockResolvedValue([]);
});

afterEach(cleanup);

async function renderAccountPage() {
  const view = render(
    <MemoryRouter>
      <AccountPage />
    </MemoryRouter>,
  );
  await waitFor(() =>
    expect(screen.queryByText('Loading your orders…')).toBeNull(),
  );
  return view;
}

function clickLogout() {
  fireEvent.click(
    screen.getByRole('button', { name: 'Log out' }),
  );
}

describe('AccountPage logout', () => {
  it('displays the logout action for an authenticated user', async () => {
    await renderAccountPage();

    expect(
      screen.getByRole('button', { name: 'Log out' }),
    ).toBeTruthy();
  });

  it('calls the authentication service when logout is clicked', async () => {
    await renderAccountPage();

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

    await renderAccountPage();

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

    await renderAccountPage();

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

    await renderAccountPage();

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

    await renderAccountPage();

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

    await renderAccountPage();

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
      screen.getByText('Profile'),
    ).toBeTruthy();
  });

  it('clears the previous error when logout is retried', async () => {
    vi.mocked(signOut).mockRejectedValueOnce(
      new AuthenticationError('SIGN_OUT_FAILED'),
    );

    await renderAccountPage();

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

describe('AccountPage details editing', () => {
  function editField(label, value) {
    fireEvent.change(screen.getByLabelText(label), {
      target: { value },
    });
  }

  function clickSave() {
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  }

  it('shows the saved details with only email read-only', async () => {
    await renderAccountPage();

    expect(screen.getByLabelText('First Name').value).toBe('Mary');
    expect(screen.getByLabelText('Last Name').value).toBe('Smith');
    expect(screen.getByLabelText('Phone Number').value).toBe('021 123 4567');
    expect(screen.getByLabelText('Phone Number').readOnly).toBe(false);
    expect(screen.getByLabelText('Email').readOnly).toBe(true);
  });

  it('only offers saving once something changes', async () => {
    await renderAccountPage();

    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();

    editField('Phone Number', '022 987 6543');

    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
  });

  it('saves the combined name and phone number', async () => {
    vi.mocked(updateProfile).mockResolvedValue({ id: 'user-123' });
    await renderAccountPage();

    editField('First Name', ' Maria ');
    editField('Last Name', 'Jones');
    editField('Phone Number', '022 987 6543');
    clickSave();

    expect(updateProfile).toHaveBeenCalledWith(supabase, {
      displayName: 'Maria Jones',
      phone: '022 987 6543',
    });
    expect((await screen.findByRole('status')).textContent).toBe(
      'Details saved.',
    );
  });

  it('shows a safe message when saving fails', async () => {
    vi.mocked(updateProfile).mockRejectedValue(
      new AuthenticationError('PROFILE_UPDATE_FAILED'),
    );
    await renderAccountPage();

    editField('Phone Number', '022 987 6543');
    clickSave();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Couldn’t save your details. Please try again.',
    );
  });

  it('cancel restores every saved value', async () => {
    await renderAccountPage();

    editField('Last Name', 'Jones');
    editField('Phone Number', '022 987 6543');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByLabelText('Last Name').value).toBe('Smith');
    expect(screen.getByLabelText('Phone Number').value).toBe('021 123 4567');
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('marks the phone field invalid when the number is rejected', async () => {
    vi.mocked(updateProfile).mockRejectedValue(
      new AuthenticationError('PHONE_INVALID'),
    );
    await renderAccountPage();

    editField('Phone Number', 'call me');
    clickSave();

    const alert = await screen.findByRole('alert');
    const phone = screen.getByLabelText('Phone Number');

    expect(alert.textContent).toMatch(/valid phone number/);
    expect(phone.getAttribute('aria-invalid')).toBe('true');
    expect(phone.getAttribute('aria-describedby')).toBe(alert.id);
    expect(phone.value).toBe('call me');

    editField('Phone Number', '021 555 0100');

    expect(phone.getAttribute('aria-invalid')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('AccountPage previous orders', () => {
  it('loads the signed-in customer\'s orders automatically', async () => {
    vi.mocked(fetchOrderHistory).mockResolvedValue([
      {
        id: '11111111-1111-4111-8111-111111111111',
        status: 'collected',
        vendorName: 'Taco Truck',
        createdAt: '2026-08-12T02:00:00Z',
      },
    ]);

    await renderAccountPage();

    expect(fetchOrderHistory).toHaveBeenCalledWith(
      'token-abc',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    const link = screen.getByRole('link', { name: /Taco Truck/ });
    expect(link.getAttribute('href')).toBe(
      '/orders/11111111-1111-4111-8111-111111111111',
    );
    expect(link.textContent).toContain('12/08/2026');
  });

  it('shows an empty state when there are no orders', async () => {
    await renderAccountPage();

    expect(screen.getByText('No previous orders yet.')).toBeTruthy();
  });

  it('shows a safe error and retries on request', async () => {
    vi.mocked(fetchOrderHistory)
      .mockRejectedValueOnce(new OrderHistoryError())
      .mockResolvedValueOnce([]);

    await renderAccountPage();

    expect(screen.getByRole('alert').textContent).toContain(
      "We couldn't load your orders. Please try again.",
    );

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('No previous orders yet.')).toBeTruthy();
    expect(fetchOrderHistory).toHaveBeenCalledTimes(2);
  });
});
