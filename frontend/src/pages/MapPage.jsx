import { useEffect, useMemo, useRef, useState } from "react";
import { FoodTruckMap } from "../components/FoodTruckMap.jsx";
import { FoodTruckMarkers } from "../components/FoodTruckMarkers.jsx";
import { foodTruckStatusLegend } from "../components/foodTruckStatuses.js";
import { fetchVendorMap } from "../services/vendorMapService.js";
import "../layouts/map.css";

const requestTimeoutMs = 10_000;
const requestMessages = {
  loading: "Loading food trucks…",
  empty: "No food truck locations are available right now.",
  error: "Could not load food truck locations.",
};

export default function MapPage() {
  const [{ attempt, status, vendors }, setRequest] = useState({ attempt: 0, status: "loading", vendors: [] });
  const feedback = useRef(null);
  const [query, setQuery] = useState("");

  const visibleVendors = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? vendors.filter((v) => v.name?.toLowerCase().includes(q)) : vendors;
  }, [vendors, query]);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      setRequest({ attempt, status: "error", vendors: [] });
    }, requestTimeoutMs);

    async function loadVendors() {
      try {
        const vendors = await fetchVendorMap({ signal: controller.signal });
        if (!controller.signal.aborted) {
          setRequest({ attempt, status: vendors.length > 0 ? "success" : "empty", vendors });
        }
      } catch {
        if (!controller.signal.aborted) {
          setRequest({ attempt, status: "error", vendors: [] });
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

  function retry() {
    // Keep focus on feedback when the retry button is removed during loading.
    feedback.current.focus();
    setRequest((current) => current.status === "error"
      ? { attempt: current.attempt + 1, status: "loading", vendors: [] }
      : current);
  }

  return (
    <main className="map-page">
      <h1 className="bagel-fat-one-regular">Map</h1>
      <form role="search" className="map-page__search" onSubmit={(e) => e.preventDefault()}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
             stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
        </svg>
        <label htmlFor="truck-search" className="visually-hidden">Search food trucks</label>
        <input id="truck-search" type="search" placeholder="Search"
               value={query} onChange={(e) => setQuery(e.target.value)} />
      </form>

      <div ref={feedback} role="status" tabIndex={-1}>
        {requestMessages[status] && <p>{requestMessages[status]}</p>}
        {status === "success" && query && visibleVendors.length === 0 && (
          <p>No food trucks match “{query}”.</p>
        )}
        {status === "success" && attempt > 0 && (
          <span className="visually-hidden">Food truck locations loaded.</span>
        )}
      </div>
      {status === "error" && (
        <button type="button" className="map_btn" onClick={retry}>
          Try again
        </button>
      )}
        <div className="map-page__map">
        <FoodTruckMap>
          <FoodTruckMarkers vendors={visibleVendors} />
        </FoodTruckMap>
      </div>
      {vendors.length > 0 && (
        <ul aria-label="Food truck status legend" role="list" className="list-unstyled d-flex flex-wrap gap-2 mt-2 mb-0 small">
          {foodTruckStatusLegend.map(({ label, variant, symbol }) => (
            <li key={variant} className={`food-truck-status-${variant} d-flex align-items-center gap-1`}>
              <span className="food-truck-status-symbol" aria-hidden="true">{symbol}</span>
              {label}
            </li>
          ))}
        </ul>
      )}
      <p className="small mt-2">
        <a href={`${import.meta.env.BASE_URL}map-dependency-licenses.txt`}>
          Map software licenses
        </a>
      </p>
    </main>
  );
}
