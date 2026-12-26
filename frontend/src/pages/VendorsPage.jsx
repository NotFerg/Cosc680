import { useCallback, useEffect, useState } from "react";
import { fetchVendors } from "../services/menuService.js";
import VendorCard from "../components/VendorCard.jsx";
import useAutoRefresh from "../hooks/useAutoRefresh.js";

const refreshIntervalMs = 30_000;

export default function VendorsPage() {
  const [vendors, setVendors] = useState(null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(true);
  const [attempt, setAttempt] = useState(0);

  // Trigger another request for vendors
  const refresh = useCallback(() => {
    setPending(true);
    setAttempt((value) => value + 1);
  }, []);

  // Schedule a refresh when no request is underway
  useAutoRefresh(refresh, refreshIntervalMs, !pending);

  // Automatically fetch and refresh vendors
  useEffect(() => {
    const controller = new AbortController();

    // Cancel on navigation or after 10 seconds
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(10_000),
    ]);

    async function loadVendors() {
      try {
        const fetchedVendors = await fetchVendors(signal);

        // Ignore responses after leaving the page
        if (controller.signal.aborted) return;

        // Store the latest vendor information
        setVendors(fetchedVendors);
        setFailed(false);
      } catch {
        if (controller.signal.aborted) return;

        // Keep previously loaded vendors if refresh fails
        setFailed(true);
      } finally {
        // Allow the next automatic refresh
        if (!controller.signal.aborted) {
          setPending(false);
        }
      }
    }

    loadVendors();

    // Cancel the request when leaving the page
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className='container py-3'>
      <h1 className='bagel-fat-one-regular'>Vendors</h1>

      {/* Initial loading */}
      {vendors === null && !failed && <p role='status'>Loading vendors…</p>}

      {/* Initial request failed */}
      {vendors === null && failed && (
        <p role='alert'>Couldn’t load vendors. Please try again.</p>
      )}

      {/* Refresh failed but previous information exists */}
      {vendors !== null && failed && (
        <p role='alert' className='text-danger'>
          Vendor information may be outdated. We’ll try again automatically.
        </p>
      )}

      {/* No vendors available */}
      {vendors?.length === 0 && <p>No vendors available yet.</p>}

      {/* Display vendor cards */}
      {vendors?.length > 0 && (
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
