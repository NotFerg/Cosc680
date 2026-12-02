import { Link } from 'react-router';
import { useAuth } from '../auth/AuthProvider.jsx';

export function HomePage() {
  const { status } = useAuth();

  return (
    <main>
      <h1>ChowChurch</h1>
      <p>Find food trucks and explore their menus.</p>
      <p>
        <Link to="/map">View food trucks on a map</Link>
      </p>

      {status === 'unauthenticated' && (
        <Link to="/login">Log in</Link>
      )}

      <p>
        <Link to="/account">My Account</Link>
      </p>
    </main>
  );
}
