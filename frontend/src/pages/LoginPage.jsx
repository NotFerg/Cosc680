import { useState } from "react";
import { Navigate, useLocation, Link } from "react-router";

import {
  AuthenticationError,
  signInWithEmail,
  signUpCustomer,
} from "../services/authService.js";

import { supabase } from "../lib/supabase.js";
import { useAuth } from "../auth/AuthProvider.jsx";

export function LoginPage({ signingUp = false }) {
  const { status } = useAuth();
  const location = useLocation();

  const requestedPath = location.state?.returnTo;
  const isOrderPath =
    typeof requestedPath === "string" &&
    /^\/orders\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/confirmation)?$/i.test(
      requestedPath,
    );

  const returnTo =
    requestedPath === "/cart" || isOrderPath ? requestedPath : "/account";

  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    if (isSubmitting || status !== "unauthenticated") return;

    const form = event.currentTarget;
    const fields = new FormData(form);

    setMessage("");
    setIsSubmitting(true);

    try {
      const email = fields.get("email");
      const password = fields.get("password");
      const phoneNumber = fields.get("phoneNumber");
      if (signingUp) {
        const result = await signUpCustomer(
          supabase,
          email,
          password,
          fields.get("displayName"),
          phoneNumber,
        );
        setNeedsConfirmation(result.needsEmailConfirmation);
      } else {
        await signInWithEmail(supabase, email, password);
      }

      form.reset();
    } catch (error) {
      const safeError = new AuthenticationError(
        error instanceof AuthenticationError
          ? error.code
          : signingUp
            ? "SIGN_UP_FAILED"
            : "UNEXPECTED_ERROR",
      );

      setMessage(safeError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (status === "loading") {
    return (
      <main>
        <h1>ChowChurch</h1>
        <p role='status'>Checking your session…</p>
      </main>
    );
  }

  if (status === "authenticated") {
    return <Navigate to={returnTo} replace />;
  }

  if (needsConfirmation) {
    return (
      <main>
        <h1>Check your email</h1>
        <p>
          Follow the confirmation link to finish signing up. If you already have
          an account, you can log in.
        </p>
        <Link to='/login' state={{ returnTo }}>
          Log in
        </Link>
      </main>
    );
  }

  return (
    <main>
      <h1>
        {signingUp ? "Create a ChowChurch account" : "Log in to ChowChurch"}
      </h1>

      <form onSubmit={handleSubmit}>
        {signingUp && (
          <p>
            <label htmlFor='displayName'>Display name</label>
            <br />
            <input
              id='displayName'
              name='displayName'
              autoComplete='nickname'
              required
            />
          </p>
        )}
        <p>
          <label htmlFor='email'>Email</label>
          <br />
          <input
            id='email'
            name='email'
            type='email'
            autoComplete='username'
            required
          />
        </p>

        <p>
          <label htmlFor='password'>Password</label>
          <br />
          <input
            id='password'
            name='password'
            type='password'
            autoComplete={signingUp ? "new-password" : "current-password"}
            required
          />
        </p>

        {signingUp && (
          <p>
            <label htmlFor='phoneNumber'>Phone Number</label>
            <br />
            <input
              id='phoneNumber'
              name='phoneNumber'
              type='tel'
              autoComplete='tel'
              required
            />
          </p>
        )}
        <button type='submit' disabled={isSubmitting}>
          {signingUp
            ? isSubmitting
              ? "Creating account…"
              : "Create account"
            : isSubmitting
              ? "Logging in…"
              : "Log in"}
        </button>

        <p role='status'>{message}</p>
      </form>
      <p>
        {signingUp ? (
          <Link to='/login' state={{ returnTo }}>
            Log in
          </Link>
        ) : (
          <Link to='/signup' state={{ returnTo }}>
            Create an account
          </Link>
        )}
      </p>
    </main>
  );
}
