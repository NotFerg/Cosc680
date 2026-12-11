import { useEffect, useState } from "react";
import { Link } from "react-router";
import { fetchVendors } from "../services/menuService.js";

export default function VendorsPage() {
  const [vendors, setVendors] = useState([]);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    let ignore = false;
    async function loadVendors() {
      try {
        const fetchedVendors = await fetchVendors();
        if (!ignore) {
          setVendors(fetchedVendors);
          setStatus("success");
        }
      } catch {
        if (!ignore) {
          setStatus("error");
        }
      }
    }
    loadVendors();
    return () => {
      ignore = true;
    };
  }, []);

  return (
    <div className='container py-3'>
      <h1 className='bagel-fat-one-regular'>Vendors</h1>
      {status === "loading" && <p role='status'>Loading vendors…</p>}
      {status === "error" && (
        <p role='alert'>Couldn’t load vendors. Please try again.</p>
      )}
      {status === "success" && vendors.length === 0 && (
        <p>No vendors available yet.</p>
      )}
      {status === "success" && vendors.length > 0 && (
        <ul className='list-unstyled'>
          {vendors.map((vendor) => (
            <li key={vendor.id} className='mb-3'>
              <Link
                to={`/vendors/${vendor.id}/menu`}
                className='d-block link-body-emphasis'
              >
                <span className='fw-semibold'>{vendor.name}</span>
                {vendor.imageUrl ? (
                  <img
                    src={vendor.imageUrl}
                    alt=''
                    className='d-block w-100 rounded-4 mt-1 object-fit-cover'
                    style={{ height: "5rem" }}
                  />
                ) : (
                  <span
                    className='d-block rounded-4 bg-dark mt-1'
                    style={{ height: "5rem" }}
                    aria-hidden='true'
                  />
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
