import ErrorImage from "../assets/404Error.png";
export default function ErrorPage() {
  return (
    <div className='Container-fluid justify-content-center align-items-center'>
      <div>
        <p>Oops Page not found</p>
        <img src={ErrorImage} className='img-fluid' alt='' />
        <p>We are sorry but the page requested is not found</p>
      </div>
    </div>
  );
}
