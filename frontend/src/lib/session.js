
export function createAuthState(
  session,
  now = Math.floor(Date.now() / 1000),
) {
  const hasValidSession =
    Boolean(session?.user?.id) &&
    Boolean(session?.access_token) &&
    Number.isFinite(session?.expires_at) &&
    session.expires_at > now

  if (!hasValidSession) {
    return {
      status: 'unauthenticated',
      session: null,
      user: null,
    }
  }

  return {
    status: 'authenticated',
    session,
    user: session.user,
  }
}

export async function initializeSession(client) {
  if (typeof client?.auth?.getSession !== 'function') {
    return createAuthState(null)
  }

  try {
    const { data, error } = await client.auth.getSession()

    if (error) {
      return createAuthState(null)
    }

    return createAuthState(data?.session)
  } catch {
    return createAuthState(null)
  }
}