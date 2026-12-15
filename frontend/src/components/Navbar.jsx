import { NavLink } from "react-router";
import { useCart } from "../cart/CartProvider.jsx";
import { useAuth } from "../auth/AuthProvider.jsx";
import homeIcon from "../assets/NavBar/Home.png";
import mapIcon from "../assets/NavBar/Map.png";
import profileIcon from "../assets/NavBar/Profile.png";
import vendorIcon from "../assets/NavBar/Vendors.png";

export default function Navbar({}) {
  const { cart, submissionResult, setConfirmationPending } = useCart();

  const { status, session } = useAuth();

  const itemCount = cart.items.reduce(
    (total, item) => total + item.quantity,
    0,
  );

  return (
    <>
      <nav
        className='navbar navbar-expand-lg fixed-bottom'
        style={{ backgroundColor: "#F84E37" }}
      >
        <div className='container-fluid'>
          <NavLink className='navbar-brand' to='/'>
            ChowChurch
          </NavLink>
          <button
            className='navbar-toggler'
            type='button'
            data-bs-toggle='collapse'
            data-bs-target='#navbarSupportedContent'
            aria-controls='navbarSupportedContent'
            aria-expanded='false'
            aria-label='Toggle navigation'
          >
            <span className='navbar-toggler-icon'></span>
          </button>
          <div className='collapse navbar-collapse' id='navbarSupportedContent'>
            <ul className='navbar-nav flex-row justify-content-evenly align-items-center w-100'>
              <li className='nav-item'>
                <NavLink className='nav-link' to='/home'>
                  <img src={homeIcon} alt='Home' className='navbar-icon' />
                </NavLink>
              </li>

              <li className='nav-item'>
                <NavLink className='nav-link' to='/vendors'>
                  <img src={vendorIcon} alt='Vnedor' className='navbar-icon' />
                </NavLink>
              </li>

              <li className='nav-item'>
                <NavLink className='nav-link' to='/map'>
                  <img src={mapIcon} alt='Map' className='navbar-icon' />
                </NavLink>
              </li>

              {status === "authenticated" && (
                <li className='nav-item'>
                  <NavLink className='nav-link' to='/cart'>
                    Cart ({itemCount})
                  </NavLink>
                </li>
              )}

              {status === "authenticated" &&
                submissionResult?.outcome === "success" &&
                submissionResult.userId === session?.user?.id && (
                  <li className='nav-item'>
                    <NavLink
                      className='nav-link'
                      to={`/orders/${submissionResult.orderId}/confirmation`}
                      onClick={() => setConfirmationPending(false)}
                    >
                      Latest order
                    </NavLink>
                  </li>
                )}
            </ul>
          </div>
        </div>
      </nav>
    </>
  );
}
