import { useEffect, useState } from "react";
import { fetchVendors } from "../services/menuService.js";
import VendorCard from "../components/VendorCard.jsx";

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
              <VendorCard vendor={vendor} showStatus />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
