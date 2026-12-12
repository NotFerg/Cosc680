import { useState } from "react";
import { useAuth } from "../auth/AuthProvider.jsx";
import TextField from "../components/TextField.jsx";
import { supabase } from "../lib/supabase.js";
import {
  AuthenticationError,
  requestPassWordReset,
} from "../services/authService.js";
export default function ResetPasswordPage() {
  const { status, isPasswordRecovery = false } = useAuth();

  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  async function handleSubmit(event) {
    event.preventDefault();

    if (isSubmitting || status === "loading") return;

    const form = event.currentTarget;
    const fields = new FormData(form);

    setMessage("");
    setIsSubmitting(true);

    try {
      if (isPasswordRecovery) {
        const { error } = await supabase.auth.updateUser({
          password: fields.get("password"),
        });
        if (error) throw new AuthenticationError("RESET_PASSWORD_FAILED");
        setMessage("Your password has been updated.");
      } else {
        await requestPassWordReset(supabase, fields.get("email"));
        setMessage(
          "If an account exists for that email, you’ll receive a reset link.",
        );
      }

      form.reset();
    } catch (error) {
      const safeError = new AuthenticationError(
        isPasswordRecovery ? "RESET_PASSWORD_FAILED" : "RESET_EMAIL_FAILED",
      );

      setMessage(safeError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className='auth container py-3'>
      <h1
        className='text-center'
        style={{ fontFamily: '"Bagel Fat One", sans-serif', fontWeight: 400 }}
      >
        Reset Password
      </h1>


      <form onSubmit={handleSubmit}>
        <div className='row'>
          <div className='col-12 mb-4'>
            {isPasswordRecovery ? (
              <TextField
                key='password'
                name='password'
                label='New password'
                placeholder='New password'
                type='password'
                autoComplete='new-password'
                required
              />
            ) : (
              <TextField
                key='email'
                name='email'
                label='Email'
                placeholder='Email'
                type='email'
                autoComplete='email'
                required
              />
            )}
          </div>
        </div>
        <button
          type='submit'
          className='btn btn-lg chow-button auth__submit d-block mx-auto mt-3'
          disabled={isSubmitting || status === "loading"}
        >
          {isPasswordRecovery ? "Reset Password" : "Send Reset Link"}
        </button>
        <p role='status'>{message}</p>
      </form>
    </div>
  );
}
