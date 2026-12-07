import { Link } from "react-router";
import { useAuth } from "../auth/AuthProvider.jsx";
import Button from "../components/Button.jsx";

export function HomePage() {
  const { status } = useAuth();

  return (
    <main>
      <h1>ChowChurch</h1>
      <p>Find food trucks and explore their menus.</p>
      <p>
        <Link to='/map'>View food trucks on a map</Link>
      </p>

      {status === "unauthenticated" && (
        <div className='d-flex flex-column gap-3'>
          <Button text='Log In' link='/login' />
          <Button text='Register' link='/signup' />
        </div>
      )}

      {status === "authenticated" && (
        <p>
          <Link to='/account'>My Account</Link>
        </p>
      )}
    </main>
  );
}
