import { useState } from 'react';
import { Link } from 'react-router';

import { useAuth } from '../auth/AuthProvider.jsx';
import { supabase } from '../lib/supabase.js';
import {
  AuthenticationError,
  signOut,
} from '../services/authService.js';

export function AccountPage() {
  const { user } = useAuth();

  const [isSigningOut, setIsSigningOut] = useState(false);
  const [message, setMessage] = useState('');

  async function handleLogout() {
    if (isSigningOut) return;

    setMessage('');
    setIsSigningOut(true);

    try {
      await signOut(supabase);
    } catch {
      const safeError = new AuthenticationError('SIGN_OUT_FAILED');
      setMessage(safeError.message);
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <main>
      <h1>Welcome to ChowChurch</h1>
      <p role="status">You are logged in.</p>
      <p>{user?.email}</p>

      <button
        type="button"
        onClick={handleLogout}
        disabled={isSigningOut}
      >
        {isSigningOut ? 'Logging out…' : 'Log out'}
      </button>

      {message && <p role="alert">{message}</p>}

      <p>
        <Link to="/">Home</Link>
      </p>
    </main>
  );
}
