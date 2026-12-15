import { Link } from "react-router";

export function HomePage() {
  return (
    <main className='container py-4'>
      <h1 className='bagel-fat-one-regular mb-4'>Home</h1>
      <div className='d-flex flex-wrap gap-3'>
        <Link className='btn chow-button' to='/vendors'>Browse vendors</Link>
        <Link className='btn chow-button' to='/map'>View map</Link>
      </div>
    </main>
  );
}
