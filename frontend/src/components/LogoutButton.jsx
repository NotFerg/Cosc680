import { useState } from "react";
import { useNavigate } from "react-router";
import { supabase } from "../lib/supabase.js";
import { AuthenticationError, signOut } from "../services/authService.js";
import "./Button.css";

export default function LogoutButton({ className = "" }) {
  const navigate = useNavigate();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [message, setMessage] = useState("");

  async function handleLogout() {
    if (isSigningOut) return;

    setMessage("");
    setIsSigningOut(true);

    try {
      await signOut(supabase);
      navigate("/login", { replace: true });
    } catch {
      const safeError = new AuthenticationError("SIGN_OUT_FAILED");
      setMessage(safeError.message);
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <>
      <button
        type='button'
        className={`btn chow-button ${className}`}
        onClick={handleLogout}
        disabled={isSigningOut}
      >
        {isSigningOut ? "Logging out…" : "Log out"}
      </button>

      {message && (
        <p role='alert' className='auth__message mt-3'>
          {message}
        </p>
      )}
    </>
  );
}
