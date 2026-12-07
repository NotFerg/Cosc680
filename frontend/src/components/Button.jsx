import { Link } from "react-router";
export default function Navbar({ text, link }) {
  return (
    <Link type='button' className='btn btn-primary btn-lg' to={link}>
      {text}
    </Link>
  );
}
