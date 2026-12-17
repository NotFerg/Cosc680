import { Link } from "react-router";

export default function VendorCard({ vendor }) {
  return (
    <Link to={`/vendors/${vendor.id}/menu`} className='text-decoration-none'>
      <div className='position-relative rounded-4 overflow-hidden'>
        {vendor.imageUrl ? (
          <img
            src={vendor.imageUrl}
            alt=''
            className='w-100 object-fit-cover'
            style={{ height: "120px" }}
          />
        ) : (
          <div className='bg-secondary-subtle' style={{ height: "120px" }} />
        )}

        <div className='position-absolute bottom-0 w-100 bg-white bg-opacity-75 px-2'>
          <span className='albert-sans-300'>{vendor.name}</span>
        </div>
      </div>
    </Link>
  );
}
