import menuNotFoundImage from "../assets/NoMenu.png";
export default function FailMenuPage() {
  return (
    <div className='Container-fluid justify-content-center align-items-center'>
      <div>
        <p>Oops Page not found</p>
        <img src={menuNotFoundImage} className='img-fluid' alt='' />
        <h1>404</h1>
        <p>The menu has unfortunately failed to load</p>
      </div>
    </div>
  );
}
