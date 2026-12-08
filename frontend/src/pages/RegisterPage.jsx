import { useState } from "react";
import { Link, Navigate } from "react-router";

import { useAuth } from "../auth/AuthProvider.jsx";
import { useAuthReturnTo } from "../auth/useAuthReturnTo.js";
import TextField from "../components/TextField.jsx";
import { supabase } from "../lib/supabase.js";
import {
  AuthenticationError,
  signUpCustomer,
} from "../services/authService.js";

export function RegisterPage() {
  const { status } = useAuth();
  const returnTo = useAuthReturnTo();

  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    if (isSubmitting || status !== "unauthenticated") return;

    const form = event.currentTarget;
    const fields = new FormData(form);

    const password = fields.get("password");
    if (password !== fields.get("confirmPassword")) {
      setMessage("Passwords do not match. Please enter them again.");
      return;
    }

    setMessage("");
    setIsSubmitting(true);

    try {
      const result = await signUpCustomer(
        supabase,
        fields.get("email"),
        password,
        fields.get("displayName"),
        fields.get("phone"),
      );
      setNeedsConfirmation(result.needsEmailConfirmation);
      form.reset();
    } catch (error) {
      const safeError = new AuthenticationError(
        error instanceof AuthenticationError ? error.code : "SIGN_UP_FAILED",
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
    <div className='container py-3'>
      <h1
        className='text-center'
        style={{ fontFamily: '"Bagel Fat One", sans-serif', fontWeight: 400 }}
      >
        Register
      </h1>
      <form onSubmit={handleSubmit}>
        <TextField
          name='displayName'
          label='Name'
          autoComplete='nickname'
          required
        />
        <TextField
          name='email'
          label='Email'
          type='email'
          autoComplete='email'
          required
        />
        <TextField
          name='phone'
          label='Phone number'
          type='tel'
          autoComplete='tel'
          required
        />
        <TextField
          name='password'
          label='Password'
          type='password'
          autoComplete='new-password'
          required
        />
        <TextField
          name='confirmPassword'
          label='Confirm password'
          type='password'
          autoComplete='new-password'
          required
        />
        <button
          type='submit'
          className='btn btn-lg chow-button d-block mx-auto'
          disabled={isSubmitting}
        >
          {isSubmitting ? "Creating account…" : "Register"}
        </button>
        <p role='status'>{message}</p>
      </form>
      <p className='text-center'>
        {" "}
        Already have an account?{" "}
        <Link to='/login' state={{ returnTo }}>
          Log in
        </Link>
      </p>
    </div>
  );
}
