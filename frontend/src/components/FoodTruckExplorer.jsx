import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FoodTruckMap } from "./FoodTruckMap.jsx";
import { FoodTruckMarkers } from "./FoodTruckMarkers.jsx";
import { foodTruckStatusLegend } from "./foodTruckStatuses.js";
import { fetchVendorMap } from "../services/vendorMapService.js";
import "../layouts/map.css";
import useAutoRefresh from "../hooks/useAutoRefresh.js";

const requestTimeoutMs = 10_000;
const refreshIntervalMs = 30_000;
const requestMessages = {
  loading: "Loading food trucks…",
  empty: "No food truck locations are available right now.",
  error: "Could not load food truck locations.",
  stale: "Could not refresh. Food truck information may be outdated.",
};

// Home uses both props for vendor card and highlight the exact match
// Map default prop shows pin for every matching vendor
export function FoodTruckExplorer({ renderBeforeMap, preferExactPin = false }) {
  const [{ attempt, status, vendors, pending }, setRequest] = useState({
    attempt: 0,
    status: "loading",
    vendors: [],
    pending: true,
  });
  const feedback = useRef(null);
  const [query, setQuery] = useState("");

  const searchTerm = query.trim().toLowerCase();

  const visibleVendors = useMemo(() => {
    if (!searchTerm) return vendors;
    return vendors.filter((vendor) =>
      vendor.name.toLowerCase().includes(searchTerm),
    );
  }, [vendors, searchTerm]);

  const exactMatch = searchTerm
    ? visibleVendors.find(
        (vendor) => vendor.name.trim().toLowerCase() === searchTerm,
      )
    : null;

  // The cards can still show both results while the map shows just Flame5.
  const mapVendors =
    preferExactPin && exactMatch ? [exactMatch] : visibleVendors;

  useEffect(() => {
    const controller = new AbortController();
    // Keep existing vendors if a background refresh fails
    function showFailure() {
      setRequest((current) => ({
        ...current,
        pending: false,
        status: current.status === "loading" ? "error" : "stale",
      }));
    }
    const timeout = setTimeout(() => {
      controller.abort();
      showFailure();
    }, requestTimeoutMs);

    async function loadVendors() {
      try {
        const vendors = await fetchVendorMap({ signal: controller.signal });
        if (!controller.signal.aborted) {
          setRequest({
            attempt,
            pending: false,
            status: vendors.length > 0 ? "success" : "empty",
            vendors,
          });
        }
      } catch {
        if (!controller.signal.aborted) {
          showFailure();
        }
      } finally {
        clearTimeout(timeout);
      }
    }

    loadVendors();
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);

  const refresh = useCallback(() => {
    setRequest((current) => {
      // Prevent overlapping requests
      if (current.pending) return current;

      return {
        ...current,
        attempt: current.attempt + 1,
        pending: true,

        // Only show loading when retrying an initial failure
        status: current.status === "error" ? "loading" : current.status,
      };
    });
  }, []);

  // Automatically refresh every 30 seconds
  useAutoRefresh(refresh, refreshIntervalMs, !pending);

  // Allow customers to manually retry
  function retry() {
    feedback.current.focus();
    refresh();
  }

  return (
    <>
      <form
        role='search'
        className='map-page__search'
        onSubmit={(e) => e.preventDefault()}
      >
        <svg
          aria-hidden='true'
          width='20'
          height='20'
          viewBox='0 0 24 24'
          fill='none'
          stroke='currentColor'
          strokeWidth='2'
          strokeLinecap='round'
        >
          <circle cx='11' cy='11' r='7' />
          <path d='m20 20-3.5-3.5' />
        </svg>
        <label htmlFor='truck-search' className='visually-hidden'>
          Search food trucks
        </label>
        <input
          id='truck-search'
          type='search'
          placeholder='Search'
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </form>

      <div ref={feedback} role='status' tabIndex={-1}>
        {requestMessages[status] && <p>{requestMessages[status]}</p>}
        {status === "success" && query && visibleVendors.length === 0 && (
          <p>No food trucks match “{query}”.</p>
        )}
        {status === "success" && attempt > 0 && (
          <span className='visually-hidden'>Food truck locations loaded.</span>
        )}
      </div>
      {(status === "error" || status === "stale") && (
        <button
          type='button'
          className='map_btn'
          onClick={retry}
          disabled={pending}
        >
          Try again
        </button>
      )}
      {/* ?.() calls the function only when the parent supplies it.
          HomePage needs all vendors for distances and visibleVendors for search results. */}
      {renderBeforeMap?.({
        vendors,
        visibleVendors,
        exactMatch,
        searchTerm,
      })}

      <div className='map-page__map'>
        <FoodTruckMap>
          <FoodTruckMarkers vendors={mapVendors} />
        </FoodTruckMap>
      </div>
      {/* Keep the pin legend visible even when the search temporarily hides all pins. */}
      {vendors.length > 0 && (
        <ul
          aria-label='Food truck status legend'
          role='list'
          className='list-unstyled d-flex flex-wrap gap-2 mt-2 mb-0 small'
        >
          {foodTruckStatusLegend.map(({ label, variant, symbol }) => (
            <li
              key={variant}
              className={`food-truck-status-${variant} d-flex align-items-center gap-1`}
            >
              <span className='food-truck-status-symbol' aria-hidden='true'>
                {symbol}
              </span>
              {label}
            </li>
          ))}
        </ul>
      )}
      <p className='small mt-2'>
        <a href={`${import.meta.env.BASE_URL}map-dependency-licenses.txt`}>
          Map software licenses
        </a>
      </p>
    </>
  );
}
