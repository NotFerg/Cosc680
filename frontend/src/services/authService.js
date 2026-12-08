import { isAuthRetryableFetchError } from "@supabase/supabase-js";

const AUTH_ERROR_MESSAGES = Object.freeze({
  INVALID_CREDENTIALS: "Email or password is incorrect. Please try again.",
  SERVICE_UNAVAILABLE:
    "Login service is temporarily unavailable. Please try again.",
  UNEXPECTED_ERROR: "Sign-in could not be completed. Please try again.",
  SIGN_OUT_FAILED: "Sign-out could not be completed. Please try again.",
  SIGN_UP_FAILED:
    "Could not create an account. Try again, or log in if you already have one.",
  DISPLAY_NAME_REQUIRED: "Enter a display name.",
  WEAK_PASSWORD: "Choose a stronger password and try again.",
  RESET_EMAIL_FAILED: "Couldn’t send the reset link. Please try again.",
  RESET_PASSWORD_FAILED: "Couldn’t update your password. Please try again.",
});

export class AuthenticationError extends Error {
  constructor(code) {
    const safeCode = Object.hasOwn(AUTH_ERROR_MESSAGES, code)
      ? code
      : "UNEXPECTED_ERROR";

    super(AUTH_ERROR_MESSAGES[safeCode]);
    this.name = "AuthenticationError";
    this.code = safeCode;
  }
}

function classifyAuthError(error) {
  const { status, code } = error;

  if (
    isAuthRetryableFetchError(error) ||
    status >= 500 ||
    status === 429 ||
    code === "over_request_rate_limit" ||
    code === "request_timeout"
  ) {
    return "SERVICE_UNAVAILABLE";
  }

  if (
    code === "invalid_credentials" ||
    code === "user_not_found" ||
    code === "email_not_confirmed" ||
    code === "phone_not_confirmed" ||
    code === "user_banned" ||
    code === "user_sso_managed" ||
    (!code && status === 400)
  ) {
    return "INVALID_CREDENTIALS";
  }

  return "UNEXPECTED_ERROR";
}

export async function signInWithEmail(client, email, password) {
  if (typeof email !== "string" || typeof password !== "string") {
    throw new AuthenticationError("UNEXPECTED_ERROR");
  }

  const normalizedEmail = email.trim();

  if (!normalizedEmail || !password) {
    throw new AuthenticationError("INVALID_CREDENTIALS");
  }

  if (typeof client?.auth?.signInWithPassword !== "function") {
    throw new AuthenticationError("SERVICE_UNAVAILABLE");
  }

  let result;

  try {
    result = await client.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });
  } catch {
    throw new AuthenticationError("SERVICE_UNAVAILABLE");
  }

  if (result?.error) {
    throw new AuthenticationError(classifyAuthError(result.error));
  }

  const user = result?.data?.user;
  const session = result?.data?.session;

  if (!user?.id || !session?.access_token) {
    throw new AuthenticationError("UNEXPECTED_ERROR");
  }

  return {
    user: {
      id: user.id,
      email: user.email ?? normalizedEmail,
    },
    session,
  };
}

export async function signUpCustomer(
  client,
  email,
  password,
  displayName,
  phone,
) {
  const name = displayName?.trim();
  if (!name) throw new AuthenticationError("DISPLAY_NAME_REQUIRED");

  let result;
  try {
    result = await client.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: name, phone },
        emailRedirectTo: new URL("/account", window.location.origin).href,
      },
    });
  } catch {
    throw new AuthenticationError("SIGN_UP_FAILED");
  }

  if (result?.error?.code === "weak_password") {
    throw new AuthenticationError("WEAK_PASSWORD");
  }
  if (result?.error || !result?.data?.user?.id) {
    throw new AuthenticationError("SIGN_UP_FAILED");
  }

  return { needsEmailConfirmation: !result.data.session };
}

export async function signOut(client) {
  if (typeof client?.auth?.signOut !== "function") {
    throw new AuthenticationError("SIGN_OUT_FAILED");
  }

  let result;

  try {
    result = await client.auth.signOut({
      scope: "local",
    });
  } catch {
    throw new AuthenticationError("SIGN_OUT_FAILED");
  }

  if (result?.error !== null) {
    throw new AuthenticationError("SIGN_OUT_FAILED");
  }
}

export async function requestPassWordReset(client, email) {
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: new URL("/reset-password", window.location.origin).href,
  });
  if (error) throw new AuthenticationError("RESET_EMAIL_FAILED");
}
