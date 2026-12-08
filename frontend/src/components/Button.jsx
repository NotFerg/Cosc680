import { Link } from "react-router";
import "./Button.css";
export default function Navbar({ text, link }) {
  return (
    <Link
      type='button'
      className='btn btn-primary btn-lg chow-button'
      to={link}
    >
      {text}
    </Link>
  );
}
