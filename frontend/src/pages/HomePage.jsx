import { Link } from "react-router";
import { useAuth } from "../auth/AuthProvider.jsx";
import Button from "../components/Button.jsx";
import chowChurchLogo from "../assets/ChowChurch.png";

export function HomePage() {
  const { status } = useAuth();

  return (
    <div className='container py-3'>
      <h1 className='text-center'>
        <img
          src={chowChurchLogo}
          alt='ChowChurch'
          width={300}
          height={250}
          className='mw-100 object-fit-contain'
        />
      </h1>

      {status === "unauthenticated" && (
        <div className='d-flex flex-column gap-3'>
          <Button text='Log In' link='/login' />
          <Button className='pb-3' text='Register' link='/signup' />
          <Link to='/map' className='text-center'>
            Continue as Guest
          </Link>
        </div>
      )}

      {status === "authenticated" && (
        <p className='text-center'>
          <Link to='/account'>My Account</Link>
        </p>
      )}
    </div>
  );
}
