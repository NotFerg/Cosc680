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
  const [isBusiness, setIsBusiness] = useState(false);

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

    const displayName = [fields.get("firstName"), fields.get("lastName")]
      .map((part) => String(part ?? "").trim())
      .filter(Boolean)
      .join(" ");

    setMessage("");
    setIsSubmitting(true);

    try {
      // TODO: isBusiness isn't sent yet; signUpCustomer has no account-type field.
      const result = await signUpCustomer(
        supabase,
        fields.get("email"),
        password,
        displayName,
        fields.get("phone"),
      );
      setNeedsConfirmation(result.needsEmailConfirmation);
      form.reset();
      setIsBusiness(false);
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
      <main className='auth container py-5'>
        <h1 className='auth__title bagel-fat-one-regular'>ChowChurch</h1>
        <p role='status'>Checking your session…</p>
      </main>
    );
  }

  if (status === "authenticated") {
    return <Navigate to={returnTo} replace />;
  }

  if (needsConfirmation) {
    return (
      <main className='auth container py-5'>
        <h1 className='auth__title bagel-fat-one-regular'>
          Check your email
        </h1>
        <p>
          Follow the confirmation link to finish signing up. If you already have
          an account, you can log in.
        </p>
        <Link to='/login' state={{ returnTo }} className='auth__link'>
          Log in
        </Link>
      </main>
    );
  }

  return (
    <main className='auth container py-5'>
      <h1 className='auth__title bagel-fat-one-regular mb-3'>Register</h1>

      <form onSubmit={handleSubmit}>
        <div className='row g-3 g-md-4'>
          <div className='col-12 col-md-6'>
            <TextField
              name='firstName'
              label='First Name'
              placeholder='First Name'
              autoComplete='given-name'
              required
            />
          </div>
          <div className='col-12 col-md-6'>
            <TextField
              name='lastName'
              label='Last Name'
              placeholder='Last Name'
              autoComplete='family-name'
              required
            />
          </div>
          <div className='col-12 col-md-6'>
            <TextField
              name='email'
              label='Email'
              placeholder='Email'
              type='email'
              autoComplete='email'
              required
            />
          </div>
          <div className='col-12 col-md-6'>
            <TextField
              name='phone'
              label='Phone Number'
              placeholder='Phone Number'
              type='tel'
              autoComplete='tel'
              required
            />
          </div>
          <div className='col-12 col-md-6'>
            <TextField
              name='password'
              label='Password'
              placeholder='Password'
              type='password'
              autoComplete='new-password'
              required
            />
          </div>
          <div className='col-12 col-md-6'>
            <TextField
              name='confirmPassword'
              label='Confirm Password'
              placeholder='Confirm Password'
              type='password'
              autoComplete='new-password'
              required
            />
          </div>

          <div className='col-12 col-md-6'>
            <button
              type='button'
              className={`register__toggle w-100 ${isBusiness ? "is-on" : ""}`}
              aria-pressed={isBusiness}
              onClick={() => setIsBusiness(!isBusiness)}
            >
              <span aria-hidden='true' className='me-2'>
                {isBusiness ? "✓" : "✕"}
              </span>
              Business Account
            </button>
          </div>
        </div>

        <p role='status' className='auth__message text-center mt-3 mb-0'>
          {message}
        </p>

        <button
          type='submit'
          className='btn btn-lg chow-button auth__submit d-block mx-auto mt-3'
          disabled={isSubmitting}
        >
          {isSubmitting ? "Creating account…" : "Register"}
        </button>
      </form>

      <p className='text-center mt-4'>
        Already have an account?{" "}
        <Link to='/login' state={{ returnTo }} className='auth__link'>
          Log in
        </Link>
      </p>
    </main>
  );
}
