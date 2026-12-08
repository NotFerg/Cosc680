import { useState } from "react";
import { Link, Navigate } from "react-router";

import { useAuth } from "../auth/AuthProvider.jsx";
import { useAuthReturnTo } from "../auth/useAuthReturnTo.js";
import TextField from "../components/TextField.jsx";
import { supabase } from "../lib/supabase.js";
import {
  AuthenticationError,
  signInWithEmail,
} from "../services/authService.js";

export function LoginPage() {
  const { status } = useAuth();
  const returnTo = useAuthReturnTo();

  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    if (isSubmitting || status !== "unauthenticated") return;

    const form = event.currentTarget;
    const fields = new FormData(form);

    setMessage("");
    setIsSubmitting(true);

    try {
      await signInWithEmail(
        supabase,
        fields.get("email"),
        fields.get("password"),
      );
      form.reset();
    } catch (error) {
      const safeError = new AuthenticationError(
        error instanceof AuthenticationError ? error.code : "UNEXPECTED_ERROR",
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

  return (
    <div className='container py-3'>
      <h1
        className='text-center'
        style={{ fontFamily: '"Bagel Fat One", sans-serif', fontWeight: 400 }}
      >
        Log In
      </h1>
      <form onSubmit={handleSubmit}>
        <TextField
          name='email'
          label='Email'
          type='email'
          autoComplete='username'
          required
        />
        <TextField
          name='password'
          label='Password'
          type='password'
          autoComplete='current-password'
          required
        />
        <p className='text-center'>
          <Link to='/reset-password' className='text-black'>
            Forgot password?
          </Link>
        </p>
        <button
          type='submit'
          className='btn btn-lg chow-button mt-3 d-block mx-auto'
          disabled={isSubmitting}
        >
          {isSubmitting ? "Logging in…" : "Log in"}
        </button>
        <p role='status'>{message}</p>
      </form>

      <p className='text-center'>
        Dont have an account?{" "}
        <Link to='/signup' state={{ returnTo }} className='text-black'>
          Register
        </Link>
      </p>
    </div>
  );
}
