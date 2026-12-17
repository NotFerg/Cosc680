
import { AuthRetryableFetchError } from '@supabase/supabase-js'
import { describe, it, expect, vi } from 'vitest'
import {
  AuthenticationError,
  signInWithEmail,
  signOut,
  isValidPhoneNumber,
  updateProfile,
} from './authService.js'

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

  it('returns a structured error code for invalid credentials', async () => {
    const client = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: { user: null, session: null },
          error: {
            status: 400,
            code: 'invalid_credentials',
            message: 'Invalid login credentials',
          },
        }),
      },
    }

    await expect(
      signInWithEmail(
        client,
        'test@example.com',
        'wrong-password',
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
      message: 'Email or password is incorrect. Please try again.',
    })
  })

  it.each([
    {
      status: 400,
      code: 'invalid_credentials',
      message: 'Incorrect password',
    },
    {
      status: 400,
      code: 'invalid_credentials',
      message: 'User not found',
    },
  ])('returns a generic message for credential error: $message', async (error) => {
    const client = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: { user: null, session: null },
          error,
        }),
      },
    }

    await expect(
      signInWithEmail(
        client,
        'test@example.com',
        'wrong-password',
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
      message: 'Email or password is incorrect. Please try again.',
    })
  })

  it.each([500, 503, 429])(
    'returns SERVICE_UNAVAILABLE for HTTP status %i',
    async (status) => {
      const client = {
        auth: {
          signInWithPassword: vi.fn().mockResolvedValue({
            data: { user: null, session: null },
            error: {
              status,
              message: 'Internal service details',
            },
          }),
        },
      }

      await expect(
        signInWithEmail(client, 'test@example.com', 'password'),
      ).rejects.toMatchObject({
        code: 'SERVICE_UNAVAILABLE',
        message: 'Login service is temporarily unavailable. Please try again.',
      })
    },
  )

  it('returns SERVICE_UNAVAILABLE for network failures', async () => {
    const client = {
      auth: {
        signInWithPassword: vi.fn().mockRejectedValue(
          new Error('Network connection failed'),
        ),
      },
    }

    await expect(
      signInWithEmail(client, 'test@example.com', 'password'),
    ).rejects.toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      message: 'Login service is temporarily unavailable. Please try again.',
    })
  })

  it('returns SERVICE_UNAVAILABLE when the client is missing', async () => {
    await expect(
      signInWithEmail(null, 'test@example.com', 'password'),
    ).rejects.toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      message: 'Login service is temporarily unavailable. Please try again.',
    })
  })

  it.each([
    {
      status: 400,
      code: 'unexpected_failure',
      message: 'Unexpected internal failure',
    },
    {
      status: 403,
      code: 'configuration_error',
      message: 'Authentication configuration error',
    },
  ])('handles unexpected API error: $code', async (error) => {
    const client = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: { user: null, session: null },
          error,
        }),
      },
    }

    await expect(
      signInWithEmail(client, 'test@example.com', 'password'),
    ).rejects.toMatchObject({
      code: 'UNEXPECTED_ERROR',
      message: 'Sign-in could not be completed. Please try again.',
    })
  })

  it('returns UNEXPECTED_ERROR for an incomplete response', async () => {
    const client = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: {
            user: { id: 'user-1' },
            session: null,
          },
          error: null,
        }),
      },
    }

    await expect(
      signInWithEmail(client, 'test@example.com', 'password'),
    ).rejects.toMatchObject({
      code: 'UNEXPECTED_ERROR',
      message: 'Sign-in could not be completed. Please try again.',
    })
  })

  it.each([
    [null, 'password'],
    [12345, 'password'],
    ['test@example.com', null],
    ['test@example.com', 12345],
  ])('handles invalid input types safely', async (email, password) => {
    const client = {
      auth: {
        signInWithPassword: vi.fn(),
      },
    }

    await expect(
      signInWithEmail(client, email, password),
    ).rejects.toMatchObject({
      code: 'UNEXPECTED_ERROR',
      message: 'Sign-in could not be completed. Please try again.',
    })

    expect(client.auth.signInWithPassword).not.toHaveBeenCalled()
  })
})


describe('Supabase SDK error compatibility', () => {
  it('classifies a returned SDK network error as service unavailable', async () => {
    const client = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: {
            user: null,
            session: null,
          },
          error: new AuthRetryableFetchError(
            'Failed to fetch',
            0,
          ),
        }),
      },
    }

    await expect(
      signInWithEmail(
        client,
        'customer@example.com',
        'test-password',
      ),
    ).rejects.toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      message:
        'Login service is temporarily unavailable. Please try again.',
    })
  })

  it.each([
    'email_not_confirmed',
    'phone_not_confirmed',
    'user_banned',
    'user_sso_managed',
  ])('provides generic feedback for %s', async (code) => {
    const client = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: {
            user: null,
            session: null,
          },
          error: {
            status: 400,
            code,
            message: 'Account-specific information',
          },
        }),
      },
    }

    await expect(
      signInWithEmail(
        client,
        'customer@example.com',
        'test-password',
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
      message:
        'Email or password is incorrect. Please try again.',
    })
  })

  it.each([
    'over_request_rate_limit',
    'request_timeout',
  ])('classifies %s as service unavailable', async (code) => {
    const client = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: {
            user: null,
            session: null,
          },
          error: {
            code,
            message: 'Authentication request failed',
          },
        }),
      },
    }

    await expect(
      signInWithEmail(
        client,
        'customer@example.com',
        'test-password',
      ),
    ).rejects.toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      message:
        'Login service is temporarily unavailable. Please try again.',
    })
  })

  it('falls back safely for an unknown application error code', () => {
    const error = new AuthenticationError('UNKNOWN_CODE')

    expect(error.code).toBe('UNEXPECTED_ERROR')

    expect(error.message).toBe(
      'Sign-in could not be completed. Please try again.',
    )
  })
})

describe('signOut', () => {
  it('calls Supabase signOut with local scope', async () => {
    const signOutMock = vi.fn().mockResolvedValue({
      error: null,
    });

    const client = {
      auth: {
        signOut: signOutMock,
      },
    };

    await signOut(client);

    expect(signOutMock).toHaveBeenCalledTimes(1);
    expect(signOutMock).toHaveBeenCalledWith({
      scope: 'local',
    });
  });

  it('completes successfully when Supabase returns no error', async () => {
    const client = {
      auth: {
        signOut: vi.fn().mockResolvedValue({
          error: null,
        }),
      },
    };

    await expect(signOut(client)).resolves.toBeUndefined();
  });

  it('handles returned sign-out errors safely', async () => {
    const client = {
      auth: {
        signOut: vi.fn().mockResolvedValue({
          error: {
            status: 503,
            message: 'Internal service details',
          },
        }),
      },
    };

    await expect(signOut(client)).rejects.toMatchObject({
      code: 'SIGN_OUT_FAILED',
      message: 'Sign-out could not be completed. Please try again.',
    });
  });

  it('handles SDK exceptions without exposing internal details', async () => {
    const client = {
      auth: {
        signOut: vi.fn().mockRejectedValue(
          new Error('Internal network error'),
        ),
      },
    };

    await expect(signOut(client)).rejects.toMatchObject({
      code: 'SIGN_OUT_FAILED',
      message: 'Sign-out could not be completed. Please try again.',
    });
  });

  it('handles a missing Supabase client safely', async () => {
    await expect(signOut(null)).rejects.toMatchObject({
      code: 'SIGN_OUT_FAILED',
    });
  });

  it('handles a missing signOut method safely', async () => {
    const client = {
      auth: {},
    };

    await expect(signOut(client)).rejects.toMatchObject({
      code: 'SIGN_OUT_FAILED',
    });
  });

  it('rejects an incomplete SDK response', async () => {
    const client = {
      auth: {
        signOut: vi.fn().mockResolvedValue(undefined),
      },
    };

    await expect(signOut(client)).rejects.toMatchObject({
      code: 'SIGN_OUT_FAILED',
    });
  });
});

describe('updateProfile', () => {
  function clientReturning(result) {
    return { auth: { updateUser: vi.fn().mockResolvedValue(result) } }
  }

  it('saves the trimmed name and phone to the user metadata', async () => {
    const user = { id: 'user-123' }
    const client = clientReturning({ data: { user }, error: null })

    await expect(
      updateProfile(client, { displayName: '  Mary Smith ', phone: ' 021 555 0100 ' }),
    ).resolves.toBe(user)
    expect(client.auth.updateUser).toHaveBeenCalledWith({
      data: { display_name: 'Mary Smith', phone: '021 555 0100' },
    })
  })

  it('requires a name', async () => {
    const client = clientReturning({ data: { user: {} }, error: null })

    await expect(
      updateProfile(client, { displayName: '   ', phone: '021 555 0100' }),
    ).rejects.toMatchObject({ code: 'DISPLAY_NAME_REQUIRED' })
    expect(client.auth.updateUser).not.toHaveBeenCalled()
  })

  it('requires a phone number', async () => {
    const client = clientReturning({ data: { user: {} }, error: null })

    await expect(
      updateProfile(client, { displayName: 'Mary', phone: '  ' }),
    ).rejects.toMatchObject({
      code: 'PHONE_REQUIRED',
      message: 'Enter a phone number.',
    })
    expect(client.auth.updateUser).not.toHaveBeenCalled()
  })

  it('reports SDK errors safely', async () => {
    const client = clientReturning({
      data: { user: null },
      error: { message: 'Sensitive internal detail' },
    })

    await expect(
      updateProfile(client, { displayName: 'Mary', phone: '021 555 0100' }),
    ).rejects.toMatchObject({
      code: 'PROFILE_UPDATE_FAILED',
      message: 'Couldn’t save your details. Please try again.',
    })
  })

  it('reports thrown network errors safely', async () => {
    const client = {
      auth: { updateUser: vi.fn().mockRejectedValue(new Error('offline')) },
    }

    await expect(
      updateProfile(client, { displayName: 'Mary', phone: '021 555 0100' }),
    ).rejects.toMatchObject({ code: 'PROFILE_UPDATE_FAILED' })
  })
})

describe('isValidPhoneNumber', () => {
  it.each([
    '021 123 4567',
    '0211234567',
    '+64 21 123 4567',
    '(09) 555-0100',
    '1234567',
    '+123456789012345',
  ])('accepts %s', (phone) => {
    expect(isValidPhoneNumber(phone)).toBe(true)
  })

  it.each([
    ['letters', '021 abc 4567'],
    ['too few digits', '123456'],
    ['too many digits', '1234567890123456'],
    ['+ not at the start', '021+1234567'],
    ['other symbols', '021.123.4567'],
    ['only punctuation', '+ ( ) -'],
    ['blank', ''],
    ['missing', undefined],
  ])('rejects %s', (_label, phone) => {
    expect(isValidPhoneNumber(phone)).toBe(false)
  })
})

describe('updateProfile phone validation', () => {
  it('rejects an invalid phone number without saving anything', async () => {
    const client = {
      auth: { updateUser: vi.fn().mockResolvedValue({ data: { user: {} }, error: null }) },
    }

    await expect(
      updateProfile(client, { displayName: 'Mary', phone: 'call me maybe' }),
    ).rejects.toMatchObject({ code: 'PHONE_INVALID' })
    expect(client.auth.updateUser).not.toHaveBeenCalled()
  })
})
