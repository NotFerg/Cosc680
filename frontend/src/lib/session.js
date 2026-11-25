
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
