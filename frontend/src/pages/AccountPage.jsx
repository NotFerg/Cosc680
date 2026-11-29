import { Link } from 'react-router';
import { useAuth } from '../auth/AuthProvider.jsx';

export function AccountPage() {
  const { user } = useAuth();

  return (
    <main>
      <h1>Welcome to ChowChurch</h1>
      <p role="status">You are logged in.</p>
      <p>{user?.email}</p>

      <Link to="/">Home</Link>
    </main>
  );
}
