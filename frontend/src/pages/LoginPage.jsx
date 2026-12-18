import { useEffect, useState } from "react";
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
  const { status, user } = useAuth();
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
    // Preserve the page the user originally wanted to visit
    if (returnTo !== "/account") {
      return <Navigate to={returnTo} replace />;
    }

    return <LoginDestination key={user.id} />;
  }

  return (
    <div className='auth container py-3'>
      <h1 className='auth_title bagel-fat-one-regular'>Log In</h1>
      <form onSubmit={handleSubmit}>
        <div className='row g-3'>
          <div className='col-12'>
            <TextField
              name='email'
              label='Email'
              placeholder='Email'
              type='email'
              autoComplete='email'
              required
            />
          </div>
          <div className='col-12'>
            <TextField
              name='password'
              label='Password'
              placeholder='Password'
              type='password'
              autoComplete='current-password'
              required
            />
          </div>
          <p className='text-center'>
            <Link to='/reset-password'>Forgot password?</Link>
          </p>
        </div>
        <button
          type='submit'
          className='btn btn-lg chow-button auth__submit d-block mx-auto mt-3'
          disabled={isSubmitting}
        >
          {isSubmitting ? "Logging in…" : "Log in"}
        </button>
        <p role='status' className='auth__message text-center mt-3 mb-0'>
          {message}
        </p>
      </form>

      <p className='text-center'>
        Dont have an account?{" "}
        <Link to='/signup' className='auth__link' state={{ returnTo }}>
          Register
        </Link>
      </p>
    </div>
  );
}

function LoginDestination() {
  const [result, setResult] = useState(null);

  // Fetch trucks assigned to the logged-in user
  useEffect(() => {
    supabase.from("vendor_staff").select("vendor_id").then(setResult);
  }, []);

  if (!result) return <p>Checking your account...</p>;

  if (result.error) {
    return <p role='alert'>Could not load your trucks. Please refresh.</p>;
  }

  const trucks = result.data;

  // Customer
  if (!trucks.length) {
    return <Navigate to='/account' replace />;
  }

  // Operator assigned to one truck
  if (trucks.length === 1) {
    return (
      <Navigate to={`/vendors/${trucks[0].vendor_id}/dashboard`} replace />
    );
  }

  // Operator assigned to multiple trucks
  return trucks.map(({ vendor_id }) => (
    <Link
      key={vendor_id}
      className='d-block'
      to={`/vendors/${vendor_id}/dashboard`}
    >
      Truck {vendor_id}
    </Link>
  ));
}
