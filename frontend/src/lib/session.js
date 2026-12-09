export function createAuthState(session, now = Math.floor(Date.now() / 1000)) {
  const hasValidSession =
    Boolean(session?.user?.id) &&
    Boolean(session?.access_token) &&
    Number.isFinite(session?.expires_at) &&
    session.expires_at > now;

  if (!hasValidSession) {
    return {
      status: "unauthenticated",
      session: null,
      user: null,
    };
  }

  return {
    status: "authenticated",
    session,
    user: session.user,
  };
}

export async function initializeSession(client) {
  if (typeof client?.auth?.getSession !== "function") {
    return createAuthState(null);
  }

  try {
    const { data, error } = await client.auth.getSession();

    if (error) {
      return createAuthState(null);
    }

    return createAuthState(data?.session);
  } catch {
    return createAuthState(null);
  }
}

export function subscribeToAuthChanges(client, onStateChange) {
  let recoveryUserId = null;
  if (typeof client?.auth?.onAuthStateChange !== "function") {
    onStateChange(createAuthState(null));
    return () => {};
  }

  let active = true;
  let subscription;

  try {
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;

      const nextSession = event === "SIGNED_OUT" ? null : session;

      const state = createAuthState(nextSession);

      if (event === "PASSWORD_RECOVERY" && state.user) {
        recoveryUserId = state.user.id;
      } else if (
        event === "USER_UPDATED" ||
        state.user?.id !== recoveryUserId
      ) {
        recoveryUserId = null;
      }

      if (state.user && state.user.id === recoveryUserId) {
        state.isPasswordRecovery = true;
      }

      onStateChange(state);
    });

    subscription = data?.subscription;

    if (typeof subscription?.unsubscribe !== "function") {
      throw new Error("Invalid authentication subscription");
    }
  } catch {
    active = false;
    onStateChange(createAuthState(null));
    return () => {};
  }

  return () => {
    if (!active) return;

    active = false;
    subscription.unsubscribe();
  };
}

export function startSessionManagement(client, onStateChange) {
  let active = true;
  let hasAuthEvent = false;

  const unsubscribe = subscribeToAuthChanges(client, (state) => {
    if (!active) return;

    hasAuthEvent = true;
    onStateChange(state);
  });

  initializeSession(client).then((state) => {
    if (!active || hasAuthEvent) return;

    onStateChange(state);
  });

  return () => {
    if (!active) return;

    active = false;
    unsubscribe();
  };
}
