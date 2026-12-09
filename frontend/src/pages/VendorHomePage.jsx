import { Link } from "react-router";
import { useAuth } from "../auth/AuthProvider.jsx";
import Button from "../components/Button.jsx";
import logo from "../assets/logo.png";

export function VendorHomePage() {
  const { status } = useAuth();


  return (
    <div className='vendor-home container min-vh-100 d-flex align-items-center py-3'>
      <div className='row w-100 g-5 align-items-center justify-content-center'>
        {/* Left: logo + "Vendors" */}
        <div className='col-12 col-md-6 d-flex flex-column align-items-center'>
          <img
            src={logo}
            alt='ChowChurch'
            width={300}
            height={250}
            className='mw-100 object-fit-contain'
          />
          <h1 className='login__subtitle mt-3 mb-0 bagel-fat-one-regular'>Vendors</h1>
        </div>
        <div className='col-12 col-sm-8 col-md-4 col-lg-3'>
          {status === "unauthenticated" && (
            <div className='d-flex flex-column gap-3'>
              <Button text='Log In' link='/login' />
              <Button text='Register' link='/signup' />
            </div>
          )}
          {status === "authenticated" && (
            <div className='d-flex flex-column gap-3'>
              <Button text='My Account' link='/account' />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

