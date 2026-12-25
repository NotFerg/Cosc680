import { Link } from "react-router";
import { getFoodTruckStatus } from "./foodTruckStatuses.js";

export default function VendorCard({ vendor, showStatus = false }) {
  const label = getFoodTruckStatus(vendor.status).label;
  return (
    <Link
      to={`/vendors/${vendor.id}/menu`}
      className='text-decoration-none'
      aria-label={showStatus ? `${vendor.name}, ${label}` : undefined}
    >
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

        <div className='position-absolute bottom-0 w-100 bg-white bg-opacity-75 px-2 d-flex flex-wrap justify-content-between align-items-center gap-1'>
          <span className='albert-sans-300'>{vendor.name}</span>

          {showStatus && <small className='albert-sans-400'>{label}</small>}
        </div>
      </div>
    </Link>
  );
}
