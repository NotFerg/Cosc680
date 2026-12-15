import { Link } from "react-router";
import { useAuth } from "../auth/AuthProvider.jsx";
import Button from "../components/Button.jsx";
import logo from "../assets/logo.png";

export function HomePage() {
  const { status } = useAuth();

  return (
    <div className='container py-3 row justify-content-center'>
      <h1 className='text-center'>
        <img
          src={logo}
          alt='ChowChurch'
          width={300}
          height={250}
          className='mw-100 object-fit-contain'
        />
      </h1>

      {status === "unauthenticated" && (
        <div className='col-12 col-sm-8 col-md-4 col-lg-3'>
          <div className='d-flex flex-column gap-3'>
            <Button text='Log In' link='/login' />
            <Button text='Register' link='/signup' />
            <Link to='/map' className='text-center'>
              {" "}
              Continue as Guest{" "}
            </Link>
            <Link to='/vendor-home' className='text-center'>
              Are you a vendor? Log in here
            </Link>
          </div>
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
