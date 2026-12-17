import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { useAuth } from "../auth/AuthProvider.jsx";
import { supabase } from "../lib/supabase.js";
import { AuthenticationError, signOut } from "../services/authService.js";

export function AccountPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [isSigningOut, setIsSigningOut] = useState(false);
  const [message, setMessage] = useState("");

  function openOrder(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const orderId = String(fields.get("orderId") ?? "").trim();

    if (orderId) navigate(`/orders/${encodeURIComponent(orderId)}`);
  }

  async function handleLogout() {
    if (isSigningOut) return;

    setMessage("");
    setIsSigningOut(true);

    try {
      await signOut(supabase);
    } catch {
      const safeError = new AuthenticationError("SIGN_OUT_FAILED");
      setMessage(safeError.message);
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <main>
      <h1>Welcome to ChowChurch</h1>
      <p role='status'>You are logged in.</p>
      <p>{user?.email}</p>

      <form onSubmit={openOrder} className='mb-4'>
        <label htmlFor='orderId'>Pickup order ID</label>
        <div className='d-flex gap-2'>
          <input
            id='orderId'
            name='orderId'
            className='form-control'
            required
          />
          <button type='submit' className='btn btn-primary'>
            View status
          </button>
        </div>
      </form>

      <button type='button' onClick={handleLogout} disabled={isSigningOut}>
        {isSigningOut ? "Logging out…" : "Log out"}
      </button>

      {message && <p role='alert'>{message}</p>}

      <p>
        <Link to='/home'>Home</Link>
      </p>
    </main>
  );
}
